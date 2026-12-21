import type { GameModule, GameSettlement } from '@/core/game/types';
import {
  PROTOCOL_VERSION,
  type AuthOkPayload,
  type ChatMessageItem,
  type ChatMessageKind,
  type JoinRoomPayload,
  type ProtocolMessage,
  type ProtocolMessageType,
  type SendChatPayload,
  type StateSnapshotPayload,
  type UpdateProfilePayload
} from '@/core/protocol/types';
import type { PendingPlayer, RoomSeat, RoomSnapshotPublic, RoomStatus } from '@/core/room/types';
import { gameRegistry } from '@/games/registry';
import { randomId, sanitizeAvatar } from '@/utils/id';
import type { ServerTransport } from '../transport/types';

export interface HostServerOptions {
  roomId: string;
  gameId: string;
  hostPlayerId: string;
  hostNickname: string;
  hostAvatar: string;
  inviteToken: string;
  requireApproval?: boolean;
  config?: Record<string, unknown>;
  aiDelayMs?: number;
  seed?: number;
  onSnapshotPersist?: (snapshot: {
    roomId: string;
    gameId: string;
    updatedAt: number;
    data: unknown;
  }) => void;
}

interface ClientSession {
  playerId: string;
  sessionToken: string;
  nickname: string;
  avatar: string;
  connId: string | null;
  seatIndex: number | null;
  approved: boolean;
}

export class HostServer {
  readonly roomId: string;
  readonly inviteToken: string;
  readonly hostPlayerId: string;
  private transport: ServerTransport;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private gameModule: GameModule<any, any, any, any, any>;
  private config: Record<string, unknown>;
  private status: RoomStatus = 'waiting';
  private requireApproval: boolean;
  private seats: RoomSeat[];
  private pendingPlayers: PendingPlayer[] = [];
  private sessionsByPlayer = new Map<string, ClientSession>();
  private playerByConn = new Map<string, string>();
  private gameState: unknown = null;
  private stateVersion = 1;
  private createdAt = Date.now();
  private aiDelayMs: number;
  private aiTimer: ReturnType<typeof setTimeout> | null = null;
  private seed?: number;
  private onSnapshotPersist?: HostServerOptions['onSnapshotPersist'];

  // Security: deduplication & rate limiting
  private recentRequests: string[] = [];
  private recentRequestSet = new Set<string>();
  private rateCounters = new Map<string, number[]>();
  private chatRateCounters = new Map<string, number[]>();
  private opQueue: Promise<void> = Promise.resolve();

  constructor(transport: ServerTransport, options: HostServerOptions) {
    const mod = gameRegistry.get(options.gameId);
    if (!mod) {
      throw new Error(`未注册的游戏模块: ${options.gameId}`);
    }
    this.transport = transport;
    this.gameModule = mod;
    this.roomId = options.roomId;
    this.inviteToken = options.inviteToken;
    this.hostPlayerId = options.hostPlayerId;
    this.requireApproval = Boolean(options.requireApproval);
    this.config = { ...mod.defaultConfig, ...(options.config ?? {}) };
    this.aiDelayMs = options.aiDelayMs ?? 550;
    this.seed = options.seed;
    this.onSnapshotPersist = options.onSnapshotPersist;

    const initialSeatCount = this.getConfiguredPlayerLimit() ?? mod.maxPlayers;
    this.seats = Array.from({ length: initialSeatCount }, (_, idx) => this.createEmptySeat(idx));

    this.transport.onConnection(() => {});
    this.transport.onMessage((connId, raw) => {
      this.enqueue(() => this.handleRawMessage(connId, raw));
    });
    this.transport.onClose((connId) => {
      this.enqueue(async () => {
        this.handleDisconnect(connId);
      });
    });
  }

  private enqueue(fn: () => Promise<void>): void {
    this.opQueue = this.opQueue.then(fn).catch(() => {});
  }

  async start(): Promise<void> {
    await this.transport.start();
  }

  async stop(): Promise<void> {
    if (this.aiTimer) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    await this.broadcastAll('ROOM_CLOSED', { reason: '房主已关闭房间' });
    this.chatRateCounters.clear();
    this.status = 'closed';
    await this.transport.stop();
  }

  getPublicSummary() {
    const currentPlayers = this.seats.filter((s) => s.playerId !== null).length;
    const hostSeat = this.seats.find((s) => s.isHost);
    return {
      roomId: this.roomId,
      gameId: this.gameModule.id,
      gameName: this.gameModule.name,
      hostNickname: hostSeat?.nickname ?? '房主',
      currentPlayers,
      maxPlayers: this.seats.length,
      status: this.status,
      requireApproval: this.requireApproval
    };
  }

