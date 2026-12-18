import fs from 'node:fs';
import path from 'node:path';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROTOCOL_VERSION, type ProtocolMessage } from '@/core/protocol/types';
import { HostServer } from '@/network/host/HostServer';
import { BoogieServerTransport } from '@/network/transport/BoogieServerTransport';
import { CompositeServerTransport, InProcessBridge } from '@/network/transport/InProcessTransport';
import { AndroidCordovaPlatform } from '@/platform/android/AndroidPlatform';
import { useRoomStore } from '@/stores/room';

type ExecSuccess = (result?: unknown) => void;
type ExecError = (err?: unknown) => void;

interface ExecCall {
  service: string;
  action: string;
  args: unknown[];
  success: ExecSuccess;
  error: ExecError;
}

function loadCordovaPluginModule<T>(
  filePath: string,
  customRequire: (id: string) => unknown
): T {
  const source = fs.readFileSync(filePath, 'utf8');
  const mod = { exports: {} as T };
  const fn = new Function('require', 'module', 'exports', source);
  fn(customRequire, mod, mod.exports);
  return mod.exports;
}

function setupRealCordovaPlugins() {
  const calls: ExecCall[] = [];
  const listeners = new Map<string, ExecSuccess>();
  let serverRunning = false;

  const mockExec = (
    success: ExecSuccess,
    error: ExecError,
    service: string,
    action: string,
    args: unknown[] = []
  ) => {
    calls.push({ service, action, args, success, error });
    const key = `${service}:${action}`;

    if (service === 'WebserverPlugin') {
      if (action === 'onRequest' || action === 'onWebSocketEvent') {
        listeners.set(key, success);
        return;
      }
      if (action === 'isRunning') {
        success(serverRunning);
        return;
      }
      if (action === 'start') {
        serverRunning = true;
        const opts = (args[0] ?? {}) as { port?: number; wsPort?: number };
        const port = opts.port ?? 8080;
        const wsPort = opts.wsPort ?? port + 1;
        success({
          ip: '192.168.43.1',
          port,
          url: `http://192.168.43.1:${port}`,
          wsPort,
          wsUrl: `ws://192.168.43.1:${wsPort}`,
          foreground: true
        });
        return;
      }
      if (action === 'stop') {
        serverRunning = false;
        success();
        return;
      }
      if (
        action === 'sendResponse' ||
        action === 'wsSend' ||
        action === 'wsClose'
      ) {
        success();
        return;
      }
      if (action === 'wsBroadcast') {
        success(1);
        return;
      }
      if (action === 'wsClients') {
        success([]);
        return;
      }
      throw new Error(`Unexpected WebserverPlugin action: ${action}`);
    }

    if (service === 'SuiJuNativePlugin') {
      if (action === 'registerHotspotListener' || action === 'registerNsdListener') {
        listeners.set(key, success);
        return;
      }
      if (action === 'startHotspot' || action === 'getHotspotStatus') {
        success({
          active: true,
          ssid: 'AndroidShare_1234',
          password: 'pass',
          ip: '192.168.43.1',
          status: 'active'
        });
        return;
      }
      if (action === 'getNetworkInfo') {
        success({
          activeIp: '192.168.1.20',
          hotspotIp: '192.168.43.1',
          wifiIp: '192.168.1.20',
          isAirplaneMode: false,
          interfaces: [
            { name: 'wlan0', ip: '192.168.1.20', kind: 'wifi' },
            { name: 'ap0', ip: '192.168.43.1', kind: 'hotspot' }
          ]
        });
        return;
      }
      if (action === 'getApkInfo') {
        success({
          versionName: '1.0.0',
          versionCode: 1,
          apkPath: '/data/app/base.apk',
          sizeBytes: 3710369,
          isSplitApk: false,
          canDistribute: true
        });
        return;
      }
      if (action === 'startApkServer') {
        const port = Number(args[0] ?? 8082);
        const token = String(args[1] ?? '');
        success({
          port,
          path: `/download/suiju.apk?token=${token}`,
          sizeBytes: 3710369,
          versionName: '1.0.0'
        });
        return;
      }
      if (action === 'connectToWifi') {
        success({ connected: true, ip: '192.168.43.2' });
        return;
      }
      if (action === 'getDeviceInfo') {
        success({
          sdkInt: 34,
          release: '14',
          model: 'Pixel',
          manufacturer: 'Google',
          versionName: '1.0.0',
          versionCode: 1
        });
        return;
      }
      if (action === 'getSafeAreaInsets') {
        success({ top: 24, bottom: 0, left: 0, right: 0 });
        return;
      }
      if (
        action === 'stopHotspot' ||
        action === 'stopApkServer' ||
        action === 'startNsdDiscovery' ||
        action === 'stopNsdDiscovery' ||
        action === 'disconnectWifi' ||
        action === 'setOrientation' ||
        action === 'setKeepScreenOn' ||
        action === 'setStatusBarStyle'
      ) {
        success();
        return;
      }
      throw new Error(`Unexpected SuiJuNativePlugin action: ${action}`);
    }

    throw new Error(`Unexpected service: ${service}`);
  };

  const webserverDir = path.resolve(
    process.cwd(),
    'plugins/cordova-plugin-boogie-webserver/www'
  );
  const routerMod = loadCordovaPluginModule<unknown>(
    path.join(webserverDir, 'router.js'),
    (id) => {
      throw new Error(`Unexpected require in router.js: ${id}`);
    }
  );
  const boogieWebserver = loadCordovaPluginModule<Window['boogieWebserver']>(
    path.join(webserverDir, 'webserver.js'),
    (id) => {
      if (id === 'cordova/exec') return mockExec;
      if (id === './router') return routerMod;
      throw new Error(`Unexpected require in webserver.js: ${id}`);
    }
  );

  const suijuNativePath = path.resolve(
    process.cwd(),
    'native/cordova-plugin-suiju-native/www/suijuNative.js'
  );
  const suijuNative = loadCordovaPluginModule<Window['suijuNative']>(
    suijuNativePath,
    (id) => {
      if (id === 'cordova/exec') return mockExec;
      throw new Error(`Unexpected require in suijuNative.js: ${id}`);
    }
  );

  return { calls, listeners, boogieWebserver, suijuNative };
}

