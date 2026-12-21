import {
  PROTOCOL_VERSION,
  type AuthOkPayload,
  type ChatMessageItem,
  type JoinRoomPayload,
  type ProtocolError,
  type ProtocolMessage,
  type ProtocolMessageType,
  type StateSnapshotPayload
} from '@/core/protocol/types';
import { randomId } from '@/utils/id';
import type { ClientTransport } from '../transport/types';

export type ClientConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'pending_approval'
  | 'reconnecting';

export interface GameClientOptions {
  playerId: string;
  nickname: string;
  avatar: string;
  roomId: string;
  inviteToken: string;
  sessionToken?: string;
  createTransport: () => ClientTransport;
}

const TERMINAL_ERROR_CODES = new Set(['RECONNECT_DENIED', 'KICKED', 'REJECTED', 'ROOM_CLOSED']);
const MAX_RECONNECT_ATTEMPTS = 8;

export class GameClient {
  private opts: GameClientOptions;
  private transport: ClientTransport | null = null;
  private sessionToken: string | undefined;
  private stateVersion = 0;
  private connectionState: ClientConnectionState = 'disconnected';
  private intentionallyClosed = false;
  private isAuthenticated = false;
  private reconnectAttempts = 0;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private lastPongAt = Date.now();

  private pendingRequests = new Map<
    string,
    { resolve: (msg: ProtocolMessage) => void; reject: (err: Error) => void; timer: ReturnType<typeof setTimeout> }
  >();

  onStateChange?: (state: ClientConnectionState) => void;
  onSnapshot?: (snapshot: StateSnapshotPayload, stateVersion: number) => void;
  onAuthOk?: (auth: AuthOkPayload) => void;
  onGameEvent?: (event: { type: string; payload?: unknown }) => void;
  onChatMessage?: (message: ChatMessageItem) => void;
  onError?: (err: ProtocolError) => void;
  onRoomClosed?: (reason: string) => void;

  constructor(options: GameClientOptions) {
    this.opts = options;
    this.sessionToken = options.sessionToken;
  }

  getSessionToken(): string | undefined {
    return this.sessionToken;
  }

  getState(): ClientConnectionState {
    return this.connectionState;
  }

  updateProfile(patch: { nickname?: string; avatar?: string }): void {
    if (typeof patch.nickname === 'string' && patch.nickname.trim()) {
      this.opts.nickname = patch.nickname.trim().slice(0, 16);
    }
    if (typeof patch.avatar === 'string' && patch.avatar) {
      this.opts.avatar = patch.avatar;
    }
  }

  private setState(state: ClientConnectionState): void {
    this.connectionState = state;
    this.onStateChange?.(state);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearPendingRequests(reason: string): void {
    for (const pending of this.pendingRequests.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error(reason));
    }
    this.pendingRequests.clear();
  }

  private detachTransport(): void {
    const t = this.transport;
    this.transport = null;
    t?.disconnect();
  }

  async connect(mode: 'join' | 'reconnect' = 'join', fromAutoReconnect = false): Promise<void> {
    if (fromAutoReconnect && this.intentionallyClosed) {
      return;
    }
    if (!fromAutoReconnect) {
      this.intentionallyClosed = false;
      this.reconnectAttempts = 0;
    }
    this.clearReconnectTimer();
    this.stopHeartbeat();
    this.detachTransport();

    this.setState(mode === 'reconnect' ? 'reconnecting' : 'connecting');

    const transport = this.opts.createTransport();
    this.transport = transport;
    let handshakeCompleted = false;

    transport.onMessage((raw) => {
      if (this.transport !== transport || this.intentionallyClosed) return;
      this.handleMessage(raw);
    });
    transport.onClose(() => {
      if (this.transport !== transport) return;
      this.stopHeartbeat();
      this.transport = null;
      this.clearPendingRequests('连接已断开');
      if (!this.intentionallyClosed && handshakeCompleted) {
        this.scheduleReconnect();
      } else if (!fromAutoReconnect) {
        this.setState('disconnected');
      }
    });
    transport.onError((msg) => {
      if (this.transport !== transport || this.intentionallyClosed) return;
      if (handshakeCompleted && !fromAutoReconnect) {
        this.onError?.({ code: 'TRANSPORT_ERROR', message: msg });
      }
    });

    try {
      await transport.connect();
      if (this.intentionallyClosed || this.transport !== transport) {
        transport.disconnect();
        throw new Error('连接已取消');
      }

      this.lastPongAt = Date.now();
      this.startHeartbeat();

      if (mode === 'reconnect' && this.sessionToken) {
        await this.sendRequest('RECONNECT', { lastStateVersion: this.stateVersion });
      } else {
        const payload: JoinRoomPayload = {
          nickname: this.opts.nickname,
          avatar: this.opts.avatar,
          inviteToken: this.opts.inviteToken
        };
        await this.sendRequest('JOIN_ROOM', payload);
      }
      this.reconnectAttempts = 0;
      handshakeCompleted = true;
    } catch (err) {
      this.stopHeartbeat();
      if (this.transport === transport) {
        this.detachTransport();
      }
      if (!fromAutoReconnect && !this.intentionallyClosed) {
        this.setState('disconnected');
      }
      throw err;
    }
  }

