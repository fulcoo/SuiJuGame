var exec = require('cordova/exec');

var SERVICE = 'SuiJuNativePlugin';

function callNative(action, args) {
  return new Promise(function (resolve, reject) {
    exec(resolve, function (err) {
      reject(new Error(typeof err === 'string' ? err : JSON.stringify(err)));
    }, SERVICE, action, args || []);
  });
}

var hotspotListener = null;
var nsdListener = null;

var suijuNative = {
  startHotspot: function () {
    return callNative('startHotspot', []);
  },
  stopHotspot: function () {
    return callNative('stopHotspot', []);
  },
  getHotspotStatus: function () {
    return callNative('getHotspotStatus', []);
  },
  onHotspotEvent: function (cb) {
    hotspotListener = cb;
    exec(function (ev) {
      if (hotspotListener) hotspotListener(ev);
    }, function () {}, SERVICE, 'registerHotspotListener', []);
  },
  getNetworkInfo: function () {
    return callNative('getNetworkInfo', []);
  },
  getApkInfo: function () {
    return callNative('getApkInfo', []);
  },
  startApkServer: function (port, token) {
    return callNative('startApkServer', [port || 8082, token || '']);
  },
  stopApkServer: function () {
    return callNative('stopApkServer', []);
  },
  startNsdDiscovery: function (serviceType) {
    return callNative('startNsdDiscovery', [serviceType || '_http._tcp.']);
  },
  stopNsdDiscovery: function () {
    return callNative('stopNsdDiscovery', []);
  },
  onNsdEvent: function (cb) {
    nsdListener = cb;
    exec(function (ev) {
      if (nsdListener) nsdListener(ev);
    }, function () {}, SERVICE, 'registerNsdListener', []);
  },
  connectToWifi: function (ssid, password) {
    return callNative('connectToWifi', [ssid || '', password || '']);
  },
  disconnectWifi: function () {
    return callNative('disconnectWifi', []);
  },
  setOrientation: function (orientation) {
    return callNative('setOrientation', [orientation || 'unspecified']);
  },
  setKeepScreenOn: function (enabled) {
    return callNative('setKeepScreenOn', [!!enabled]);
  },
  enterHostWindow: function () {
    return callNative('enterHostWindow', []);
  },
  getDeviceInfo: function () {
    return callNative('getDeviceInfo', []);
  },
  getSafeAreaInsets: function () {
    return callNative('getSafeAreaInsets', []);
  },
  setStatusBarStyle: function (isDarkBackground) {
    return callNative('setStatusBarStyle', [!!isDarkBackground]);
  }
};

module.exports = suijuNative;