  getRoomPublic(): RoomSnapshotPublic {
    const hostSeat = this.seats.find((s) => s.isHost);
    return {
      roomId: this.roomId,
      gameId: this.gameModule.id,
      gameName: this.gameModule.name,
      hostPlayerId: this.hostPlayerId,
      hostNickname: hostSeat?.nickname ?? '房主',
      status: this.status,
      requireApproval: this.requireApproval,
      maxPlayers: this.seats.length,
      seats: this.seats.map((s) => ({ ...s })),
      pendingPlayers: this.pendingPlayers.map((p) => ({ ...p })),
      config: { ...this.config },
      stateVersion: this.stateVersion,
      createdAt: this.createdAt
    };
  }

  private checkRateLimit(connId: string): boolean {
    const now = Date.now();
    const list = (this.rateCounters.get(connId) ?? []).filter((t) => now - t < 1000);
    if (list.length >= 30) {
      this.rateCounters.set(connId, list);
      return false;
    }
    list.push(now);
    this.rateCounters.set(connId, list);
    return true;
  }

  private recordRequestDedup(key: string): boolean {
    if (this.recentRequestSet.has(key)) return false;
    this.recentRequestSet.add(key);
    this.recentRequests.push(key);
    if (this.recentRequests.length > 250) {
      const removed = this.recentRequests.shift()!;
      this.recentRequestSet.delete(removed);
    }
    return true;
  }

  private handleDisconnect(connId: string): void {
    this.rateCounters.delete(connId);
    const playerId = this.playerByConn.get(connId);
    this.playerByConn.delete(connId);
    if (!playerId) return;

    const session = this.sessionsByPlayer.get(playerId);
    if (session && session.connId === connId) {
      session.connId = null;
      if (session.seatIndex !== null && this.seats[session.seatIndex]) {
        this.seats[session.seatIndex].online = false;
        this.stateVersion++;
        void this.broadcastSnapshots();
      }
    }
  }

  private async sendError(
    connId: string,
    requestId: string,
    playerId: string,
    code: string,
    message: string
  ): Promise<void> {
    const msg: ProtocolMessage = {
      protocolVersion: PROTOCOL_VERSION,
      type: 'ERROR',
      requestId,
      playerId,
      roomId: this.roomId,
      stateVersion: this.stateVersion,
      timestamp: Date.now(),
      payload: null,
      error: { code, message }
    };
    await this.transport.send(connId, JSON.stringify(msg));
  }

  private async sendToConn<T>(
    connId: string,
    type: ProtocolMessageType,
    playerId: string,
    payload: T,
    requestId = randomId('srv', 8)
  ): Promise<void> {
    const msg: ProtocolMessage<T> = {
      protocolVersion: PROTOCOL_VERSION,
      type,
      requestId,
      playerId,
      roomId: this.roomId,
      stateVersion: this.stateVersion,
      timestamp: Date.now(),
      payload,
      error: null
    };
    await this.transport.send(connId, JSON.stringify(msg));
  }

  private async broadcastAll<T>(type: ProtocolMessageType, payload: T): Promise<void> {
    for (const session of this.sessionsByPlayer.values()) {
      if (session.connId) {
        await this.sendToConn(session.connId, type, session.playerId, payload);
      }
    }
  }

  /**
   * CRITICAL SECURITY BOUNDARY:
   * Sends a personalized snapshot to each connected player where gameView is produced
   * strictly for their own seatIndex. Other players' cards are NEVER included.
   */
  private async broadcastSnapshots(ackConnId?: string, ackRequestId?: string): Promise<void> {
    const room = this.getRoomPublic();
    const isOver = this.gameState ? this.gameModule.isGameOver(this.gameState) : false;
    const settlement: GameSettlement | null =
      this.gameState && (isOver || (this.gameState as { phase?: string }).phase === 'ROUND_END')
        ? this.gameModule.getSettlement(this.gameState, this.config)
        : null;

    for (const session of this.sessionsByPlayer.values()) {
      if (!session.connId) continue;
      const mySeat = session.seatIndex;
      const gameView =
        this.gameState !== null && mySeat !== null
          ? this.gameModule.getPlayerView(this.gameState, mySeat, this.config)
          : null;

      const payload: StateSnapshotPayload = {
        room,
        gameView,
        mySeat,
        isGameOver: isOver,
        settlement
      };
      const reqId =
        ackConnId && ackRequestId && session.connId === ackConnId ? ackRequestId : undefined;
      await this.sendToConn(session.connId, 'STATE_SNAPSHOT', session.playerId, payload, reqId);
    }

    if (this.onSnapshotPersist && this.gameState) {
      this.onSnapshotPersist({
        roomId: this.roomId,
        gameId: this.gameModule.id,
        updatedAt: Date.now(),
        data: { room, stateVersion: this.stateVersion }
      });
    }
  }

