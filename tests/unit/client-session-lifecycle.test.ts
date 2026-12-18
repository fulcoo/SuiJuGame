import { createPinia, setActivePinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROTOCOL_VERSION, type ProtocolError, type ProtocolMessage } from '@/core/protocol/types';
import { GameClient } from '@/network/client/GameClient';
import type { ClientTransport } from '@/network/transport/types';
import { deleteSessionRecord, loadSessionRecord, saveSessionRecord } from '@/storage/db';
import { useRoomStore } from '@/stores/room';

interface FakeTransportHandle {
  transport: ClientTransport;
  emitOpen: () => void;
  emitMessage: (msg: Partial<ProtocolMessage>) => void;
  emitClose: (reason?: string) => void;
  emitError: (msg: string) => void;
  sentMessages: () => ProtocolMessage[];
  disconnectCount: () => number;
}

function createControllableTransport(options?: {
  autoAuth?: boolean;
  failConnectWith?: Error;
  hangConnect?: boolean;
}): { createTransport: () => ClientTransport; handles: FakeTransportHandle[] } {
  const handles: FakeTransportHandle[] = [];

  const createTransport = (): ClientTransport => {
    let openCb: (() => void) | null = null;
    let msgCb: ((raw: string) => void) | null = null;
    let closeCb: ((reason?: string) => void) | null = null;
    let errCb: ((err: string) => void) | null = null;
    const sent: ProtocolMessage[] = [];
    let disconnects = 0;

    const handle: FakeTransportHandle = {
      transport: {
        connect: () => {
          if (options?.failConnectWith) {
            return Promise.reject(options.failConnectWith);
          }
          if (options?.hangConnect) {
            return new Promise<void>(() => {});
          }
          queueMicrotask(() => openCb?.());
          return Promise.resolve();
        },
        disconnect: () => {
          disconnects++;
          closeCb?.('client_disconnect');
        },
        send: (raw: string) => {
          const parsed = JSON.parse(raw) as ProtocolMessage;
          sent.push(parsed);
          if (
            options?.autoAuth &&
            (parsed.type === 'JOIN_ROOM' || parsed.type === 'RECONNECT')
          ) {
            queueMicrotask(() => {
              msgCb?.(
                JSON.stringify({
                  protocolVersion: PROTOCOL_VERSION,
                  type: 'AUTH_OK',
                  requestId: parsed.requestId,
                  playerId: parsed.playerId,
                  roomId: parsed.roomId,
                  stateVersion: 1,
                  timestamp: Date.now(),
                  payload: {
                    sessionToken: 'tok_test',
                    seatIndex: 0,
                    status: 'seated',
                    isHost: false
                  },
                  error: null
                } satisfies ProtocolMessage)
              );
            });
          }
        },
        onOpen: (cb) => {
          openCb = cb;
        },
        onMessage: (cb) => {
          msgCb = cb;
        },
        onClose: (cb) => {
          closeCb = cb;
        },
        onError: (cb) => {
          errCb = cb;
        }
      },
      emitOpen: () => openCb?.(),
      emitMessage: (msg) => {
        msgCb?.(
          JSON.stringify({
            protocolVersion: PROTOCOL_VERSION,
            type: 'ERROR',
            requestId: '',
            playerId: 'p1',
            roomId: '1234',
            stateVersion: 2,
            timestamp: Date.now(),
            payload: null,
            error: null,
            ...msg
          } satisfies ProtocolMessage)
        );
      },
      emitClose: (reason) => closeCb?.(reason),
      emitError: (msg) => errCb?.(msg),
      sentMessages: () => sent,
      disconnectCount: () => disconnects
    };

    handles.push(handle);
    return handle.transport;
  };

  return { createTransport, handles };
}

