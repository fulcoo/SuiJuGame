import type {
  DiscoveredHostService,
  HostServerEndpoints,
  HotspotState,
  HttpApiRequest,
  HttpApiResponse,
  NativeWsEvent,
  PlatformAdapter,
  PlatformCapabilities
} from '../types';

function isLanAddress(ip: string | undefined): ip is string {
  return !!ip && /^(?!0\.|127\.|169\.254\.)\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)
    && ip.split('.').every(part => Number(part) <= 255);
}

// LocalOnlyHotspot can signal "started" before the AP receives its IPv4 address.
// Do not publish the station, cellular or VPN address during that interval.
async function resolveHostNetwork(nat: SuiJuNativeBridge, mode: 'hotspot' | 'lan') {
  for (let attempt = 0; attempt < 21; attempt++) {
    const net = await nat.getNetworkInfo();
    const ip = mode === 'hotspot' ? net.hotspotIp : net.wifiIp;
    if (isLanAddress(ip)) {
      const addresses = (net.interfaces ?? []).filter(i => i.kind !== 'other').map(i => i.ip);
      return { ip, availableIps: [...new Set([ip, ...addresses, net.wifiIp, net.hotspotIp].filter(isLanAddress))] };
    }
    if (attempt < 20) await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(mode === 'hotspot'
    ? '未获取到临时热点的 IPv4 地址。请重新开启热点，或使用同 Wi-Fi 模式。'
    : '未获取到 Wi-Fi 的 IPv4 地址。请连接 Wi-Fi 后再建房。');
}

export class AndroidCordovaPlatform implements PlatformAdapter {
  readonly capabilities: PlatformCapabilities = {
    runtime: 'android-cordova',
    isNativeApp: true,
    isIosBrowser: false,
    isAndroidBrowser: false,
    canCreateHotspot: true,
    canHostServer: true,
    canDistributeApk: true,
    canScanNsd: true,
    canLockOrientation: true,
    canAutoConnectWifi: true
  };

  private hotspotCb: ((state: HotspotState) => void) | null = null;
  private discoveredMap = new Map<string, DiscoveredHostService>();
  private discoveryCb: ((services: DiscoveredHostService[]) => void) | null = null;
  private hotspotListenerRegistered = false;
  private nsdListenerRegistered = false;

  private ensureNative() {
    if (!window.suijuNative) {
      throw new Error('原生系统桥接插件未就绪，请等待设备初始化完成');
    }
    return window.suijuNative;
  }

  private ensureWebserver() {
    if (!window.boogieWebserver) {
      throw new Error('本地 WebServer 插件未就绪');
    }
    return window.boogieWebserver;
  }

  private ensureHotspotListener(nat: SuiJuNativeBridge): void {
    if (this.hotspotListenerRegistered) return;
    this.hotspotListenerRegistered = true;
    nat.onHotspotEvent((ev) => {
      if (!this.hotspotCb) return;
      if (ev.event === 'started' && ev.info) {
        this.hotspotCb(ev.info);
      } else if (ev.event === 'stopped') {
        this.hotspotCb({ active: false, ssid: '', password: '', ip: '', status: 'stopped' });
      } else if (ev.event === 'failed') {
        this.hotspotCb({
          active: false,
          ssid: '',
          password: '',
          ip: '',
          status: 'failed',
          errorMessage: ev.message
        });
      }
    });
  }

  async startHotspot(): Promise<HotspotState> {
    const nat = this.ensureNative();
    this.ensureHotspotListener(nat);
    const info = await nat.startHotspot();
    return {
      active: info.active,
      ssid: info.ssid,
      password: info.password,
      ip: info.ip,
      status: info.status,
      errorMessage: info.errorMessage
    };
  }

  async stopHotspot(): Promise<void> {
    await this.ensureNative().stopHotspot();
  }

  async getHotspotStatus(): Promise<HotspotState> {
    const info = await this.ensureNative().getHotspotStatus();
    return {
      active: info.active,
      ssid: info.ssid,
      password: info.password,
      ip: info.ip,
      status: info.status
    };
  }

  onHotspotStatusChange(cb: (state: HotspotState) => void): void {
    this.hotspotCb = cb;
    if (window.suijuNative) {
      this.ensureHotspotListener(window.suijuNative);
    }
  }

  async getLanNetworkInfo() {
    const net = await this.ensureNative().getNetworkInfo();
    return {
      activeIp: net.activeIp,
      hotspotIp: net.hotspotIp,
      wifiIp: net.wifiIp,
      isAirplaneMode: net.isAirplaneMode,
      interfaces: net.interfaces ?? []
    };
  }

  async startLocalServers(options: {
    mode?: 'hotspot' | 'lan';
    httpPort?: number;
    wsPort?: number;
    apkPort?: number;
    apkToken?: string;
    advertiseName?: string;
    onHttpRequest: (req: HttpApiRequest) => Promise<HttpApiResponse> | HttpApiResponse;
    onWsEvent: (ev: NativeWsEvent) => void;
  }): Promise<HostServerEndpoints> {
    const ws = this.ensureWebserver();
    const nat = this.ensureNative();

    const httpPort = options.httpPort ?? 8080;
    const wsPort = options.wsPort ?? httpPort + 1;
    const apkPort = options.apkPort ?? httpPort + 2;
    const { ip: chosenIp, availableIps } = await resolveHostNetwork(nat, options.mode ?? 'hotspot');

    const running = await ws.isRunning();
    if (running) {
      await ws.stop();
    }

    ws.onRequest(async (req) => {
      try {
        return await options.onHttpRequest({
          method: req.method,
          path: req.path,
          query: req.query,
          headers: req.headers,
          body: req.body
        });
      } catch (err) {
        return {
          status: 500,
          body: { error: err instanceof Error ? err.message : 'Internal Server Error' }
        };
      }
    });

    ws.onWebSocket({
      open: (client) => {
        options.onWsEvent({
          type: 'open',
          clientId: client.clientId,
          remoteAddress: client.remoteAddress
        });
      },
      message: (client, data) => {
        options.onWsEvent({
          type: 'message',
          clientId: client.clientId,
          remoteAddress: client.remoteAddress,
          data
        });
      },
      close: (client) => {
        options.onWsEvent({
          type: 'close',
          clientId: client.clientId,
          remoteAddress: client.remoteAddress
        });
      },
      error: (message) => {
        options.onWsEvent({
          type: 'error',
          clientId: '',
          data: message
        });
      }
    });

    await ws.start({
      port: httpPort,
      websocket: true,
      wsPort,
      advertise: options.advertiseName ?? 'SuiJuGame',
      ping: true,
      foreground: {
        title: '随聚游戏局域网大厅运行中',
        text: '房主服务在线，请尽量保持应用在前台运行以维持对局稳定'
      },
      static: {
        root: 'www',
        index: 'index.html',
        fallback: 'index.html',
        exclude: ['/api', '/__boogie']
      }
    });

    let apkDownloadPath: string | undefined;
    let apkDownloadUrl: string | undefined;
    let apkVersionName: string | undefined;
    let apkSizeBytes: number | undefined;
    let canDistributeApk = false;
    let apkUnavailableReason: string | undefined;

    try {
      const apkInfo = await nat.getApkInfo();
      if (apkInfo.canDistribute) {
        const srv = await nat.startApkServer(apkPort, options.apkToken ?? '');
        apkDownloadPath = srv.path;
        apkDownloadUrl = `http://${chosenIp}:${srv.port}${srv.path}`;
        apkVersionName = srv.versionName;
        apkSizeBytes = srv.sizeBytes;
        canDistributeApk = true;
      } else {
        apkUnavailableReason = apkInfo.reason;
      }
    } catch (err) {
      apkUnavailableReason = err instanceof Error ? err.message : 'APK 分发服务启动失败';
    }

    return {
      ip: chosenIp,
      availableIps,
      httpPort,
      wsPort,
      apkPort,
      httpUrl: `http://${chosenIp}:${httpPort}`,
      wsUrl: `ws://${chosenIp}:${wsPort}`,
      apkDownloadPath,
      apkDownloadUrl,
      apkVersionName,
      apkSizeBytes,
      canDistributeApk,
      apkUnavailableReason
    };
  }

  async stopLocalServers(): Promise<void> {
    if (window.suijuNative) {
      await window.suijuNative.stopApkServer().catch(() => {});
    }
    if (window.boogieWebserver) {
      await window.boogieWebserver.stop().catch(() => {});
    }
  }

  async wsSend(clientId: string, payload: string): Promise<void> {
    await this.ensureWebserver().wsSend(clientId, payload);
  }

  async wsBroadcast(payload: string): Promise<void> {
    await this.ensureWebserver().wsBroadcast(payload);
  }

  async wsClose(clientId: string): Promise<void> {
    await this.ensureWebserver().wsClose(clientId, 1000, 'closed');
  }

  async startDiscovery(cb: (services: DiscoveredHostService[]) => void): Promise<void> {
    const nat = this.ensureNative();
    this.discoveryCb = cb;
    this.discoveredMap.clear();
    if (!this.nsdListenerRegistered) {
      this.nsdListenerRegistered = true;
      nat.onNsdEvent((ev) => {
        if (ev.event === 'found' && ev.host && ev.port) {
          this.discoveredMap.set(ev.name, { name: ev.name, host: ev.host, port: ev.port });
        } else if (ev.event === 'lost') {
          this.discoveredMap.delete(ev.name);
        }
        this.discoveryCb?.(Array.from(this.discoveredMap.values()));
      });
    }
    await nat.startNsdDiscovery('_http._tcp.');
  }

  async stopDiscovery(): Promise<void> {
    this.discoveryCb = null;
    this.discoveredMap.clear();
    if (window.suijuNative) {
      await window.suijuNative.stopNsdDiscovery().catch(() => {});
    }
  }

  async connectToWifi(ssid: string, password: string): Promise<void> {
    await this.ensureNative().connectToWifi(ssid, password);
  }

  async setOrientation(orientation: 'portrait' | 'landscape' | 'unspecified'): Promise<void> {
    await this.ensureNative().setOrientation(orientation);
  }

  async setKeepScreenOn(enabled: boolean): Promise<void> {
    await this.ensureNative().setKeepScreenOn(enabled);
  }

  async enterHostWindow(): Promise<void> {
    await this.ensureNative().enterHostWindow();
  }

  async getAppVersion(): Promise<{ versionName: string; versionCode: number }> {
    const info = await this.ensureNative().getDeviceInfo();
    return {
      versionName: info.versionName || '1.0.0',
      versionCode: info.versionCode || 1
    };
  }

  async getSafeAreaInsets(): Promise<{ top: number; bottom: number; left: number; right: number }> {
    return await this.ensureNative().getSafeAreaInsets();
  }

  async setStatusBarStyle(isDarkBackground: boolean): Promise<void> {
    await this.ensureNative().setStatusBarStyle(isDarkBackground);
  }
}
