import { defineStore } from 'pinia';
import { computed, ref, toRaw } from 'vue';
import type { GameSettlement } from '@/core/game/types';
import type { ChatMessageItem, SendChatPayload, StateSnapshotPayload } from '@/core/protocol/types';
import type { RoomSnapshotPublic } from '@/core/room/types';
import { gameRegistry } from '@/games/registry';
import { GameClient, type ClientConnectionState } from '@/network/client/GameClient';
import { HostServer } from '@/network/host/HostServer';
import { BoogieServerTransport } from '@/network/transport/BoogieServerTransport';
import { CompositeServerTransport, InProcessBridge } from '@/network/transport/InProcessTransport';
import { WebSocketClientTransport } from '@/network/transport/WebSocketClientTransport';
import {
  getPlatformAdapter,
  type DiscoveredHostService,
  type HostServerEndpoints,
  type HotspotState
} from '@/platform';
import {
  deleteHostRoomSnapshot,
  deleteSessionRecord,
  loadSessionRecord,
  saveHostRoomSnapshot,
  saveRecentRoom,
  saveSessionRecord
} from '@/storage/db';
import { randomId, randomRoomCode } from '@/utils/id';
import { soundEngine } from '@/utils/sound';
import { useAppStore } from './app';

export type HostNetworkMode = 'hotspot' | 'lan' | 'solo';