function createMockCordovaBridges() {
  let serverRunning = false;
  const boogieWebserver: Partial<Window['boogieWebserver']> = {
    onRequest: () => {},
    onWebSocket: () => {},
    isRunning: async () => serverRunning,
    start: async (opts) => {
      serverRunning = true;
      const port = opts?.port ?? 8080;
      const wsPort = opts?.wsPort ?? port + 1;
      return {
        ip: '192.168.1.20',
        port,
        url: `http://192.168.1.20:${port}`,
        wsPort,
        wsUrl: `ws://192.168.1.20:${wsPort}`,
        foreground: true
      };
    },
    stop: async () => {
      serverRunning = false;
    },
    wsSend: async () => {},
    wsBroadcast: async () => 1,
    wsClose: async () => {},
    wsClients: async () => []
  };

  const suijuNative: Partial<Window['suijuNative']> = {
    getNetworkInfo: async () => ({
      activeIp: '192.168.1.20',
      hotspotIp: '',
      wifiIp: '192.168.1.20',
      isAirplaneMode: false,
      interfaces: [{ name: 'wlan0', ip: '192.168.1.20', kind: 'wifi' }]
    }),
    getApkInfo: async () => ({
      versionName: '1.0.0',
      versionCode: 1,
      apkPath: '',
      sizeBytes: 0,
      isSplitApk: false,
      canDistribute: false,
      reason: 'test'
    }),
    stopApkServer: async () => {},
    setKeepScreenOn: async () => {},
    setOrientation: async () => {},
    setStatusBarStyle: async () => {},
    getDeviceInfo: async () => ({
      sdkInt: 34,
      release: '14',
      model: 'Pixel',
      manufacturer: 'Google',
      versionName: '1.0.0',
      versionCode: 1
    }),
    getSafeAreaInsets: async () => ({ top: 0, bottom: 0, left: 0, right: 0 })
  };

  return {
    boogieWebserver: boogieWebserver as Window['boogieWebserver'],
    suijuNative: suijuNative as Window['suijuNative']
  };
}

