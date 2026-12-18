import type {
  DiscoveredHostService,
  HostServerEndpoints,
  HotspotState,
  PlatformAdapter,
  PlatformCapabilities,
  RuntimeKind
} from '../types';

function detectWebRuntime(): RuntimeKind {
  if (typeof navigator === 'undefined') return 'desktop-web';
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1);
  if (isIos) return 'ios-web';
  if (/Android/i.test(ua)) return 'android-web';
  return 'desktop-web';
}

export class WebPlatform implements PlatformAdapter {
  readonly capabilities: PlatformCapabilities;

  constructor() {
    const runtime = detectWebRuntime();
    this.capabilities = {
      runtime,
      isNativeApp: false,
      isIosBrowser: runtime === 'ios-web',
      isAndroidBrowser: runtime === 'android-web',
      canCreateHotspot: false,
      canHostServer: false,
      canDistributeApk: false,
      canScanNsd: false,
      canLockOrientation: false,
      canAutoConnectWifi: false
    };
  }

  async startHotspot(): Promise<HotspotState> {
    throw new Error('浏览器模式不支持创建临时热点，请使用安卓 APP 作为房主');
  }

  async stopHotspot(): Promise<void> {}

  async getHotspotStatus(): Promise<HotspotState> {
    return { active: false, ssid: '', password: '', ip: '', status: 'idle' };
  }

  onHotspotStatusChange(): void {}

  async getLanNetworkInfo() {
    const host = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1';
    return {
      activeIp: host,
      hotspotIp: '',
      wifiIp: host,
      isAirplaneMode: false
    };
  }

  async startLocalServers(): Promise<HostServerEndpoints> {
    throw new Error('浏览器模式不支持启动本地局域网服务器，请使用安卓 APP 作为房主');
  }

  async stopLocalServers(): Promise<void> {}
  async wsSend(): Promise<void> {}
  async wsBroadcast(): Promise<void> {}
  async wsClose(): Promise<void> {}

  async startDiscovery(cb: (services: DiscoveredHostService[]) => void): Promise<void> {
    // In Web mode, we can probe the current origin host if served from a host device
    if (typeof window !== 'undefined' && window.location.hostname) {
      const defaultPort = window.location.protocol === 'https:' ? 443 : 80;
      cb([
        {
          name: '当前访问的房主大厅',
          host: window.location.hostname,
          port: Number(window.location.port) || defaultPort
        }
      ]);
    } else {
      cb([]);
    }
  }

  async stopDiscovery(): Promise<void> {}

  async connectToWifi(): Promise<void> {
    throw new Error('浏览器无法自动修改系统 Wi-Fi 连接，请通过系统相机扫码或系统设置连接热点');
  }

  async setOrientation(orientation: 'portrait' | 'landscape' | 'unspecified'): Promise<void> {
    if (typeof screen === 'undefined' || !screen.orientation || !('lock' in screen.orientation)) {
      return;
    }
    try {
      const orientApi = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
        unlock?: () => void;
      };
      if (orientation === 'unspecified') {
        orientApi.unlock?.();
      } else if (orientApi.lock) {
        await orientApi.lock(orientation === 'landscape' ? 'landscape' : 'portrait');
      }
    } catch {
      // iOS Safari & desktop browsers restrict orientation.lock without fullscreen
    }
  }

  async setKeepScreenOn(): Promise<void> {}

  async getAppVersion() {
    return { versionName: '1.0.0', versionCode: 1 };
  }

  async getSafeAreaInsets() {
    return { top: 0, bottom: 0, left: 0, right: 0 };
  }

  async setStatusBarStyle(): Promise<void> {}
}
