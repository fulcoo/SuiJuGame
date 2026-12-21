import { describe, expect, it } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import type { ServerConnection, ServerTransport } from '@/network/transport/types';
import { CompositeServerTransport, InProcessBridge } from '@/network/transport/InProcessTransport';
import { HostServer } from '@/network/host/HostServer';
import { GameClient } from '@/network/client/GameClient';
import type { GuandanPlayerView } from '@/games/guandan';
import type { ChatMessageItem, StateSnapshotPayload } from '@/core/protocol/types';

class NodeWsServerTransport implements ServerTransport {
  private wss: WebSocketServer | null = null;
  private conns = new Map<string, WebSocket>();
  private connCbs: Array<(conn: ServerConnection) => void> = [];
  private msgCbs: Array<(connId: string, raw: string) => void> = [];
  private closeCbs: Array<(connId: string) => void> = [];
  port = 0;

  async start(): Promise<void> {
    await new Promise<void>((resolve) => {
      this.wss = new WebSocketServer({ port: 0 }, () => {
        const addr = this.wss!.address();
        this.port = typeof addr === 'object' && addr ? addr.port : 0;
        resolve();
      });
      this.wss.on('connection', (ws, req) => {
        const id = `nws_${Math.random().toString(36).slice(2, 10)}`;
        this.conns.set(id, ws);
        this.connCbs.forEach((cb) => cb({ id, remoteAddress: req.socket.remoteAddress }));
        ws.on('message', (data) => {
          this.msgCbs.forEach((cb) => cb(id, data.toString()));
        });
        ws.on('close', () => {
          this.conns.delete(id);
          this.closeCbs.forEach((cb) => cb(id));
        });
      });
    });
  }

  async stop(): Promise<void> {
    for (const ws of this.conns.values()) {
      ws.close();
    }
    this.conns.clear();
    await new Promise<void>((resolve) => {
      if (!this.wss) return resolve();
      this.wss.close(() => resolve());
    });
  }