describe('GameClient & RoomStore Session Lifecycle', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;
  const originalWebSocket = (globalThis as { WebSocket?: unknown }).WebSocket;

  afterEach(async () => {
    vi.useRealTimers();
    await deleteSessionRecord('active_room').catch(() => {});
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
    if (originalWebSocket === undefined) {
      delete (globalThis as { WebSocket?: unknown }).WebSocket;
    } else {
      (globalThis as { WebSocket?: unknown }).WebSocket = originalWebSocket;
    }
  });

  it('does not schedule reconnect when initial connect("reconnect") fails', async () => {
    vi.useFakeTimers();
    const { createTransport, handles } = createControllableTransport({
      failConnectWith: new Error('无法连接 ws://192.168.1.20:8081')
    });
    const errors: ProtocolError[] = [];
    const client = new GameClient({
      playerId: 'p1',
      nickname: '测试',
      avatar: 'av1',
      roomId: '1234',
      inviteToken: '',
      sessionToken: 'tok_saved',
      createTransport
    });
    client.onError = (err) => errors.push(err);

    await expect(client.connect('reconnect')).rejects.toThrow(/无法连接/);
    expect(client.getState()).toBe('disconnected');
    expect(handles).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(handles).toHaveLength(1);
    expect(errors).toHaveLength(0);
  });

  it('does not double-schedule reconnect timers when an active connection drops', async () => {
    vi.useFakeTimers();
    let attempt = 0;
    const handles: FakeTransportHandle[] = [];
    const client = new GameClient({
      playerId: 'p1',
      nickname: '测试',
      avatar: 'av1',
      roomId: '1234',
      inviteToken: 'inv1',
      createTransport: () => {
        attempt++;
        const ctrl = createControllableTransport({
          autoAuth: attempt === 1,
          failConnectWith: attempt > 1 ? new Error('ws down') : undefined
        });
        const t = ctrl.createTransport();
        handles.push(...ctrl.handles);
        return t;
      }
    });

    await client.connect('join');
    expect(client.getState()).toBe('connected');

    // Simulate active socket drop
    handles[0].emitClose('network_drop');
    expect(client.getState()).toBe('reconnecting');

    // 1s -> attempt 2 fails -> schedules 2s -> attempt 3 fails -> schedules 4s
    await vi.advanceTimersByTimeAsync(1000);
    expect(handles).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(2000);
    expect(handles).toHaveLength(3);
    // Calling advance by 3999ms should NOT fire attempt 4 yet (no duplicate 1s/2s timers)
    await vi.advanceTimersByTimeAsync(3999);
    expect(handles).toHaveLength(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(handles).toHaveLength(4);

    client.disconnect(false);
  });

  it('never resurrects after disconnect() even if an in-flight connect resolves later', async () => {
    vi.useFakeTimers();
    let resolvePendingConnect!: () => void;
    let disconnectCalled = 0;

    const client = new GameClient({
      playerId: 'p1',
      nickname: '测试',
      avatar: 'av1',
      roomId: '1234',
      inviteToken: '',
      sessionToken: 'tok_saved',
      createTransport: () => ({
        connect: () =>
          new Promise<void>((resolve) => {
            resolvePendingConnect = resolve;
          }),
        disconnect: () => {
          disconnectCalled++;
        },
        send: () => {},
        onOpen: () => {},
        onMessage: () => {},
        onClose: () => {},
        onError: () => {}
      })
    });

    const pending = client.connect('reconnect');
    client.disconnect(false);
    resolvePendingConnect();

    await expect(pending).rejects.toThrow(/取消/);
    expect(client.getState()).toBe('disconnected');
    expect(disconnectCalled).toBeGreaterThanOrEqual(1);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(client.getState()).toBe('disconnected');
  });

  it('stops immediately on terminal errors (RECONNECT_DENIED / KICKED) and avoids duplicate onError on rejected sendRequest', async () => {
    vi.useFakeTimers();
    const { createTransport, handles } = createControllableTransport({ autoAuth: true });
    const errors: ProtocolError[] = [];
    const closedReasons: string[] = [];

    const client = new GameClient({
      playerId: 'p1',
      nickname: '测试',
      avatar: 'av1',
      roomId: '1234',
      inviteToken: 'inv1',
      createTransport
    });
    client.onError = (err) => errors.push(err);
    client.onRoomClosed = (reason) => closedReasons.push(reason);

    await client.connect('join');

    // 1. Non-terminal request error (NOT_ENOUGH_PLAYERS): rejects Promise, does NOT also fire onError
    const startReq = client.sendRequest('START_GAME', {});
    const sentStart = handles[0].sentMessages().at(-1)!;
    handles[0].emitMessage({
      type: 'ERROR',
      requestId: sentStart.requestId,
      error: { code: 'NOT_ENOUGH_PLAYERS', message: '需要至少 4 名玩家' }
    });
    await expect(startReq).rejects.toThrow(/需要至少 4 名玩家/);
    expect(errors).toHaveLength(0);
    expect(client.getState()).toBe('connected');

    // 2. Unsolicited terminal error (KICKED): disconnects immediately and notifies onRoomClosed
    handles[0].emitMessage({
      type: 'ERROR',
      requestId: '',
      error: { code: 'KICKED', message: '您已被房主移出房间' }
    });
    expect(client.getState()).toBe('disconnected');
    expect(closedReasons).toEqual(['您已被房主移出房间']);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(handles).toHaveLength(1);

    // 3. RECONNECT_DENIED on reconnect stops without scheduling further retries
    const { createTransport: createReconnectTransport, handles: reconnectHandles } =
      createControllableTransport({ autoAuth: false });
    const rc = new GameClient({
      playerId: 'p1',
      nickname: '测试',
      avatar: 'av1',
      roomId: '1234',
      inviteToken: '',
      sessionToken: 'tok_expired',
      createTransport: createReconnectTransport
    });
    const rcClosed: string[] = [];
    rc.onRoomClosed = (r) => rcClosed.push(r);

    const rcPromise = rc.connect('reconnect');
    await vi.advanceTimersByTimeAsync(0);
    const req = reconnectHandles[0].sentMessages().find((m) => m.type === 'RECONNECT')!;
    reconnectHandles[0].emitMessage({
      type: 'ERROR',
      requestId: req.requestId,
      error: { code: 'RECONNECT_DENIED', message: '会话已失效' }
    });

    await expect(rcPromise).rejects.toThrow(/会话已失效/);
    expect(rc.getState()).toBe('disconnected');
    expect(rcClosed).toEqual([]);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(reconnectHandles).toHaveLength(1);
  });

  it('does not persist ws:// URL into active_room when host creates a LAN room', async () => {
    const { boogieWebserver, suijuNative } = createMockCordovaBridges();
    (globalThis as { window: Partial<Window> }).window = { boogieWebserver, suijuNative };
    setActivePinia(createPinia());

    const roomStore = useRoomStore();
    await roomStore.createRoom({ gameId: 'guandan', mode: 'lan' });

    const saved = await loadSessionRecord('active_room');
    expect(saved).toBeNull();

    await roomStore.leaveRoomCleanup(true);
  });

  it('cleans up failed tryRestoreSavedSession() with zero error toasts and zero background ws retries', async () => {
    vi.useFakeTimers();
    let wsAttempts = 0;

    class FailingMockWebSocket {
      static readonly OPEN = 1;
      onopen: (() => void) | null = null;
      onmessage: ((ev: { data: string }) => void) | null = null;
      onclose: ((ev: { code: number; reason: string }) => void) | null = null;
      onerror: (() => void) | null = null;

      constructor(_url: string) {
        wsAttempts++;
        setTimeout(() => {
          this.onerror?.();
          this.onclose?.({ code: 1006, reason: '' });
        }, 10);
      }

      close() {}
      send() {}
    }

    (globalThis as { WebSocket: unknown }).WebSocket = FailingMockWebSocket;
    delete (globalThis as { window?: unknown }).window;
    setActivePinia(createPinia());

    await saveSessionRecord({
      key: 'active_room',
      roomId: '9999',
      playerId: 'p_guest',
      sessionToken: 'tok_stale',
      wsUrl: 'ws://192.168.1.99:8081',
      hostAddress: '192.168.1.99',
      seatIndex: 1,
      updatedAt: Date.now()
    });

    const roomStore = useRoomStore();
    const restorePromise = roomStore.tryRestoreSavedSession();
    await vi.advanceTimersByTimeAsync(20);
    const restored = await restorePromise;

    expect(restored).toBe(false);
    expect(roomStore.errorMessage).toBeNull();
    expect(roomStore.client).toBeNull();
    expect(roomStore.connectionState).toBe('disconnected');
    expect(await loadSessionRecord('active_room')).toBeNull();
    expect(wsAttempts).toBe(1);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(wsAttempts).toBe(1);
    expect(roomStore.errorMessage).toBeNull();
  });

  it('prevents stale tryRestoreSavedSession() from clobbering a newly created room', async () => {
    vi.useFakeTimers();

    class HangingMockWebSocket {
      static readonly OPEN = 1;
      onopen: (() => void) | null = null;
      onmessage: ((ev: { data: string }) => void) | null = null;
      onclose: ((ev: { code: number; reason: string }) => void) | null = null;
      onerror: (() => void) | null = null;
      closed = false;

      constructor(_url: string) {}
      close() {
        this.closed = true;
      }
      send() {}
    }

    const { boogieWebserver, suijuNative } = createMockCordovaBridges();
    (globalThis as { window: Partial<Window> }).window = { boogieWebserver, suijuNative };
    (globalThis as { WebSocket: unknown }).WebSocket = HangingMockWebSocket;
    setActivePinia(createPinia());

    await saveSessionRecord({
      key: 'active_room',
      roomId: '8888',
      playerId: 'p_old',
      sessionToken: 'tok_old',
      wsUrl: 'ws://192.168.1.88:8081',
      hostAddress: '192.168.1.88',
      seatIndex: 1,
      updatedAt: Date.now()
    });

    const roomStore = useRoomStore();
    const restorePromise = roomStore.tryRestoreSavedSession();
    // User immediately creates a new room while restore is still connecting
    const newRoomId = await roomStore.createRoom({ gameId: 'guandan', mode: 'solo' });

    await vi.advanceTimersByTimeAsync(10_000);
    const restored = await restorePromise;

    expect(restored).toBe(false);
    expect(roomStore.room?.roomId).toBe(newRoomId);
    expect(roomStore.client).not.toBeNull();
    expect(roomStore.errorMessage).toBeNull();

    await roomStore.leaveRoomCleanup(false);
  });

  it('ignores out-of-order stale snapshots and caps reconnects when transport opens but RECONNECT times out', async () => {
    vi.useFakeTimers();
    const handles: FakeTransportHandle[] = [];
    const errors: ProtocolError[] = [];
    const snapVersions: number[] = [];

    const client = new GameClient({
      playerId: 'p1',
      nickname: '测试',
      avatar: 'av1',
      roomId: '1234',
      inviteToken: 'inv1',
      sessionToken: 'tok_saved',
      createTransport: () => {
        const ctrl = createControllableTransport({ autoAuth: handles.length === 0 });
        const t = ctrl.createTransport();
        handles.push(...ctrl.handles);
        return t;
      }
    });
    client.onError = (e) => errors.push(e);
    client.onSnapshot = (_snap, ver) => snapVersions.push(ver);

    await client.connect('join');
    // Receive version 5, then a stale version 3 snapshot -> version 3 must be dropped
    handles[0].emitMessage({
      type: 'STATE_SNAPSHOT',
      stateVersion: 5,
      payload: { room: {} as never, gameView: null, mySeat: 0, isGameOver: false, settlement: null }
    });
    handles[0].emitMessage({
      type: 'STATE_SNAPSHOT',
      stateVersion: 3,
      payload: { room: {} as never, gameView: null, mySeat: 0, isGameOver: false, settlement: null }
    });
    expect(snapVersions).toEqual([5]);

    // Drop active connection; subsequent transports connect at socket level, but RECONNECT never replies (6s timeout)
    handles[0].emitClose('drop');
    for (let i = 0; i < 8; i++) {
      await vi.advanceTimersByTimeAsync(6000); // wait reconnect backoff
      await vi.advanceTimersByTimeAsync(6000); // wait RECONNECT sendRequest timeout
    }
    await vi.advanceTimersByTimeAsync(12_000);

    expect(client.getState()).toBe('disconnected');
    expect(errors.some((e) => e.code === 'RECONNECT_EXHAUSTED')).toBe(true);
    const totalAttempts = handles.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(handles).toHaveLength(totalAttempts);
  });
});