export const useRoomStore = defineStore('room', () => {
  const appStore = useAppStore();

  // Host runtime state
  const hostServer = ref<HostServer | null>(null);
  const inProcessBridge = ref<InProcessBridge | null>(null);
  const boogieTransport = ref<BoogieServerTransport | null>(null);
  const hostNetworkMode = ref<HostNetworkMode>('solo');
  const hotspotState = ref<HotspotState>({
    active: false,
    ssid: '',
    password: '',
    ip: '',
    status: 'idle'
  });
  const serverEndpoints = ref<HostServerEndpoints | null>(null);
  const inviteToken = ref('');
  const localServicesStarted = ref(false);
  const activeServerMode = ref<'hotspot' | 'lan' | null>(null);

  // Client runtime state
  const client = ref<GameClient | null>(null);
  const connectionState = ref<ClientConnectionState>('disconnected');
  const room = ref<RoomSnapshotPublic | null>(null);
  const gameView = ref<unknown>(null);
  const mySeat = ref<number | null>(null);
  const isGameOver = ref(false);
  const settlement = ref<GameSettlement | null>(null);
  const lastEvent = ref<{ type: string; payload?: unknown; ts: number } | null>(null);
  const chatMessages = ref<ChatMessageItem[]>([]);
  const activeSeatBubbles = ref<Record<number, ChatMessageItem>>({});
  const activeFallbackBubbles = ref<ChatMessageItem[]>([]);
  const unreadChatCount = ref(0);
  const chatPanelOpen = ref(false);
  const seatBubbleTimers = new Map<number, ReturnType<typeof setTimeout>>();
  const fallbackBubbleTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const errorMessage = ref<string | null>(null);
  const discoveredHosts = ref<DiscoveredHostService[]>([]);
  const isDiscovering = ref(false);
  let sessionGen = 0;

  const isHost = computed(() => {
    if (!room.value) return false;
    return room.value.hostPlayerId === appStore.profile.playerId;
  });

  const currentHostAddress = computed(() => {
    if (serverEndpoints.value) return serverEndpoints.value.ip;
    if (typeof window !== 'undefined' && !appStore.capabilities.isNativeApp) {
      return window.location.hostname;
    }
    return '';
  });

  function clearError() {
    errorMessage.value = null;
  }

  function clearActiveBubbles() {
    for (const t of seatBubbleTimers.values()) clearTimeout(t);
    seatBubbleTimers.clear();
    for (const t of fallbackBubbleTimers.values()) clearTimeout(t);
    fallbackBubbleTimers.clear();
    activeSeatBubbles.value = {};
    activeFallbackBubbles.value = [];
  }

  function pushActiveBubble(message: ChatMessageItem) {
    const ttl = message.kind === 'emoji' ? 3400 : 4500;
    if (typeof message.seatIndex === 'number') {
      const seatIdx = message.seatIndex;
      const prevTimer = seatBubbleTimers.get(seatIdx);
      if (prevTimer) clearTimeout(prevTimer);
      activeSeatBubbles.value = {
        ...activeSeatBubbles.value,
        [seatIdx]: message
      };
      const timer = setTimeout(() => {
        seatBubbleTimers.delete(seatIdx);
        if (activeSeatBubbles.value[seatIdx]?.id === message.id) {
          const next = { ...activeSeatBubbles.value };
          delete next[seatIdx];
          activeSeatBubbles.value = next;
        }
      }, ttl);
      seatBubbleTimers.set(seatIdx, timer);
      return;
    }

    activeFallbackBubbles.value = [...activeFallbackBubbles.value, message];
    while (activeFallbackBubbles.value.length > 3) {
      const removed = activeFallbackBubbles.value[0];
      activeFallbackBubbles.value = activeFallbackBubbles.value.slice(1);
      if (removed) {
        const t = fallbackBubbleTimers.get(removed.id);
        if (t) clearTimeout(t);
        fallbackBubbleTimers.delete(removed.id);
      }
    }
    const timer = setTimeout(() => {
      fallbackBubbleTimers.delete(message.id);
      activeFallbackBubbles.value = activeFallbackBubbles.value.filter((b) => b.id !== message.id);
    }, ttl);
    fallbackBubbleTimers.set(message.id, timer);
  }

  function bindClientCallbacks(
    c: GameClient,
    meta: { roomId: string; wsUrl: string; hostAddress: string },
    options?: { suppressErrorToast?: boolean }
  ) {
    c.onStateChange = (st) => {
      if (toRaw(client.value) !== c) return;
      connectionState.value = st;
    };
    c.onAuthOk = (auth) => {
      if (toRaw(client.value) !== c) return;
      mySeat.value = auth.seatIndex;
      if (meta.wsUrl !== 'in-process') {
        void saveSessionRecord({
          key: 'active_room',
          roomId: meta.roomId,
          playerId: appStore.profile.playerId,
          sessionToken: auth.sessionToken,
          wsUrl: meta.wsUrl,
          hostAddress: meta.hostAddress,
          seatIndex: auth.seatIndex,
          updatedAt: Date.now()
        });
      }
    };
    c.onSnapshot = (snap: StateSnapshotPayload) => {
      if (toRaw(client.value) !== c) return;
      room.value = snap.room;
      gameView.value = snap.gameView;
      mySeat.value = snap.mySeat;
      isGameOver.value = snap.isGameOver;
      settlement.value = snap.settlement;
    };
    c.onGameEvent = (ev) => {
      if (toRaw(client.value) !== c) return;
      lastEvent.value = { ...ev, ts: Date.now() };
    };
    c.onChatMessage = (message) => {
      if (toRaw(client.value) !== c) return;
      chatMessages.value.push(message);
      if (chatMessages.value.length > 80) {
        chatMessages.value = chatMessages.value.slice(-80);
      }
      pushActiveBubble(message);
      if (message.playerId !== appStore.profile.playerId) {
        soundEngine.playChatPop();
        if (!chatPanelOpen.value) {
          unreadChatCount.value++;
        }
      }
    };
    c.onError = (err) => {
      if (toRaw(client.value) !== c) return;
      if (!options?.suppressErrorToast) {
        errorMessage.value = err.message;
      }
    };
    c.onRoomClosed = (reason) => {
      if (toRaw(client.value) !== c) return;
      errorMessage.value = reason;
      void leaveRoomCleanup(false);
    };
  }

  async function stopHostServices(keepHotspot = false) {
    const platform = getPlatformAdapter();
    await platform.stopLocalServers().catch(() => {});
    if (activeServerMode.value === 'hotspot' && !keepHotspot) {
      await platform.stopHotspot().catch(() => {});
      hotspotState.value = { active: false, ssid: '', password: '', ip: '', status: 'idle' };
    }
    await platform.setKeepScreenOn(false).catch(() => {});
    localServicesStarted.value = false;
    activeServerMode.value = null;
    serverEndpoints.value = null;
    boogieTransport.value = null;
  }

  async function startHostServices(mode: 'hotspot' | 'lan', roomId: string, token: string) {
    const platform = getPlatformAdapter();
    if (!platform.capabilities.canHostServer) {
      throw new Error('当前运行环境（浏览器）不支持作为局域网房主建服，请使用安卓 APP 创建联机房间或选择单人练习');
    }

    activeServerMode.value = mode;
    if (mode === 'hotspot') {
      platform.onHotspotStatusChange((st) => {
        hotspotState.value = st;
        if (activeServerMode.value === 'hotspot' && (st.status === 'stopped' || st.status === 'failed')) {
          errorMessage.value = st.errorMessage || '系统已关闭临时 Wi-Fi 热点，请检查设置或切换局域网模式';
        }
      });
      hotspotState.value = await platform.startHotspot();
    }

    const boogie = new BoogieServerTransport(
      (cid, raw) => platform.wsSend(cid, raw),
      (cid) => platform.wsClose(cid)
    );
    boogieTransport.value = boogie;

    const endpoints = await platform.startLocalServers({
      mode,
      httpPort: 8080,
      wsPort: 8081,
      apkPort: 8082,
      apkToken: token,
      advertiseName: `SuiJu-${roomId}`,
      onWsEvent: (ev) => boogie.handleNativeWsEvent(ev),
      onHttpRequest: async (req) => {
        const corsHeaders = {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type'
        };
        if (req.method === 'OPTIONS') {
          return { status: 204, headers: corsHeaders, body: '' };
        }
        if (req.path === '/api/health') {
          return { status: 200, headers: corsHeaders, body: { ok: true, version: appStore.appVersion } };
        }
        if (req.path === '/api/host-info' || req.path === '/api/rooms') {
          const summary = hostServer.value?.getPublicSummary();
          const ep = serverEndpoints.value;
          return {
            status: 200,
            headers: corsHeaders,
            body: {
              appVersion: appStore.appVersion,
              wsPort: ep?.wsPort ?? 8081,
              wsUrl: ep?.wsUrl ?? '',
              apkDownloadUrl: ep?.apkDownloadUrl ?? null,
              apkDownloadPath: ep?.apkDownloadPath ?? null,
              apkPort: ep?.apkPort ?? 8082,
              apkVersionName: ep?.apkVersionName ?? appStore.appVersion,
              apkSizeBytes: ep?.apkSizeBytes ?? 0,
              canDistributeApk: ep?.canDistributeApk ?? false,
              apkUnavailableReason: ep?.apkUnavailableReason ?? null,
              rooms: summary ? [{ ...summary, inviteToken: inviteToken.value }] : []
            }
          };
        }
        return { status: 404, headers: corsHeaders, body: { error: 'Not found' } };
      }
    });

    serverEndpoints.value = endpoints;
    localServicesStarted.value = true;
    if (mode === 'hotspot') hotspotState.value.ip = endpoints.ip;
    await platform.setKeepScreenOn(true).catch(() => {});
    return endpoints;
  }

  async function createRoom(options: {
    gameId: string;
    mode: HostNetworkMode;
    requireApproval?: boolean;
    config?: Record<string, unknown>;
  }) {
    await appStore.init();
    clearError();
    chatMessages.value = [];
    clearActiveBubbles();
    unreadChatCount.value = 0;
    chatPanelOpen.value = false;
    sessionGen++;
    await deleteSessionRecord('active_room').catch(() => {});

    // Restart listeners with the new address, NSD name and download token.
    // Keep the hotspot reservation so connected guests stay on Wi-Fi.
    if (client.value) {
      client.value.disconnect(false);
      client.value = null;
    }
    if (hostServer.value) {
      await hostServer.value.stop();
      hostServer.value = null;
    }
    if (localServicesStarted.value) await stopHostServices(options.mode === 'hotspot');

    const roomId = randomRoomCode();
    const token = randomId('inv', 10);
    inviteToken.value = token;
    hostNetworkMode.value = options.mode;

    const bridge = new InProcessBridge();
    inProcessBridge.value = bridge;

    let transport = bridge as unknown as CompositeServerTransport;
    if (options.mode !== 'solo') {
      try {
        await startHostServices(options.mode, roomId, token);
      } catch (err) {
        await stopHostServices();
        throw err;
      }
      transport = new CompositeServerTransport([bridge, boogieTransport.value!]);
    } else {
      serverEndpoints.value = null;
    }

    const server = new HostServer(transport, {
      roomId,
      gameId: options.gameId,
      hostPlayerId: appStore.profile.playerId,
      hostNickname: appStore.profile.nickname,
      hostAvatar: appStore.profile.avatar,
      inviteToken: token,
      requireApproval: options.requireApproval ?? false,
      config: options.config,
      onSnapshotPersist: (snap) => {
        void saveHostRoomSnapshot(snap);
      }
    });
    await server.start();
    hostServer.value = server;

    const localClient = new GameClient({
      playerId: appStore.profile.playerId,
      nickname: appStore.profile.nickname,
      avatar: appStore.profile.avatar,
      roomId,
      inviteToken: token,
      createTransport: () => bridge.createClientTransport()
    });
    bindClientCallbacks(localClient, {
      roomId,
      wsUrl: 'in-process',
      hostAddress: serverEndpoints.value?.ip ?? '127.0.0.1'
    });
    client.value = localClient;
    await localClient.connect('join');

    if (options.mode === 'solo') {
      // Auto-fill AI seats in solo practice mode
      const mod = gameRegistry.get(options.gameId);
      const configuredCount = options.config?.playerCount;
      const targetPlayers =
        typeof configuredCount === 'number' && Number.isInteger(configuredCount)
          ? configuredCount
          : (mod?.maxPlayers ?? 4);
      const count = Math.max(0, targetPlayers - 1);
      for (let i = 0; i < count; i++) {
        await localClient.sendRequest('ADD_AI', {});
      }
    }

    return roomId;
  }

  async function joinRemoteRoom(options: {
    hostAddress: string;
    httpPort?: number;
    wsPort?: number;
    roomId: string;
    inviteToken: string;
  }) {
    await appStore.init();
    clearError();
    chatMessages.value = [];
    clearActiveBubbles();
    unreadChatCount.value = 0;
    chatPanelOpen.value = false;
    sessionGen++;
    hostNetworkMode.value = 'lan';

    if (client.value) {
      client.value.disconnect(false);
      client.value = null;
    }

    const httpPort = options.httpPort ?? 8080;
    const wsPort = options.wsPort ?? httpPort + 1;
    const wsUrl = `ws://${options.hostAddress}:${wsPort}`;

    const remoteClient = new GameClient({
      playerId: appStore.profile.playerId,
      nickname: appStore.profile.nickname,
      avatar: appStore.profile.avatar,
      roomId: options.roomId,
      inviteToken: options.inviteToken,
      createTransport: () => new WebSocketClientTransport(wsUrl)
    });

    bindClientCallbacks(remoteClient, {
      roomId: options.roomId,
      wsUrl,
      hostAddress: options.hostAddress
    });
    client.value = remoteClient;
    try {
      await remoteClient.connect('join');
    } catch (err) {
      remoteClient.disconnect(false);
      if (toRaw(client.value) === remoteClient) {
        client.value = null;
        connectionState.value = 'disconnected';
      }
      throw err;
    }

    await saveRecentRoom({
      roomId: options.roomId,
      hostAddress: options.hostAddress,
      wsUrl,
      inviteToken: options.inviteToken,
      gameName: room.value?.gameName ?? '掼蛋',
      hostNickname: room.value?.hostNickname ?? '房主',
      joinedAt: Date.now()
    });
    await appStore.refreshRecentRooms();
  }

  async function tryRestoreSavedSession(): Promise<boolean> {
    await appStore.init();
    if (client.value || hostServer.value || room.value) return false;
    const myGen = ++sessionGen;
    const saved = await loadSessionRecord('active_room');
    if (myGen !== sessionGen) return false;
    if (!saved || !saved.sessionToken || saved.wsUrl === 'in-process') {
      if (saved && saved.wsUrl === 'in-process') {
        await deleteSessionRecord('active_room').catch(() => {});
      }
      return false;
    }
    if (Date.now() - saved.updatedAt > 4 * 60 * 60 * 1000) {
      await deleteSessionRecord('active_room').catch(() => {});
      return false;
    }

    const c = new GameClient({
      playerId: saved.playerId,
      nickname: appStore.profile.nickname,
      avatar: appStore.profile.avatar,
      roomId: saved.roomId,
      inviteToken: '',
      sessionToken: saved.sessionToken,
      createTransport: () => new WebSocketClientTransport(saved.wsUrl)
    });

    try {
      hostNetworkMode.value = 'lan';
      bindClientCallbacks(
        c,
        {
          roomId: saved.roomId,
          wsUrl: saved.wsUrl,
          hostAddress: saved.hostAddress
        },
        { suppressErrorToast: true }
      );
      client.value = c;
      const snapshotArrived = new Promise<boolean>((resolve) => {
        const origOnSnap = c.onSnapshot;
        const timer = setTimeout(() => resolve(Boolean(room.value)), 2000);
        c.onSnapshot = (snap, ver) => {
          origOnSnap?.(snap, ver);
          clearTimeout(timer);
          resolve(true);
        };
      });
      await c.connect('reconnect');
      const gotSnapshot = await snapshotArrived;
      if (myGen !== sessionGen || toRaw(client.value) !== c || !gotSnapshot || !room.value) {
        c.disconnect(false);
        if (toRaw(client.value) === c) {
          client.value = null;
          connectionState.value = 'disconnected';
          await deleteSessionRecord('active_room').catch(() => {});
        }
        return false;
      }
      c.onError = (err) => {
        if (toRaw(client.value) !== c) return;
        errorMessage.value = err.message;
      };
      return true;
    } catch {
      c.disconnect(false);
      if (toRaw(client.value) === c) {
        client.value = null;
        connectionState.value = 'disconnected';
        await deleteSessionRecord('active_room').catch(() => {});
      }
      return false;
    }
  }

  async function leaveRoomCleanup(releaseNetwork = false) {
    sessionGen++;
    if (client.value) {
      client.value.disconnect(true);
      client.value = null;
    }
    if (hostServer.value) {
      const rid = hostServer.value.roomId;
      await hostServer.value.stop();
      hostServer.value = null;
      await deleteHostRoomSnapshot(rid).catch(() => {});
    }
    if (releaseNetwork && localServicesStarted.value) {
      await stopHostServices();
    }

    await deleteSessionRecord('active_room').catch(() => {});
    room.value = null;
    gameView.value = null;
    mySeat.value = null;
    isGameOver.value = false;
    settlement.value = null;
    chatMessages.value = [];
    clearActiveBubbles();
    unreadChatCount.value = 0;
    chatPanelOpen.value = false;
    connectionState.value = 'disconnected';
  }

  async function syncProfileToRoom(patch: { nickname?: string; avatar?: string }) {
    const c = client.value;
    if (!c) return;
    if (connectionState.value !== 'connected' && connectionState.value !== 'pending_approval') return;
    c.updateProfile(patch);
    await c.sendRequest('UPDATE_PROFILE', patch);
  }

  async function sendChatMessage(payload: SendChatPayload) {
    const c = client.value;
    if (!c) {
      throw new Error('未连接到房间服务器');
    }
    await c.sendRequest('CHAT_MESSAGE', payload);
  }

  function setChatPanelOpen(open: boolean) {
    chatPanelOpen.value = open;
    if (open) {
      unreadChatCount.value = 0;
    }
  }

  function markChatRead() {
    unreadChatCount.value = 0;
  }

  async function startDiscovery() {
    isDiscovering.value = true;
    try {
      await getPlatformAdapter().startDiscovery((services) => {
        discoveredHosts.value = services;
      });
    } catch {
      // ignore unsupported
    }
  }

  async function stopDiscovery() {
    isDiscovering.value = false;
    await getPlatformAdapter().stopDiscovery().catch(() => {});
  }

  function selectHostIp(ip: string) {
    if (!serverEndpoints.value || !ip) return;
    const ep = serverEndpoints.value;
    serverEndpoints.value = {
      ...ep,
      ip,
      httpUrl: `http://${ip}:${ep.httpPort}`,
      wsUrl: `ws://${ip}:${ep.wsPort}`,
      apkDownloadUrl:
        ep.apkDownloadPath && ep.apkPort
          ? `http://${ip}:${ep.apkPort}${ep.apkDownloadPath}`
          : ep.apkDownloadUrl
    };
  }

  return {
    hostServer,
    hostNetworkMode,
    hotspotState,
    serverEndpoints,
    inviteToken,
    localServicesStarted,
    client,
    connectionState,
    room,
    gameView,
    mySeat,
    isGameOver,
    settlement,
    lastEvent,
    chatMessages,
    activeSeatBubbles,
    activeFallbackBubbles,
    unreadChatCount,
    chatPanelOpen,
    errorMessage,
    discoveredHosts,
    isDiscovering,
    isHost,
    currentHostAddress,
    clearError,
    selectHostIp,
    createRoom,
    joinRemoteRoom,
    tryRestoreSavedSession,
    leaveRoomCleanup,
    syncProfileToRoom,
    sendChatMessage,
    setChatPanelOpen,
    markChatRead,
    startDiscovery,
    stopDiscovery
  };
});