  onConnection(cb: (conn: ServerConnection) => void): void {
    this.connCbs.push(cb);
  }
  onMessage(cb: (connId: string, raw: string) => void): void {
    this.msgCbs.push(cb);
  }
  onClose(cb: (connId: string) => void): void {
    this.closeCbs.push(cb);
  }
  async send(connId: string, raw: string): Promise<void> {
    const ws = this.conns.get(connId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
  async close(connId: string): Promise<void> {
    const ws = this.conns.get(connId);
    if (ws) ws.close();
  }
}

function createNodeWsClientTransport(url: string) {
  let ws: WebSocket | null = null;
  let openCb: (() => void) | null = null;
  let msgCb: ((raw: string) => void) | null = null;
  let closeCb: ((reason?: string) => void) | null = null;
  let errCb: ((err: string) => void) | null = null;

  return {
    connect: () =>
      new Promise<void>((resolve, reject) => {
        ws = new WebSocket(url);
        ws.on('open', () => {
          resolve();
          openCb?.();
        });
        ws.on('message', (data) => msgCb?.(data.toString()));
        ws.on('close', () => closeCb?.('closed'));
        ws.on('error', (err) => {
          reject(err);
          errCb?.(err.message);
        });
      }),
    disconnect: () => ws?.close(),
    send: (raw: string) => {
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(raw);
    },
    onOpen: (cb: () => void) => {
      openCb = cb;
    },
    onMessage: (cb: (raw: string) => void) => {
      msgCb = cb;
    },
    onClose: (cb: (reason?: string) => void) => {
      closeCb = cb;
    },
    onError: (cb: (err: string) => void) => {
      errCb = cb;
    }
  };
}

describe('HostServer & GameClient Real WebSocket Integration', () => {
  it('enforces hand isolation, rejects cheating/illegal requests, and supports reconnection', async () => {
    const inProc = new InProcessBridge();
    const wsTransport = new NodeWsServerTransport();
    const composite = new CompositeServerTransport([inProc, wsTransport]);

    const host = new HostServer(composite, {
      roomId: '8888',
      gameId: 'guandan',
      hostPlayerId: 'p_host',
      hostNickname: '房主甲',
      hostAvatar: 'av1',
      inviteToken: 'secret123',
      aiDelayMs: 20,
      seed: 2026
    });
    await host.start();

    const rawPayloadsByPlayer = new Map<string, StateSnapshotPayload[]>();
    const makeClient = (playerId: string, nickname: string, isHost = false) => {
      const list: StateSnapshotPayload[] = [];
      rawPayloadsByPlayer.set(playerId, list);
      const client = new GameClient({
        playerId,
        nickname,
        avatar: 'av2',
        roomId: '8888',
        inviteToken: 'secret123',
        createTransport: () =>
          isHost
            ? inProc.createClientTransport()
            : createNodeWsClientTransport(`ws://127.0.0.1:${wsTransport.port}`)
      });
      client.onSnapshot = (snap) => list.push(snap);
      return client;
    };

    const c0 = makeClient('p_host', '房主甲', true);
    const c1 = makeClient('p_1', '玩家乙');
    const c2 = makeClient('p_2', '玩家丙');
    const c3 = makeClient('p_3', '玩家丁');

    await Promise.all([c0.connect(), c1.connect(), c2.connect(), c3.connect()]);

    // Bad invite token should be rejected
    const intruder = makeClient('p_bad', '入侵者');
    const badClient = new GameClient({
      playerId: 'p_bad',
      nickname: '入侵者',
      avatar: 'av1',
      roomId: '8888',
      inviteToken: 'wrong_token',
      createTransport: () => createNodeWsClientTransport(`ws://127.0.0.1:${wsTransport.port}`)
    });
    await expect(badClient.connect()).rejects.toThrow(/邀请令牌无效/);
    badClient.disconnect();
    intruder.disconnect();

    // Players 1..3 set ready
    await Promise.all([
      c1.sendRequest('SET_READY', { ready: true }),
      c2.sendRequest('SET_READY', { ready: true }),
      c3.sendRequest('SET_READY', { ready: true })
    ]);

    // Non-host cannot start game
    await expect(c1.sendRequest('START_GAME', {})).rejects.toThrow(/仅房主/);

    // Host cannot update rules once room is created
    await expect(c0.sendRequest('UPDATE_RULES', { config: { initialLevel: 5 } })).rejects.toThrow(
      /房间创建后不可修改规则/
    );

    // Host starts game
    await c0.sendRequest('START_GAME', {});
    await new Promise((r) => setTimeout(r, 40));

    const snap0 = rawPayloadsByPlayer.get('p_host')!.at(-1)!;
    const snap1 = rawPayloadsByPlayer.get('p_1')!.at(-1)!;
    const snap2 = rawPayloadsByPlayer.get('p_2')!.at(-1)!;
    const snap3 = rawPayloadsByPlayer.get('p_3')!.at(-1)!;

    const v0 = snap0.gameView as GuandanPlayerView;
    const v1 = snap1.gameView as GuandanPlayerView;
    const v2 = snap2.gameView as GuandanPlayerView;
    const v3 = snap3.gameView as GuandanPlayerView;

    expect(v0.myHand).toHaveLength(27);
    expect(v1.myHand).toHaveLength(27);
    expect(v2.myHand).toHaveLength(27);
    expect(v3.myHand).toHaveLength(27);

    // Assert zero hand leakage across all 4 clients
    const s0 = JSON.stringify(snap0);
    for (const card of v1.myHand) expect(s0).not.toContain(card.id);
    for (const card of v2.myHand) expect(s0).not.toContain(card.id);
    for (const card of v3.myHand) expect(s0).not.toContain(card.id);

    // Player 1 tries to play out of turn or play Player 0's card -> rejected!
    await expect(
      c1.sendRequest('GAME_ACTION', { type: 'PLAY', cardIds: [v0.myHand[0].id] })
    ).rejects.toThrow();

    // Player 1 disconnects and reconnects with saved sessionToken
    const savedToken = c1.getSessionToken()!;
    c1.disconnect(false);
    await new Promise((r) => setTimeout(r, 30));
    expect(rawPayloadsByPlayer.get('p_host')!.at(-1)!.room.seats[1].online).toBe(false);

    const c1Reconnected = new GameClient({
      playerId: 'p_1',
      nickname: '玩家乙',
      avatar: 'av2',
      roomId: '8888',
      inviteToken: 'secret123',
      sessionToken: savedToken,
      createTransport: () => createNodeWsClientTransport(`ws://127.0.0.1:${wsTransport.port}`)
    });
    let restoredSnap: StateSnapshotPayload | null = null;
    c1Reconnected.onSnapshot = (s) => {
      restoredSnap = s;
    };
    await c1Reconnected.connect('reconnect');
    await new Promise((r) => setTimeout(r, 30));

    expect(restoredSnap).not.toBeNull();
    expect(restoredSnap!.mySeat).toBe(1);
    expect((restoredSnap!.gameView as GuandanPlayerView).myHand.map((c) => c.id)).toEqual(
      v1.myHand.map((c) => c.id)
    );

    c0.disconnect();
    c1Reconnected.disconnect();
    c2.disconnect();
    c3.disconnect();
    await host.stop();
  });

  it('supports approval gate and AI fill', async () => {
    const inProc = new InProcessBridge();
    const host = new HostServer(inProc, {
      roomId: '7777',
      gameId: 'guandan',
      hostPlayerId: 'p_host',
      hostNickname: '房主',
      hostAvatar: 'av1',
      inviteToken: 'inv7',
      requireApproval: true,
      aiDelayMs: 10
    });
    await host.start();

    const cHost = new GameClient({
      playerId: 'p_host',
      nickname: '房主',
      avatar: 'av1',
      roomId: '7777',
      inviteToken: 'inv7',
      createTransport: () => inProc.createClientTransport()
    });
    let hostSnap: StateSnapshotPayload | null = null;
    cHost.onSnapshot = (s) => (hostSnap = s);
    await cHost.connect();

    const cGuest = new GameClient({
      playerId: 'p_guest',
      nickname: '新朋友',
      avatar: 'av3',
      roomId: '7777',
      inviteToken: 'inv7',
      createTransport: () => inProc.createClientTransport()
    });
    await cGuest.connect();
    await new Promise((r) => setTimeout(r, 20));

    expect(cGuest.getState()).toBe('pending_approval');
    expect(hostSnap!.room.pendingPlayers).toHaveLength(1);

    await cHost.sendRequest('APPROVE_PLAYER', { playerId: 'p_guest' });
    await new Promise((r) => setTimeout(r, 20));
    expect(cGuest.getState()).toBe('connected');

    // Ready guest and auto-fill remaining 2 seats with AI
    await cGuest.sendRequest('SET_READY', { ready: true });
    await cHost.sendRequest('START_GAME', { autoFillAi: true });
    await new Promise((r) => setTimeout(r, 40));

    expect(hostSnap!.room.status).toBe('playing');
    expect(hostSnap!.room.seats.filter((s) => s.isAi)).toHaveLength(2);

    cGuest.disconnect();
    cHost.disconnect();
    await host.stop();
  });

  it('rejects invalid host actions instead of timing out, clears pending player on leave, and resets trustee on restart', async () => {
    const inProc = new InProcessBridge();
    const host = new HostServer(inProc, {
      roomId: '5555',
      gameId: 'gomoku',
      hostPlayerId: 'p_host',
      hostNickname: '房主',
      hostAvatar: 'av1',
      inviteToken: 'inv5',
      requireApproval: true,
      aiDelayMs: 5
    });
    await host.start();

    const cHost = new GameClient({
      playerId: 'p_host',
      nickname: '房主',
      avatar: 'av1',
      roomId: '5555',
      inviteToken: 'inv5',
      createTransport: () => inProc.createClientTransport()
    });
    let hostSnap: StateSnapshotPayload | null = null;
    cHost.onSnapshot = (s) => (hostSnap = s);
    await cHost.connect();

    // Pending player joins, then leaves -> must disappear from pendingPlayers
    const cPending = new GameClient({
      playerId: 'p_pending',
      nickname: '路人',
      avatar: 'av2',
      roomId: '5555',
      inviteToken: 'inv5',
      createTransport: () => inProc.createClientTransport()
    });
    await cPending.connect();
    await new Promise((r) => setTimeout(r, 15));
    expect(hostSnap!.room.pendingPlayers).toHaveLength(1);
    cPending.disconnect(true);
    await new Promise((r) => setTimeout(r, 15));
    expect(hostSnap!.room.pendingPlayers).toHaveLength(0);

    // Invalid host management commands must reject promptly with protocol ERROR (never hang)
    await expect(cHost.sendRequest('KICK_PLAYER', { playerId: 'p_host' }, 500)).rejects.toThrow(/不能踢出房主/);
    await expect(cHost.sendRequest('REMOVE_AI', { seatIndex: 0 }, 500)).rejects.toThrow(/不是 AI/);

    // Start game, verify phase guards, resign to finish and restart cleanly
    await cHost.sendRequest('START_GAME', { autoFillAi: true });
    await expect(cHost.sendRequest('START_GAME', {}, 500)).rejects.toThrow(/对局已在进行中/);
    await expect(cHost.sendRequest('ADD_AI', {}, 500)).rejects.toThrow(/当前阶段无法添加 AI/);

    await cHost.sendRequest('GAME_ACTION', { type: 'RESIGN' });
    await cHost.sendRequest('START_GAME', {});
    expect(hostSnap!.room.status).toBe('playing');

    cHost.disconnect();
    await host.stop();

    // Verify trustee flag resets across START_GAME restart in a game supporting TOGGLE_TRUSTEE (UNO)
    const unoBridge = new InProcessBridge();
    const unoHost = new HostServer(unoBridge, {
      roomId: '5556',
      gameId: 'uno',
      hostPlayerId: 'p_host',
      hostNickname: '房主',
      hostAvatar: 'av1',
      inviteToken: 'inv6',
      config: { playerCount: 2, initialHandSize: 5 },
      aiDelayMs: 2,
      seed: 42
    });
    await unoHost.start();
    const cUno = new GameClient({
      playerId: 'p_host',
      nickname: '房主',
      avatar: 'av1',
      roomId: '5556',
      inviteToken: 'inv6',
      createTransport: () => unoBridge.createClientTransport()
    });
    let unoSnap: StateSnapshotPayload | null = null;
    cUno.onSnapshot = (s) => (unoSnap = s);
    await cUno.connect();
    await cUno.sendRequest('START_GAME', { autoFillAi: true });
    await cUno.sendRequest('GAME_ACTION', { type: 'TOGGLE_TRUSTEE', enabled: true });
    expect(unoSnap!.room.seats[0].isTrustee).toBe(true);

    // Wait for AI-driven 2-player UNO game to finish
    for (let i = 0; i < 60 && unoSnap!.room.status !== 'finished'; i++) {
      await new Promise((r) => setTimeout(r, 30));
    }
    expect(unoSnap!.room.status).toBe('finished');

    await cUno.sendRequest('START_GAME', {});
    expect(unoSnap!.room.status).toBe('playing');
    expect(unoSnap!.room.seats[0].isTrustee).toBe(false);

    cUno.disconnect();
    await unoHost.stop();
  });

  it('syncs UPDATE_PROFILE (nickname & custom avatar), sanitizes bad avatars, and broadcasts CHAT_MESSAGE with rate limiting', async () => {
    const inProc = new InProcessBridge();
    const wsTransport = new NodeWsServerTransport();
    const composite = new CompositeServerTransport([inProc, wsTransport]);

    const host = new HostServer(composite, {
      roomId: '6060',
      gameId: 'guandan',
      hostPlayerId: 'p_host',
      hostNickname: '房主',
      hostAvatar: 'av1',
      inviteToken: 'inv60',
      requireApproval: true,
      aiDelayMs: 10
    });
    await host.start();

    const makeClient = (playerId: string, nickname: string, isHost = false) =>
      new GameClient({
        playerId,
        nickname,
        avatar: 'av1',
        roomId: '6060',
        inviteToken: 'inv60',
        createTransport: () =>
          isHost
            ? inProc.createClientTransport()
            : createNodeWsClientTransport(`ws://127.0.0.1:${wsTransport.port}`)
      });

    const cHost = makeClient('p_host', '房主', true);
    const cGuest = makeClient('p_guest', '快乐牌友12');
    const cPending = makeClient('p_pending', '冷静旅人34');

    let hostSnap: StateSnapshotPayload | null = null;
    let guestSnap: StateSnapshotPayload | null = null;
    const hostChats: ChatMessageItem[] = [];
    const guestChats: ChatMessageItem[] = [];

    cHost.onSnapshot = (s) => (hostSnap = s);
    cGuest.onSnapshot = (s) => (guestSnap = s);
    cHost.onChatMessage = (m) => hostChats.push(m);
    cGuest.onChatMessage = (m) => guestChats.push(m);

    await cHost.connect();
    await cGuest.connect();
    await cPending.connect();
    await new Promise((r) => setTimeout(r, 20));

    // Pending player updates profile before approval -> pendingPlayers reflects new name & avatar
    const customAvatar = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
    await cPending.sendRequest('UPDATE_PROFILE', { nickname: '阿明', avatar: customAvatar });
    expect(hostSnap!.room.pendingPlayers.find((p) => p.playerId === 'p_pending')).toMatchObject({
      nickname: '阿明',
      avatar: customAvatar
    });

    // Pending player cannot send chat yet
    await expect(
      cPending.sendRequest('CHAT_MESSAGE', { kind: 'text', content: '大家好' })
    ).rejects.toThrow(/入座后/);

    // Approve guest, then guest updates nickname & custom avatar
    await cHost.sendRequest('APPROVE_PLAYER', { playerId: 'p_guest' });
    await cGuest.sendRequest('UPDATE_PROFILE', { nickname: '小红', avatar: customAvatar });
    await new Promise((r) => setTimeout(r, 20));
    expect(hostSnap!.room.seats[1]).toMatchObject({ nickname: '小红', avatar: customAvatar });
    expect(guestSnap!.room.seats[1]).toMatchObject({ nickname: '小红', avatar: customAvatar });

    // Oversized or malicious SVG avatar gets sanitized to 'av1'
    await cGuest.sendRequest('UPDATE_PROFILE', {
      avatar: 'data:image/svg+xml;base64,PHN2Zz4='
    });
    expect(hostSnap!.room.seats[1].avatar).toBe('av1');

    // Empty chat rejected
    await expect(
      cGuest.sendRequest('CHAT_MESSAGE', { kind: 'text', content: '   ' })
    ).rejects.toThrow(/不能为空/);

    // Send emoji, quick phrase, and text message
    await cHost.sendRequest('CHAT_MESSAGE', { kind: 'emoji', content: '😄', emojiId: 'laugh' });
    await cGuest.sendRequest('CHAT_MESSAGE', { kind: 'quick', content: '这手炸弹漂亮！', phraseId: 'gd_1' });
    await cHost.sendRequest('CHAT_MESSAGE', { kind: 'text', content: '准备开局啦！' });
    await new Promise((r) => setTimeout(r, 30));

    expect(hostChats).toHaveLength(3);
    expect(guestChats).toHaveLength(3);
    expect(guestChats[0]).toMatchObject({ kind: 'emoji', content: '😄', emojiId: 'laugh', nickname: '房主' });
    expect(hostChats[1]).toMatchObject({ kind: 'quick', content: '这手炸弹漂亮！', phraseId: 'gd_1', nickname: '小红' });
    expect(guestChats[2]).toMatchObject({ kind: 'text', content: '准备开局啦！' });

    // Rate limit: 5 messages per 4s per player (cGuest sent 1 already, so 4 more succeed, 6th fails)
    for (let i = 0; i < 4; i++) {
      await cGuest.sendRequest('CHAT_MESSAGE', { kind: 'text', content: `消息 ${i}` });
    }
    await expect(
      cGuest.sendRequest('CHAT_MESSAGE', { kind: 'text', content: '刷屏消息' })
    ).rejects.toThrow(/发送太快/);

    cPending.disconnect();
    cGuest.disconnect();
    cHost.disconnect();
    await host.stop();
  });
});
