/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>;
  export default component;
}

interface BoogieHttpRequest {
  requestId: string;
  method: string;
  path: string;
  query: string;
  headers: Record<string, string>;
  body: string;
  remoteAddress: string;
  respond: (res: { status?: number; headers?: Record<string, string>; body?: unknown }) => void;
}

interface BoogieWsClient {
  clientId: string;
  path: string;
  query: string;
  remoteAddress: string;
  send(data: unknown): Promise<void>;
  close(code?: number, reason?: string): Promise<void>;
}

interface BoogieWsHandlers {
  open?: (client: BoogieWsClient) => void;
  message?: (client: BoogieWsClient, data: string, meta: { binary: boolean }) => void;
  close?: (client: BoogieWsClient, code?: number, reason?: string) => void;
  error?: (message: string) => void;
}

interface BoogieWebserver {
  start(options: {
    port?: number;
    timeout?: number;
    websocket?: boolean;
    wsPort?: number;
    advertise?: boolean | string;
    ping?: boolean;
    hostname?: string;
    foreground?: boolean | { title?: string; text?: string };
    static?: {
      root: string;
      index?: string;
      fallback?: string;
      exclude?: string[];
    };
  }): Promise<{
    ip: string;
    port: number;
    url: string;
    wsPort?: number;
    wsUrl?: string;
    foreground?: boolean;
    hostname?: string;
    hostUrl?: string;
  }>;
  stop(): Promise<void>;
  isRunning(): Promise<boolean>;
  onRequest(handler: (req: BoogieHttpRequest) => Promise<unknown> | unknown): void;
  onWebSocket(handlers: BoogieWsHandlers): void;
  wsSend(clientId: string, data: string): Promise<void>;
  wsBroadcast(data: string): Promise<number>;
  wsClose(clientId: string, code?: number, reason?: string): Promise<void>;
  wsClients(): Promise<Array<{ clientId: string; path: string; query: string; remoteAddress: string }>>;
}

interface SuiJuHotspotInfo {
  active: boolean;
  ssid: string;
  password: string;
  ip: string;
  status: 'idle' | 'starting' | 'active' | 'stopped' | 'failed';
  errorCode?: number;
  errorMessage?: string;
}

interface SuiJuNetworkInfo {
  activeIp: string;
  hotspotIp: string;
  wifiIp: string;
  isAirplaneMode: boolean;
  interfaces: Array<{
    name: string;
    ip: string;
    kind: 'hotspot' | 'wifi' | 'other';
  }>;
}

interface SuiJuApkInfo {
  versionName: string;
  versionCode: number;
  apkPath: string;
  sizeBytes: number;
  isSplitApk: boolean;
  canDistribute: boolean;
  reason?: string;
}

interface SuiJuNativeBridge {
  startHotspot(): Promise<SuiJuHotspotInfo>;
  stopHotspot(): Promise<void>;
  getHotspotStatus(): Promise<SuiJuHotspotInfo>;
  onHotspotEvent(cb: (event: { event: string; info?: SuiJuHotspotInfo; reason?: number; message?: string }) => void): void;
  getNetworkInfo(): Promise<SuiJuNetworkInfo>;
  getApkInfo(): Promise<SuiJuApkInfo>;
  startApkServer(port: number, token: string): Promise<{ port: number; path: string; sizeBytes: number; versionName: string }>;
  stopApkServer(): Promise<void>;
  startNsdDiscovery(serviceType?: string): Promise<void>;
  stopNsdDiscovery(): Promise<void>;
  onNsdEvent(cb: (event: { event: 'found' | 'lost'; name: string; host?: string; port?: number }) => void): void;
  connectToWifi(ssid: string, password: string): Promise<{ connected: boolean; ip?: string }>;
  disconnectWifi(): Promise<void>;
  setOrientation(orientation: 'portrait' | 'landscape' | 'unspecified'): Promise<void>;
  setKeepScreenOn(enabled: boolean): Promise<void>;
  enterHostWindow(): Promise<void>;
  getDeviceInfo(): Promise<{ sdkInt: number; release: string; model: string; manufacturer: string; versionName: string; versionCode: number }>;
  getSafeAreaInsets(): Promise<{ top: number; bottom: number; left: number; right: number }>;
  setStatusBarStyle(isDarkBackground: boolean): Promise<void>;
}

interface Window {
  _cordovaNative?: unknown;
  cordova?: {
    platformId: string;
    exec: (...args: unknown[]) => void;
  };
  boogieWebserver?: BoogieWebserver;
  suijuNative?: SuiJuNativeBridge;
}