describe('AndroidCordovaPlatform Real Cordova JS Bridge Integration', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  afterEach(() => {
    vi.useRealTimers();
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it('waits for a late hotspot address and excludes VPN, cellular and stale addresses', async () => {
    vi.useFakeTimers();
    const { boogieWebserver, suijuNative } = setupRealCordovaPlugins();
    (globalThis as { window: Partial<Window> }).window = { boogieWebserver, suijuNative };
    const pending = {
      activeIp: '10.61.233.130', wifiIp: '192.16.5.155', hotspotIp: '', isAirplaneMode: false,
      interfaces: [{ name: 'tun0', ip: '10.61.233.130', kind: 'other' as const }]
    };
    suijuNative!.getNetworkInfo = vi.fn().mockResolvedValueOnce(pending)
      .mockResolvedValue({ ...pending, hotspotIp: '192.168.217.23' });
    const platform = new AndroidCordovaPlatform();
    const options = { mode: 'hotspot' as const, onWsEvent() {}, onHttpRequest: () => ({}) };
    const started = platform.startLocalServers(options);
    await vi.advanceTimersByTimeAsync(250);
    await expect(started).resolves.toMatchObject({
      httpUrl: 'http://192.168.217.23:8080', availableIps: ['192.168.217.23', '192.16.5.155']
    });
    await platform.stopLocalServers();
    suijuNative!.getNetworkInfo = async () => pending;
    const failed = expect(platform.startLocalServers(options)).rejects.toThrow('临时热点');
    await vi.advanceTimersByTimeAsync(5000);
    await failed;
    expect(await boogieWebserver!.isRunning()).toBe(false);
  });

  it('starts local servers and handles WebSocket + HTTP round-trips through real webserver.js and suijuNative.js', async () => {
    const { calls, listeners, boogieWebserver, suijuNative } = setupRealCordovaPlugins();
    (globalThis as { window: Partial<Window> }).window = {
      boogieWebserver,
      suijuNative
    };

    const platform = new AndroidCordovaPlatform();
    const boogieTransport = new BoogieServerTransport(
      (cid, raw) => platform.wsSend(cid, raw),
      (cid) => platform.wsClose(cid)
    );
    const inProc = new InProcessBridge();
    const composite = new CompositeServerTransport([inProc, boogieTransport]);

    const host = new HostServer(composite, {
      roomId: '6666',
      gameId: 'guandan',
      hostPlayerId: 'p_host',
      hostNickname: '房主',
      hostAvatar: 'av1',
      inviteToken: 'tok_6666'
    });
    await host.start();

    const endpoints = await platform.startLocalServers({
      httpPort: 8080,
      wsPort: 8081,
      apkPort: 8082,
      apkToken: 'tok_6666',
      advertiseName: 'SuiJu-6666',
      mode: 'hotspot',
      onWsEvent: (ev) => boogieTransport.handleNativeWsEvent(ev),
      onHttpRequest: async (req) => {
        if (req.path === '/api/health') {
          return { status: 200, body: { ok: true, roomId: '6666' } };
        }
        return { status: 404, body: { error: 'Not found' } };
      }
    });

    expect(endpoints.httpUrl).toBe('http://192.168.43.1:8080');
    expect(endpoints.wsUrl).toBe('ws://192.168.43.1:8081');
    expect(endpoints.canDistributeApk).toBe(true);
    expect(endpoints.apkDownloadUrl).toContain('http://192.168.43.1:8082/download/suiju.apk');

    const onRequestNative = listeners.get('WebserverPlugin:onRequest');
    const onWsNative = listeners.get('WebserverPlugin:onWebSocketEvent');
    expect(onRequestNative).toBeTypeOf('function');
    expect(onWsNative).toBeTypeOf('function');

    // 1. Real webserver.js HTTP dispatch -> AndroidPlatform -> sendResponse
    onRequestNative!({
      requestId: 'req_1',
      method: 'GET',
      path: '/api/health',
      query: '',
      headers: {},
      body: '',
      remoteAddress: '192.168.43.2'
    });
    await new Promise((r) => setTimeout(r, 10));

    const sendRespCall = calls.find(
      (c) => c.service === 'WebserverPlugin' && c.action === 'sendResponse'
    );
    expect(sendRespCall).toBeDefined();
    expect(sendRespCall!.args[0]).toBe('req_1');
    expect(sendRespCall!.args[1]).toMatchObject({
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: true, roomId: '6666' })
    });

    // 2. Real webserver.js WebSocket open -> message (JOIN_ROOM) -> HostServer -> wsSend
    const closedConnIds: string[] = [];
    boogieTransport.onClose((connId) => closedConnIds.push(connId));

    onWsNative!({
      type: 'open',
      clientId: 'c1',
      path: '/',
      query: '',
      remoteAddress: '192.168.43.2'
    });

    const joinMsg: ProtocolMessage = {
      protocolVersion: PROTOCOL_VERSION,
      type: 'JOIN_ROOM',
      requestId: 'join_1',
      playerId: 'p_guest',
      roomId: '6666',
      stateVersion: 0,
      timestamp: Date.now(),
      payload: {
        nickname: '牌友乙',
        avatar: 'av2',
        inviteToken: 'tok_6666'
      }
    };
    onWsNative!({
      type: 'message',
      clientId: 'c1',
      data: JSON.stringify(joinMsg),
      binary: false
    });
    await new Promise((r) => setTimeout(r, 20));

    const wsSendCalls = calls.filter(
      (c) => c.service === 'WebserverPlugin' && c.action === 'wsSend'
    );
    expect(wsSendCalls.length).toBeGreaterThanOrEqual(2);
    expect(wsSendCalls.every((c) => c.args[0] === 'c1')).toBe(true);
    const outboundTypes = wsSendCalls.map(
      (c) => (JSON.parse(String(c.args[1])) as ProtocolMessage).type
    );
    expect(outboundTypes).toContain('AUTH_OK');
    expect(outboundTypes).toContain('STATE_SNAPSHOT');

    // 3. Server-level WS error without clientId must NOT trigger a client disconnect
    onWsNative!({ type: 'error', message: 'transient socket hiccup' });
    expect(closedConnIds).toEqual([]);

    // 4. Client close must propagate with prefixed connId
    onWsNative!({ type: 'close', clientId: 'c1', code: 1000, reason: 'bye' });
    expect(closedConnIds).toEqual(['ws_c1']);

    await host.stop();
    await platform.stopLocalServers();
  });

  it('exercises all remaining AndroidCordovaPlatform methods against real Cordova bridges', async () => {
    const { listeners, boogieWebserver, suijuNative } = setupRealCordovaPlugins();
    (globalThis as { window: Partial<Window> }).window = {
      boogieWebserver,
      suijuNative
    };

    const platform = new AndroidCordovaPlatform();

    const hotspotUpdates: string[] = [];
    platform.onHotspotStatusChange((st) => hotspotUpdates.push(st.status));
    const hs = await platform.startHotspot();
    expect(hs.active).toBe(true);
    listeners.get('SuiJuNativePlugin:registerHotspotListener')?.({
      event: 'stopped'
    });
    expect(hotspotUpdates).toContain('stopped');
    await expect(platform.getHotspotStatus()).resolves.toMatchObject({ active: true });
    await expect(platform.stopHotspot()).resolves.toBeUndefined();

    await expect(platform.getLanNetworkInfo()).resolves.toMatchObject({
      activeIp: '192.168.1.20',
      wifiIp: '192.168.1.20'
    });

    const discovered: Array<{ name: string; host: string; port: number }> = [];
    await platform.startDiscovery((list) => {
      discovered.splice(0, discovered.length, ...list);
    });
    listeners.get('SuiJuNativePlugin:registerNsdListener')?.({
      event: 'found',
      name: 'SuiJu-6666',
      host: '192.168.43.1',
      port: 8080
    });
    expect(discovered).toEqual([{ name: 'SuiJu-6666', host: '192.168.43.1', port: 8080 }]);
    await expect(platform.stopDiscovery()).resolves.toBeUndefined();

    await expect(platform.connectToWifi('AndroidShare_1234', 'pass')).resolves.toBeUndefined();
    await expect(platform.setOrientation('landscape')).resolves.toBeUndefined();
    await expect(platform.setKeepScreenOn(true)).resolves.toBeUndefined();
    await expect(platform.getAppVersion()).resolves.toEqual({ versionName: '1.0.0', versionCode: 1 });
    await expect(platform.getSafeAreaInsets()).resolves.toEqual({ top: 24, bottom: 0, left: 0, right: 0 });
    await expect(platform.setStatusBarStyle(true)).resolves.toBeUndefined();
    await expect(platform.wsBroadcast('{"ping":1}')).resolves.toBeUndefined();
    await expect(platform.wsClose('c1')).resolves.toBeUndefined();
  });

  it('selects wifiIp in lan mode, switches modes cleanly, exposes inviteToken on /api/host-info, and cleans stale listeners across room recreation', async () => {
    const { calls, listeners, boogieWebserver, suijuNative } = setupRealCordovaPlugins();
    (globalThis as { window: Partial<Window> }).window = {
      boogieWebserver,
      suijuNative
    };
    setActivePinia(createPinia());

    const platform = new AndroidCordovaPlatform();
    const lanEndpoints = await platform.startLocalServers({
      mode: 'lan',
      onHttpRequest: async () => ({ status: 200, body: {} }),
      onWsEvent: () => {}
    });
    expect(lanEndpoints.ip).toBe('192.168.1.20');
    expect(lanEndpoints.httpUrl).toBe('http://192.168.1.20:8080');
    expect(lanEndpoints.availableIps).toEqual(['192.168.1.20', '192.168.43.1']);
    await platform.stopLocalServers();

    const roomStore = useRoomStore();

    // 1. Create room #1 in LAN mode
    const room1 = await roomStore.createRoom({ gameId: 'guandan', mode: 'lan' });
    expect(roomStore.serverEndpoints?.ip).toBe('192.168.1.20');
    expect(roomStore.serverEndpoints?.httpUrl).toBe('http://192.168.1.20:8080');

    // Verify selectHostIp updates urls cleanly
    roomStore.selectHostIp('192.168.43.1');
    expect(roomStore.serverEndpoints?.httpUrl).toBe('http://192.168.43.1:8080');
    expect(roomStore.serverEndpoints?.wsUrl).toBe('ws://192.168.43.1:8081');
    roomStore.selectHostIp('192.168.1.20');

    // 2. DHCP can change between rooms even though both are in LAN mode.
    const originalNetwork = suijuNative!.getNetworkInfo;
    suijuNative!.getNetworkInfo = async () => ({
      ...await originalNetwork(), wifiIp: '192.16.5.155', activeIp: '192.16.5.155',
      interfaces: [{ name: 'wlan0', ip: '192.16.5.155', kind: 'wifi' }]
    });
    const room2 = await roomStore.createRoom({ gameId: 'guandan', mode: 'lan' });
    expect(roomStore.serverEndpoints?.httpUrl).toBe('http://192.16.5.155:8080');
    expect(roomStore.serverEndpoints?.apkDownloadUrl).toContain(roomStore.inviteToken);
    suijuNative!.getNetworkInfo = originalNetwork;
    expect(room2).not.toBe(room1);

    // Probe /api/host-info to get inviteToken and verify guest can join room #2 without ROOM_CLOSED interference
    const onRequestNative = listeners.get('WebserverPlugin:onRequest')!;
    const sendRespCountBefore = calls.filter(
      (c) => c.service === 'WebserverPlugin' && c.action === 'sendResponse'
    ).length;

    onRequestNative({
      requestId: 'req_host_info',
      method: 'GET',
      path: '/api/host-info',
      query: '',
      headers: {},
      body: '',
      remoteAddress: '192.168.1.33'
    });
    await new Promise((r) => setTimeout(r, 15));

    const hostInfoCall = calls
      .filter((c) => c.service === 'WebserverPlugin' && c.action === 'sendResponse')
      .slice(sendRespCountBefore)
      .find((c) => c.args[0] === 'req_host_info');
    expect(hostInfoCall).toBeDefined();
    const hostInfoBody = JSON.parse(
      String((hostInfoCall!.args[1] as { body: string }).body)
    ) as {
      rooms: Array<{ roomId: string; inviteToken?: string }>;
    };
    expect(hostInfoBody.rooms).toHaveLength(1);
    expect(hostInfoBody.rooms[0].roomId).toBe(room2);
    expect(hostInfoBody.rooms[0].inviteToken).toBe(roomStore.inviteToken);

    const onWsNative = listeners.get('WebserverPlugin:onWebSocketEvent')!;
    const wsSendCountBefore = calls.filter(
      (c) => c.service === 'WebserverPlugin' && c.action === 'wsSend'
    ).length;
    onWsNative({
      type: 'open',
      clientId: 'c_room2',
      path: '/',
      query: '',
      remoteAddress: '192.168.1.33'
    });
    onWsNative({
      type: 'message',
      clientId: 'c_room2',
      data: JSON.stringify({
        protocolVersion: PROTOCOL_VERSION,
        type: 'JOIN_ROOM',
        requestId: 'j2',
        playerId: 'p_lan_guest',
        roomId: room2,
        stateVersion: 0,
        timestamp: Date.now(),
        payload: {
          nickname: '同WiFi牌友',
          avatar: 'av3',
          inviteToken: hostInfoBody.rooms[0].inviteToken
        }
      } satisfies ProtocolMessage),
      binary: false
    });
    await new Promise((r) => setTimeout(r, 25));

    const newWsMsgs = calls
      .filter((c) => c.service === 'WebserverPlugin' && c.action === 'wsSend')
      .slice(wsSendCountBefore)
      .map((c) => (JSON.parse(String(c.args[1])) as ProtocolMessage).type);
    expect(newWsMsgs).toContain('AUTH_OK');
    expect(newWsMsgs).toContain('STATE_SNAPSHOT');
    expect(newWsMsgs).not.toContain('ROOM_CLOSED');

    // 3. Switch from LAN mode -> Hotspot mode must restart services and switch IP to hotspotIp
    await roomStore.createRoom({ gameId: 'guandan', mode: 'hotspot' });
    expect(roomStore.serverEndpoints?.ip).toBe('192.168.43.1');

    // 4. Switch from Hotspot mode -> LAN mode must stop hotspot and switch IP back to wifiIp
    await roomStore.createRoom({ gameId: 'guandan', mode: 'lan' });
    expect(roomStore.serverEndpoints?.ip).toBe('192.168.1.20');
    expect(roomStore.hotspotState.active).toBe(false);

    await roomStore.leaveRoomCleanup(true);
  });

  it('registers hotspot listener without startHotspot, clears discoveryCb on stopDiscovery, and stops old server before binding new callbacks', async () => {
    const { calls, listeners, boogieWebserver, suijuNative } = setupRealCordovaPlugins();
    (globalThis as { window: Partial<Window> }).window = { boogieWebserver, suijuNative };

    const platform = new AndroidCordovaPlatform();

    // 1. onHotspotStatusChange works even if startHotspot() was never called
    const hotspotEvents: string[] = [];
    platform.onHotspotStatusChange((st) => hotspotEvents.push(st.status));
    listeners.get('SuiJuNativePlugin:registerHotspotListener')?.({ event: 'stopped' });
    expect(hotspotEvents).toEqual(['stopped']);

    // 2. stopDiscovery suppresses late NSD found events
    const discovered: string[] = [];
    await platform.startDiscovery((list) => discovered.push(...list.map((s) => s.name)));
    await platform.stopDiscovery();
    listeners.get('SuiJuNativePlugin:registerNsdListener')?.({
      event: 'found',
      name: 'SuiJu-Late',
      host: '192.168.1.99',
      port: 8080
    });
    expect(discovered).toEqual([]);

    // 3. startLocalServers stops running server BEFORE registering new room callbacks
    await platform.startLocalServers({
      mode: 'lan',
      onHttpRequest: async () => ({ status: 200, body: {} }),
      onWsEvent: () => {}
    });
    const callCountBefore = calls.length;
    await platform.startLocalServers({
      mode: 'lan',
      onHttpRequest: async () => ({ status: 200, body: {} }),
      onWsEvent: () => {}
    });
    const seq = calls.slice(callCountBefore).map((c) => `${c.service}:${c.action}`);
    const stopIdx = seq.indexOf('WebserverPlugin:stop');
    const onReqIdx = seq.indexOf('WebserverPlugin:onRequest');
    const onWsIdx = seq.indexOf('WebserverPlugin:onWebSocketEvent');
    expect(stopIdx).toBeGreaterThanOrEqual(0);
    expect(stopIdx).toBeLessThan(onReqIdx);
    expect(stopIdx).toBeLessThan(onWsIdx);

    await platform.stopLocalServers();
  });
});