  disconnect(leaveRoom = false): void {
    this.intentionallyClosed = true;
    this.isAuthenticated = false;
    if (leaveRoom && this.transport && this.sessionToken) {
      this.sendFireAndForget('LEAVE_ROOM', {});
    }
    this.stopHeartbeat();
    this.clearReconnectTimer();
    this.clearPendingRequests('客户端已断开连接');
    this.detachTransport();
    this.setState('disconnected');
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (Date.now() - this.lastPongAt > 15000) {
        this.stopHeartbeat();
        this.detachTransport();
        if (!this.intentionallyClosed) {
          this.scheduleReconnect();
        }
        return;
      }
      this.sendFireAndForget('PING', { clientTime: Date.now() });
    }, 5000);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.intentionallyClosed || !this.sessionToken) {
      this.setState('disconnected');
      return;
    }
    this.clearReconnectTimer();
    if (this.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.intentionallyClosed = true;
      this.isAuthenticated = false;
      this.setState('disconnected');
      this.onError?.({
        code: 'RECONNECT_EXHAUSTED',
        message: '与房主连接已断开，请返回大厅重新加入'
      });
      return;
    }
    this.setState('reconnecting');
    const delay = Math.min(6000, 1000 * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.intentionallyClosed) return;
      void this.connect('reconnect', true).catch(() => {
        if (!this.intentionallyClosed) this.scheduleReconnect();
      });
    }, delay);
  }

  sendFireAndForget<T>(type: ProtocolMessageType, payload: T): void {
    if (!this.transport) return;
    const msg: ProtocolMessage<T> = {
      protocolVersion: PROTOCOL_VERSION,
      type,
      requestId: randomId('req', 8),
      playerId: this.opts.playerId,
      sessionToken: this.sessionToken,
      roomId: this.opts.roomId,
      stateVersion: this.stateVersion,
      timestamp: Date.now(),
      payload,
      error: null
    };
    this.transport.send(JSON.stringify(msg));
  }

  sendRequest<T>(type: ProtocolMessageType, payload: T, timeoutMs = 6000): Promise<ProtocolMessage> {
    return new Promise((resolve, reject) => {
      if (!this.transport) {
        reject(new Error('未连接到房主服务器'));
        return;
      }
      const requestId = randomId('req', 8);
      const timer = setTimeout(() => {
        this.pendingRequests.delete(requestId);
        reject(new Error(`请求超时 (${type})`));
      }, timeoutMs);

      this.pendingRequests.set(requestId, { resolve, reject, timer });

      const msg: ProtocolMessage<T> = {
        protocolVersion: PROTOCOL_VERSION,
        type,
        requestId,
        playerId: this.opts.playerId,
        sessionToken: this.sessionToken,
        roomId: this.opts.roomId,
        stateVersion: this.stateVersion,
        timestamp: Date.now(),
        payload,
        error: null
      };
      this.transport.send(JSON.stringify(msg));
    });
  }

  private handleMessage(raw: string): void {
    let msg: ProtocolMessage;
    try {
      msg = JSON.parse(raw) as ProtocolMessage;
    } catch {
      return;
    }

    this.lastPongAt = Date.now();
    const isStaleSnapshot =
      msg.type === 'STATE_SNAPSHOT' && msg.stateVersion > 0 && msg.stateVersion < this.stateVersion;
    if (msg.stateVersion > this.stateVersion) {
      this.stateVersion = msg.stateVersion;
    }

    if (msg.type === 'PONG') {
      return;
    }

    const pending = msg.requestId ? this.pendingRequests.get(msg.requestId) : undefined;
    if (pending) {
      clearTimeout(pending.timer);
      this.pendingRequests.delete(msg.requestId);
      if (msg.type === 'ERROR' && msg.error) {
        pending.reject(new Error(msg.error.message));
      } else {
        pending.resolve(msg);
      }
    }

    if (msg.type === 'AUTH_OK') {
      const auth = msg.payload as AuthOkPayload;
      this.sessionToken = auth.sessionToken;
      this.isAuthenticated = true;
      this.setState(auth.status === 'pending_approval' ? 'pending_approval' : 'connected');
      this.onAuthOk?.(auth);
      return;
    }

    if (msg.type === 'STATE_SNAPSHOT') {
      if (isStaleSnapshot) return;
      const snap = msg.payload as StateSnapshotPayload;
      this.onSnapshot?.(snap, msg.stateVersion);
      return;
    }

    if (msg.type === 'GAME_EVENT') {
      this.onGameEvent?.(msg.payload as { type: string; payload?: unknown });
      return;
    }

    if (msg.type === 'CHAT_MESSAGE') {
      this.onChatMessage?.(msg.payload as ChatMessageItem);
      return;
    }

    if (msg.type === 'ROOM_CLOSED') {
      const p = (msg.payload ?? {}) as { reason?: string };
      this.intentionallyClosed = true;
      this.disconnect(false);
      this.onRoomClosed?.(p.reason ?? '房间已关闭');
      return;
    }

    if (msg.type === 'ERROR' && msg.error) {
      const isTerminal = TERMINAL_ERROR_CODES.has(msg.error.code);
      if (pending) {
        if (isTerminal) {
          const wasAuth = this.isAuthenticated;
          this.disconnect(false);
          if (wasAuth) {
            this.onRoomClosed?.(msg.error.message);
          }
        }
        return;
      }
      if (isTerminal) {
        this.disconnect(false);
        this.onRoomClosed?.(msg.error.message);
        return;
      }
      this.onError?.(msg.error);
    }
  }
}
