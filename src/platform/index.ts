import { AndroidCordovaPlatform } from './android/AndroidPlatform';
import { WebPlatform } from './web/WebPlatform';
import type { PlatformAdapter } from './types';

let cachedAdapter: PlatformAdapter | null = null;

export function isCordovaEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window._cordovaNative ||
      window.cordova ||
      window.suijuNative ||
      window.boogieWebserver ||
      (typeof navigator !== 'undefined' && navigator.userAgent.includes('SuiJuCordovaApp'))
  );
}

export function getPlatformAdapter(): PlatformAdapter {
  const shouldBeCordova = isCordovaEnvironment();
  if (!cachedAdapter || cachedAdapter.capabilities.isNativeApp !== shouldBeCordova) {
    cachedAdapter = shouldBeCordova ? new AndroidCordovaPlatform() : new WebPlatform();
  }
  return cachedAdapter;
}

export * from './types';