  private async handleRawMessage(connId: string, raw: string): Promise<void> {
    if (!this.checkRateLimit(connId)) {
      await this.sendError(connId, '', '', 'RATE_LIMITED', '请求过于频繁，请稍候再试');
      return;
    }

    let msg: ProtocolMessage;
    try {
      msg = JSON.parse(raw) as ProtocolMessage;
    } catch {
      await this.sendError(connId, '', '', 'MALFORMED_JSON', '无效的消息格式');
      return;
    }

    if (!msg || typeof msg.type !== 'string' || typeof msg.playerId !== 'string') {
      await this.sendError(connId, msg?.requestId ?? '', '', 'INVALID_ENVELOPE', '协议信封缺少必要字段');
      return;
    }

    if (msg.protocolVersion !== PROTOCOL_VERSION) {
      await this.sendError(
        connId,
        msg.requestId,
        msg.playerId,
        'VERSION_MISMATCH',
        `协议版本不匹配 (期望 v${PROTOCOL_VERSION}, 收到 v${msg.protocolVersion})`
      );
      return;
    }

    if (msg.type === 'PING') {
      await this.sendToConn(connId, 'PONG', msg.playerId, { serverTime: Date.now() }, msg.requestId);
      return;
    }

    if (msg.type === 'HELLO' || msg.type === 'JOIN_ROOM') {
      await this.handleJoin(connId, msg);
      return;
    }

    if (msg.type === 'RECONNECT') {
      await this.handleReconnect(connId, msg);
      return;
    }

    // All remaining messages require valid sessionToken matching playerId
    const session = this.sessionsByPlayer.get(msg.playerId);
    if (!session || !msg.sessionToken || session.sessionToken !== msg.sessionToken) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'UNAUTHORIZED', '身份凭据无效或已过期');
      return;
    }

    if (msg.roomId && msg.roomId !== this.roomId) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'ROOM_MISMATCH', '房间号不匹配');
      return;
    }

    // Dedup mutating requests
    if (msg.requestId && !this.recordRequestDedup(`${msg.playerId}:${msg.requestId}`)) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'DUPLICATE_REQUEST', '重复请求已忽略');
      return;
    }

    switch (msg.type) {
      case 'APPROVE_PLAYER':
      case 'REJECT_PLAYER':
      case 'KICK_PLAYER':
      case 'ADD_AI':
      case 'REMOVE_AI':
      case 'UPDATE_RULES':
      case 'START_GAME':
        await this.handleHostOnlyAction(connId, session, msg);
        break;

      case 'SET_READY':
        await this.handleSetReady(connId, session, msg);
        break;

      case 'SEAT_ACTION':
        await this.handleSeatAction(connId, session, msg);
        break;

      case 'LEAVE_ROOM':
        await this.handleLeaveRoom(session);
        break;

      case 'GAME_ACTION':
        await this.handleGameAction(connId, session, msg);
        break;

      case 'UPDATE_PROFILE':
        await this.handleUpdateProfile(connId, session, msg);
        break;

      case 'CHAT_MESSAGE':
        await this.handleChatMessage(connId, session, msg);
        break;

      default:
        await this.sendError(connId, msg.requestId, msg.playerId, 'UNKNOWN_TYPE', `未知消息类型: ${msg.type}`);
    }
  }

  private async handleJoin(connId: string, msg: ProtocolMessage): Promise<void> {
    if (this.status === 'closed') {
      await this.sendError(connId, msg.requestId, msg.playerId, 'ROOM_CLOSED', '房间已关闭');
      return;
    }

    const payload = (msg.payload ?? {}) as JoinRoomPayload;
    const isHost = msg.playerId === this.hostPlayerId;

    if (!isHost && payload.inviteToken !== this.inviteToken) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'INVALID_INVITE_TOKEN', '邀请令牌无效');
      return;
    }

    // Check if player already has a seat (rejoining via JOIN_ROOM)
    const existing = this.sessionsByPlayer.get(msg.playerId);
    if (existing && existing.seatIndex !== null) {
      if (existing.connId && existing.connId !== connId) {
        this.playerByConn.delete(existing.connId);
      }
      existing.connId = connId;
      existing.nickname = payload.nickname || existing.nickname;
      existing.avatar = payload.avatar ? sanitizeAvatar(payload.avatar) : existing.avatar;
      this.playerByConn.set(connId, existing.playerId);
      const seat = this.seats[existing.seatIndex];
      if (seat) {
        seat.online = true;
        seat.nickname = existing.nickname;
        seat.avatar = existing.avatar;
      }
      await this.sendToConn<AuthOkPayload>(
        connId,
        'AUTH_OK',
        existing.playerId,
        {
          sessionToken: existing.sessionToken,
          seatIndex: existing.seatIndex,
          status: 'seated',
          isHost
        },
        msg.requestId
      );
      this.stateVersion++;
      await this.broadcastSnapshots();
      return;
    }

    if (this.status !== 'waiting') {
      await this.sendError(connId, msg.requestId, msg.playerId, 'GAME_ALREADY_STARTED', '对局已开始，暂不可新加入');
      return;
    }

    const sessionToken = randomId('tok', 16);
    const nickname = (payload.nickname || '玩家').slice(0, 16);
    const avatar = sanitizeAvatar(payload.avatar);

    if (!isHost && this.requireApproval) {
      if (existing?.connId && existing.connId !== connId) {
        this.playerByConn.delete(existing.connId);
      }
      const session: ClientSession = {
        playerId: msg.playerId,
        sessionToken,
        nickname,
        avatar,
        connId,
        seatIndex: null,
        approved: false
      };
      this.sessionsByPlayer.set(msg.playerId, session);
      this.playerByConn.set(connId, msg.playerId);
      if (!this.pendingPlayers.some((p) => p.playerId === msg.playerId)) {
        this.pendingPlayers.push({
          playerId: msg.playerId,
          nickname,
          avatar,
          requestedAt: Date.now()
        });
      }
      await this.sendToConn<AuthOkPayload>(
        connId,
        'AUTH_OK',
        msg.playerId,
        {
          sessionToken,
          seatIndex: null,
          status: 'pending_approval',
          isHost: false
        },
        msg.requestId
      );
      this.stateVersion++;
      await this.broadcastSnapshots();
      return;
    }

    const assignedSeat = this.assignFreeSeat(msg.playerId, nickname, avatar, isHost, payload.preferredSeat);
    if (assignedSeat === null) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'ROOM_FULL', '房间座位已满');
      return;
    }

    const session: ClientSession = {
      playerId: msg.playerId,
      sessionToken,
      nickname,
      avatar,
      connId,
      seatIndex: assignedSeat,
      approved: true
    };
    this.sessionsByPlayer.set(msg.playerId, session);
    this.playerByConn.set(connId, msg.playerId);

    await this.sendToConn<AuthOkPayload>(
      connId,
      'AUTH_OK',
      msg.playerId,
      {
        sessionToken,
        seatIndex: assignedSeat,
        status: 'seated',
        isHost
      },
      msg.requestId
    );
    this.stateVersion++;
    await this.broadcastSnapshots();
  }

  private assignFreeSeat(
    playerId: string,
    nickname: string,
    avatar: string,
    isHost: boolean,
    preferredSeat?: number
  ): number | null {
    let targetSeat =
      preferredSeat !== undefined && this.seats[preferredSeat] && this.seats[preferredSeat].playerId === null
        ? this.seats[preferredSeat]
        : this.seats.find((s) => s.playerId === null);

    if (!targetSeat) return null;
    targetSeat.playerId = playerId;
    targetSeat.nickname = nickname;
    targetSeat.avatar = avatar;
    targetSeat.isAi = false;
    targetSeat.isHost = isHost;
    targetSeat.ready = isHost;
    targetSeat.online = true;
    targetSeat.isTrustee = false;
    return targetSeat.seatIndex;
  }

  private async handleReconnect(connId: string, msg: ProtocolMessage): Promise<void> {
    if (this.status === 'closed') {
      await this.sendError(connId, msg.requestId, msg.playerId, 'ROOM_CLOSED', '房间已关闭');
      return;
    }
    const session = this.sessionsByPlayer.get(msg.playerId);
    if (!session || !msg.sessionToken || session.sessionToken !== msg.sessionToken) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'RECONNECT_DENIED', '会话已失效，无法恢复座位');
      return;
    }
    if (session.connId && session.connId !== connId) {
      this.playerByConn.delete(session.connId);
    }
    session.connId = connId;
    this.playerByConn.set(connId, session.playerId);
    if (session.seatIndex !== null && this.seats[session.seatIndex]) {
      this.seats[session.seatIndex].online = true;
    }
    await this.sendToConn<AuthOkPayload>(
      connId,
      'AUTH_OK',
      session.playerId,
      {
        sessionToken: session.sessionToken,
        seatIndex: session.seatIndex,
        status: session.seatIndex !== null ? 'seated' : 'pending_approval',
        isHost: session.playerId === this.hostPlayerId
      },
      msg.requestId
    );
    this.stateVersion++;
    await this.broadcastSnapshots();
  }

  private async handleHostOnlyAction(
    connId: string,
    session: ClientSession,
    msg: ProtocolMessage
  ): Promise<void> {
    if (session.playerId !== this.hostPlayerId) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'FORBIDDEN', '仅房主可执行此操作');
      return;
    }

    const payload = (msg.payload ?? {}) as Record<string, unknown>;

    if (msg.type === 'APPROVE_PLAYER') {
      const targetId = String(payload.playerId ?? '');
      const pending = this.pendingPlayers.find((p) => p.playerId === targetId);
      const targetSession = this.sessionsByPlayer.get(targetId);
      if (!pending || !targetSession) {
        await this.sendError(connId, msg.requestId, msg.playerId, 'NOT_FOUND', '未找到待审批玩家');
        return;
      }
      const seatIdx = this.assignFreeSeat(targetId, pending.nickname, pending.avatar, false);
      if (seatIdx === null) {
        await this.sendError(connId, msg.requestId, msg.playerId, 'ROOM_FULL', '座位已满，无法批准');
        return;
      }
      this.seats[seatIdx].online = Boolean(targetSession.connId);
      this.pendingPlayers = this.pendingPlayers.filter((p) => p.playerId !== targetId);
      targetSession.seatIndex = seatIdx;
      targetSession.approved = true;
      if (targetSession.connId) {
        await this.sendToConn<AuthOkPayload>(targetSession.connId, 'AUTH_OK', targetId, {
          sessionToken: targetSession.sessionToken,
          seatIndex: seatIdx,
          status: 'seated',
          isHost: false
        });
      }
      this.stateVersion++;
      await this.broadcastSnapshots(connId, msg.requestId);
      return;
    }

    if (msg.type === 'REJECT_PLAYER') {
      const targetId = String(payload.playerId ?? '');
      this.pendingPlayers = this.pendingPlayers.filter((p) => p.playerId !== targetId);
      const targetSession = this.sessionsByPlayer.get(targetId);
      if (targetSession?.connId) {
        await this.sendError(targetSession.connId, '', targetId, 'REJECTED', '房主未批准您加入房间');
        await this.transport.close(targetSession.connId);
      }
      this.sessionsByPlayer.delete(targetId);
      this.stateVersion++;
      await this.broadcastSnapshots(connId, msg.requestId);
      return;
    }

    if (msg.type === 'KICK_PLAYER') {
      const targetId = String(payload.playerId ?? '');
      if (targetId === this.hostPlayerId) {
        await this.sendError(connId, msg.requestId, msg.playerId, 'CANNOT_KICK_HOST', '不能踢出房主');
        return;
      }
      const targetSeat = this.seats.find((s) => s.playerId === targetId);
      if (targetSeat) {
        this.clearSeat(targetSeat.seatIndex);
      }
      const targetSession = this.sessionsByPlayer.get(targetId);
      if (targetSession?.connId) {
        await this.sendError(targetSession.connId, '', targetId, 'KICKED', '您已被房主移出房间');
        await this.transport.close(targetSession.connId);
      }
      this.sessionsByPlayer.delete(targetId);
      this.stateVersion++;
      await this.broadcastSnapshots(connId, msg.requestId);
      return;
    }

    if (msg.type === 'ADD_AI') {
      if (this.status !== 'waiting') {
        await this.sendError(connId, msg.requestId, msg.playerId, 'INVALID_PHASE', '当前阶段无法添加 AI');
        return;
      }
      const seatIdx = typeof payload.seatIndex === 'number' ? payload.seatIndex : undefined;
      const targetSeat =
        seatIdx !== undefined && this.seats[seatIdx]?.playerId === null
          ? this.seats[seatIdx]
          : this.seats.find((s) => s.playerId === null);
      if (!targetSeat) {
        await this.sendError(connId, msg.requestId, msg.playerId, 'ROOM_FULL', '没有空座位可添加 AI');
        return;
      }
      const aiNames = ['智能东坡', 'AI竹影', 'AI清风', 'AI墨韵'];
      targetSeat.playerId = `ai_${targetSeat.seatIndex}_${randomId('', 4)}`;
      targetSeat.nickname = aiNames[targetSeat.seatIndex % aiNames.length];
      targetSeat.avatar = `av${(targetSeat.seatIndex % 6) + 2}`;
      targetSeat.isAi = true;
      targetSeat.isHost = false;
      targetSeat.ready = true;
      targetSeat.online = true;
      this.stateVersion++;
      await this.broadcastSnapshots(connId, msg.requestId);
      return;
    }

    if (msg.type === 'REMOVE_AI') {
      if (this.status !== 'waiting') {
        await this.sendError(connId, msg.requestId, msg.playerId, 'INVALID_PHASE', '当前阶段无法移除 AI');
        return;
      }
      const seatIdx = Number(payload.seatIndex);
      const seat = this.seats[seatIdx];
      if (!seat || !seat.isAi) {
        await this.sendError(connId, msg.requestId, msg.playerId, 'NOT_AI_SEAT', '该座位不是 AI');
        return;
      }
      this.clearSeat(seatIdx);
      this.stateVersion++;
      await this.broadcastSnapshots(connId, msg.requestId);
      return;
    }

    if (msg.type === 'UPDATE_RULES') {
      await this.sendError(connId, msg.requestId, msg.playerId, 'RULES_LOCKED', '房间创建后不可修改规则');
      return;
    }

    if (msg.type === 'START_GAME') {
      if (this.status !== 'waiting' && this.status !== 'finished') {
        await this.sendError(connId, msg.requestId, msg.playerId, 'GAME_ALREADY_STARTED', '对局已在进行中');
        return;
      }
      const fillAi = Boolean(payload.autoFillAi);
      if (fillAi && this.gameModule.supportsAiFill) {
        for (const seat of this.seats) {
          if (seat.playerId === null) {
            const aiNames = ['智能东坡', 'AI竹影', 'AI清风', 'AI墨韵'];
            seat.playerId = `ai_${seat.seatIndex}_${randomId('', 4)}`;
            seat.nickname = aiNames[seat.seatIndex % aiNames.length];
            seat.avatar = `av${(seat.seatIndex % 6) + 2}`;
            seat.isAi = true;
            seat.ready = true;
            seat.online = true;
          }
        }
      }

      const seated = this.seats.filter((s) => s.playerId !== null);
      const requiredPlayers = this.getConfiguredPlayerLimit() ?? this.gameModule.minPlayers;
      if (seated.length < requiredPlayers) {
        await this.sendError(
          connId,
          msg.requestId,
          msg.playerId,
          'NOT_ENOUGH_PLAYERS',
          `需要至少 ${requiredPlayers} 名玩家（可点击「补齐 AI」或等待好友加入）`
        );
        return;
      }

      const notReady = seated.find((s) => !s.isHost && !s.isAi && !s.ready);
      if (notReady) {
        await this.sendError(connId, msg.requestId, msg.playerId, 'PLAYERS_NOT_READY', `${notReady.nickname} 尚未准备`);
        return;
      }

      for (const seat of this.seats) {
        seat.isTrustee = false;
      }
      this.status = 'playing';
      this.gameState = this.gameModule.initState(this.config, this.seed);
      this.stateVersion++;
      await this.broadcastSnapshots(connId, msg.requestId);
      this.scheduleAiTurnIfNeeded();
    }
  }

  private createEmptySeat(idx: number): RoomSeat {
    return {
      seatIndex: idx,
      playerId: null,
      nickname: `空位 ${idx + 1}`,
      avatar: 'av1',
      isAi: false,
      isHost: false,
      ready: false,
      online: false,
      isTrustee: false
    };
  }

  private getConfiguredPlayerLimit(): number | null {
    const raw = this.config.playerCount;
    if (typeof raw !== 'number' || !Number.isInteger(raw)) return null;
    return Math.min(this.gameModule.maxPlayers, Math.max(this.gameModule.minPlayers, raw));
  }

  private clearSeat(seatIndex: number): void {
    const s = this.seats[seatIndex];
    if (!s) return;
    s.playerId = null;
    s.nickname = `空位 ${seatIndex + 1}`;
    s.avatar = 'av1';
    s.isAi = false;
    s.isHost = false;
    s.ready = false;
    s.online = false;
    s.isTrustee = false;
  }

  private async handleSetReady(
    connId: string,
    session: ClientSession,
    msg: ProtocolMessage
  ): Promise<void> {
    if (session.seatIndex === null || !this.seats[session.seatIndex]) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'NO_SEAT', '您尚未入座');
      return;
    }
    const payload = (msg.payload ?? {}) as { ready?: boolean };
    this.seats[session.seatIndex].ready = Boolean(payload.ready);
    this.stateVersion++;
    await this.broadcastSnapshots(connId, msg.requestId);
  }

  private async handleSeatAction(
    connId: string,
    session: ClientSession,
    msg: ProtocolMessage
  ): Promise<void> {
    if (this.status !== 'waiting') {
      await this.sendError(connId, msg.requestId, msg.playerId, 'INVALID_PHASE', '对局进行中不可换座');
      return;
    }
    const payload = (msg.payload ?? {}) as { targetSeat?: number };
    const targetIdx = Number(payload.targetSeat);
    const targetSeat = this.seats[targetIdx];
    if (!targetSeat || targetSeat.playerId !== null) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'SEAT_TAKEN', '目标座位已被占用');
      return;
    }

    const oldIdx = session.seatIndex;
    const isHost = session.playerId === this.hostPlayerId;
    if (oldIdx !== null) {
      this.clearSeat(oldIdx);
    }
    targetSeat.playerId = session.playerId;
    targetSeat.nickname = session.nickname;
    targetSeat.avatar = session.avatar;
    targetSeat.isHost = isHost;
    targetSeat.ready = isHost;
    targetSeat.online = true;
    session.seatIndex = targetIdx;
    this.stateVersion++;
    await this.broadcastSnapshots(connId, msg.requestId);
  }

  private async handleLeaveRoom(session: ClientSession): Promise<void> {
    if (session.playerId === this.hostPlayerId) {
      await this.stop();
      return;
    }
    this.chatRateCounters.delete(session.playerId);
    this.pendingPlayers = this.pendingPlayers.filter((p) => p.playerId !== session.playerId);
    if (session.seatIndex !== null && this.status === 'waiting') {
      this.clearSeat(session.seatIndex);
    } else if (session.seatIndex !== null) {
      this.seats[session.seatIndex].online = false;
    }
    if (session.connId) {
      this.playerByConn.delete(session.connId);
      const connId = session.connId;
      session.connId = null;
      await this.transport.close(connId);
    }
    if (this.status === 'waiting') {
      this.sessionsByPlayer.delete(session.playerId);
    }
    this.stateVersion++;
    await this.broadcastSnapshots();
  }

  private async handleUpdateProfile(
    connId: string,
    session: ClientSession,
    msg: ProtocolMessage
  ): Promise<void> {
    const payload = (msg.payload ?? {}) as UpdateProfilePayload;
    let changed = false;

    if (typeof payload.nickname === 'string') {
      const trimmed = payload.nickname.trim().slice(0, 16);
      if (trimmed) {
        session.nickname = trimmed;
        changed = true;
      }
    }

    if (typeof payload.avatar === 'string') {
      session.avatar = sanitizeAvatar(payload.avatar);
      changed = true;
    }

    if (session.seatIndex !== null && this.seats[session.seatIndex]) {
      this.seats[session.seatIndex].nickname = session.nickname;
      this.seats[session.seatIndex].avatar = session.avatar;
    }

    const pending = this.pendingPlayers.find((p) => p.playerId === session.playerId);
    if (pending) {
      pending.nickname = session.nickname;
      pending.avatar = session.avatar;
    }

    if (changed) {
      this.stateVersion++;
    }
    await this.broadcastSnapshots(connId, msg.requestId);
  }

  private async handleChatMessage(
    connId: string,
    session: ClientSession,
    msg: ProtocolMessage
  ): Promise<void> {
    if (!session.approved || session.seatIndex === null) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'NO_SEAT', '入座后才可发送互动消息');
      return;
    }

    const now = Date.now();
    const recent = (this.chatRateCounters.get(session.playerId) ?? []).filter((t) => now - t < 4000);
    if (recent.length >= 5) {
      this.chatRateCounters.set(session.playerId, recent);
      await this.sendError(connId, msg.requestId, msg.playerId, 'CHAT_COOLDOWN', '发送太快啦，请稍候再试');
      return;
    }

    const payload = (msg.payload ?? {}) as Partial<SendChatPayload>;
    const validKinds: ChatMessageKind[] = ['emoji', 'quick', 'text'];
    const kind: ChatMessageKind = validKinds.includes(payload.kind as ChatMessageKind)
      ? (payload.kind as ChatMessageKind)
      : 'text';
    const maxLen = kind === 'emoji' ? 16 : kind === 'quick' ? 40 : 80;
    const rawContent = typeof payload.content === 'string' ? payload.content.trim() : '';
    const content = rawContent.slice(0, maxLen);

    if (!content) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'EMPTY_CHAT_MESSAGE', '消息内容不能为空');
      return;
    }

    recent.push(now);
    this.chatRateCounters.set(session.playerId, recent);

    const item: ChatMessageItem = {
      id: randomId('msg', 8),
      roomId: this.roomId,
      playerId: session.playerId,
      seatIndex: session.seatIndex,
      nickname: session.nickname,
      avatar: session.avatar,
      kind,
      content,
      emojiId: typeof payload.emojiId === 'string' ? payload.emojiId.slice(0, 24) : undefined,
      phraseId: typeof payload.phraseId === 'string' ? payload.phraseId.slice(0, 24) : undefined,
      timestamp: now
    };

    for (const target of this.sessionsByPlayer.values()) {
      if (!target.connId) continue;
      const reqId = target.connId === connId ? msg.requestId : undefined;
      await this.sendToConn(target.connId, 'CHAT_MESSAGE', target.playerId, item, reqId);
    }
  }

  private async handleGameAction(
    connId: string,
    session: ClientSession,
    msg: ProtocolMessage
  ): Promise<void> {
    if (this.status !== 'playing' || !this.gameState) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'NOT_PLAYING', '游戏尚未开始');
      return;
    }
    if (session.seatIndex === null) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'NO_SEAT', '旁观者无操作权限');
      return;
    }

    const action = msg.payload as Record<string, unknown>;
    // Only host can advance NEXT_ROUND when round ends, or any seated human? Let any seated human or host trigger NEXT_ROUND cleanly if host agrees (prefer host or first click)
    if (action?.type === 'NEXT_ROUND' && session.playerId !== this.hostPlayerId) {
      await this.sendError(connId, msg.requestId, msg.playerId, 'FORBIDDEN', '请由房主点击开始下一局');
      return;
    }

    const validation = this.gameModule.validateAction(this.gameState, session.seatIndex, action, this.config);
    if (!validation.valid) {
      await this.sendError(
        connId,
        msg.requestId,
        msg.playerId,
        validation.code ?? 'INVALID_ACTION',
        validation.reason ?? '非法操作'
      );
      return;
    }

    if (action?.type === 'TOGGLE_TRUSTEE' && this.seats[session.seatIndex]) {
      this.seats[session.seatIndex].isTrustee = Boolean(action.enabled);
    }

    await this.applyAndBroadcast(session.seatIndex, action, connId, msg.requestId);
  }

  private async applyAndBroadcast(
    seatIndex: number,
    action: unknown,
    ackConnId?: string,
    ackRequestId?: string
  ): Promise<void> {
    const result = this.gameModule.applyAction(this.gameState, seatIndex, action, this.config);
    this.gameState = result.nextState;
    this.stateVersion++;

    if (this.gameModule.isGameOver(this.gameState)) {
      this.status = 'finished';
    }

    if (result.events && result.events.length > 0) {
      for (const ev of result.events) {
        await this.broadcastAll('GAME_EVENT', ev);
      }
    }

    await this.broadcastSnapshots(ackConnId, ackRequestId);
    this.scheduleAiTurnIfNeeded();
  }

  private scheduleAiTurnIfNeeded(): void {
    if (this.aiTimer) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    if (this.status !== 'playing' || !this.gameState) return;
    if (this.gameModule.isGameOver(this.gameState)) return;

    // Check which seat(s) need AI execution via public playerView ONLY
    for (const seat of this.seats) {
      if (!seat.playerId) continue;
      if (!seat.isAi && !seat.isTrustee) continue;

      const view = this.gameModule.getPlayerView(this.gameState, seat.seatIndex, this.config);
      const aiAction = this.gameModule.computeAiAction(view, seat.seatIndex, this.config);
      if (aiAction) {
        this.aiTimer = setTimeout(() => {
          this.enqueue(() => this.executeAiAction(seat.seatIndex));
        }, Math.max(this.aiDelayMs, this.gameModule.aiDelayMs?.(this.gameState) ?? 0));
        return;
      }
    }
  }

  private async executeAiAction(seatIndex: number): Promise<void> {
    if (this.status !== 'playing' || !this.gameState) return;
    const seat = this.seats[seatIndex];
    if (!seat || (!seat.isAi && !seat.isTrustee)) return;

    const view = this.gameModule.getPlayerView(this.gameState, seatIndex, this.config);
    const aiAction = this.gameModule.computeAiAction(view, seatIndex, this.config);
    if (!aiAction) return;

    const check = this.gameModule.validateAction(this.gameState, seatIndex, aiAction, this.config);
    if (!check.valid) return;

    await this.applyAndBroadcast(seatIndex, aiAction);
  }
}
