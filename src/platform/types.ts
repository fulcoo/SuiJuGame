export type RuntimeKind = 'android-cordova' | 'ios-web' | 'android-web' | 'desktop-web';

export interface PlatformCapabilities {
  runtime: RuntimeKind;
  isNativeApp: boolean;
  isIosBrowser: boolean;
  isAndroidBrowser: boolean;
  canCreateHotspot: boolean;
  canHostServer: boolean;
  canDistributeApk: boolean;
  canScanNsd: boolean;
  canLockOrientation: boolean;
  canAutoConnectWifi: boolean;
}

export interface HotspotState {
  active: boolean;
  ssid: string;
  password: string;
  ip: string;
  status: 'idle' | 'starting' | 'active' | 'stopped' | 'failed';
  errorMessage?: string;
}

export interface HostServerEndpoints {
  ip: string;
  availableIps?: string[];
  httpPort: number;
  wsPort: number;
  apkPort?: number;
  httpUrl: string;
  wsUrl: string;
  apkDownloadPath?: string;
  apkDownloadUrl?: string;
  apkVersionName?: string;
  apkSizeBytes?: number;
  canDistributeApk: boolean;
  apkUnavailableReason?: string;
}

export interface DiscoveredHostService {
  name: string;
  host: string;
  port: number;
}

export interface HttpApiRequest {
  method: string;
  path: string;
  query: string;
  headers: Record<string, string>;
  body: string;
}

export interface HttpApiResponse {
  status?: number;
  headers?: Record<string, string>;
  body?: unknown;
}

export interface NativeWsEvent {
  type: 'open' | 'message' | 'close' | 'error';
  clientId: string;
  remoteAddress?: string;
  data?: string;
}

export interface PlatformAdapter {
  readonly capabilities: PlatformCapabilities;

  startHotspot(): Promise<HotspotState>;
  stopHotspot(): Promise<void>;
  getHotspotStatus(): Promise<HotspotState>;
  onHotspotStatusChange(cb: (state: HotspotState) => void): void;

  getLanNetworkInfo(): Promise<{
    activeIp: string;
    hotspotIp: string;
    wifiIp: string;
    isAirplaneMode: boolean;
    interfaces?: Array<{
      name: string;
      ip: string;
      kind: 'hotspot' | 'wifi' | 'other';
    }>;
  }>;

  startLocalServers(options: {
    mode?: 'hotspot' | 'lan';
    httpPort?: number;
    wsPort?: number;
    apkPort?: number;
    apkToken?: string;
    advertiseName?: string;
    onHttpRequest: (req: HttpApiRequest) => Promise<HttpApiResponse> | HttpApiResponse;
    onWsEvent: (ev: NativeWsEvent) => void;
  }): Promise<HostServerEndpoints>;
  stopLocalServers(): Promise<void>;
  wsSend(clientId: string, payload: string): Promise<void>;
  wsBroadcast(payload: string): Promise<void>;
  wsClose(clientId: string): Promise<void>;

  startDiscovery(cb: (services: DiscoveredHostService[]) => void): Promise<void>;
  stopDiscovery(): Promise<void>;

  connectToWifi(ssid: string, password: string): Promise<void>;
  setOrientation(orientation: 'portrait' | 'landscape' | 'unspecified'): Promise<void>;
  setKeepScreenOn(enabled: boolean): Promise<void>;
  enterHostWindow?(): Promise<void>;
  getAppVersion(): Promise<{ versionName: string; versionCode: number }>;
  getSafeAreaInsets?(): Promise<{ top: number; bottom: number; left: number; right: number }>;
  setStatusBarStyle?(isDarkBackground: boolean): Promise<void>;
}
