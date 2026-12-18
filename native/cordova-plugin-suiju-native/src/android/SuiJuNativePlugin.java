package com.suiju.nativebridge;

import android.Manifest;
import android.app.Activity;
import android.app.PictureInPictureParams;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.SoftApConfiguration;
import android.net.wifi.WifiConfiguration;
import android.net.wifi.WifiManager;
import android.net.wifi.WifiNetworkSpecifier;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.SparseIntArray;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import fi.iki.elonen.NanoHTTPD;
import java.io.File;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.apache.cordova.CallbackContext;
import org.apache.cordova.CordovaPlugin;
import org.apache.cordova.PluginResult;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public class SuiJuNativePlugin extends CordovaPlugin {
    private static final int REQ_HOTSPOT_PERMS = 41001;

    private final Object hotspotLock = new Object();
    private volatile WifiManager.LocalOnlyHotspotReservation hotspotReservation;
    private final Set<String> priorWifiIps = new HashSet<>();
    private String hotspotSsid = "";
    private String hotspotPassword = "";
    private volatile String hotspotStatus = "idle";
    private long hotspotGeneration = 0;
    private CallbackContext pendingHotspotCallback;
    private CallbackContext hotspotListenerCallback;

    private ApkDownloadServer apkServer;
    private PowerManager.WakeLock hostLock;

    private final Object nsdLock = new Object();
    private final Deque<NsdServiceInfo> pendingNsdResolves = new ArrayDeque<>();
    private boolean nsdResolving = false;
    private long nsdGeneration = 0;
    private NsdManager nsdManager;
    private NsdManager.DiscoveryListener discoveryListener;
    private CallbackContext nsdListenerCallback;

    private ConnectivityManager.NetworkCallback wifiNetworkCallback;

    @Override
    public boolean execute(String action, JSONArray args, CallbackContext callbackContext) throws JSONException {
        switch (action) {
            case "startHotspot":
                startHotspot(callbackContext);
                return true;
            case "stopHotspot":
                stopHotspot(callbackContext);
                return true;
            case "getHotspotStatus":
                callbackContext.success(buildHotspotStatusJson());
                return true;
            case "registerHotspotListener":
                hotspotListenerCallback = callbackContext;
                sendNoResultKeepCallback(callbackContext);
                return true;
            case "getNetworkInfo":
                callbackContext.success(collectNetworkInfo());
                return true;
            case "getApkInfo":
                callbackContext.success(collectApkInfo());
                return true;
            case "startApkServer":
                startApkServer(args.optInt(0, 8082), args.optString(1, ""), callbackContext);
                return true;
            case "stopApkServer":
                stopApkServerInternal();
                callbackContext.success();
                return true;
            case "startNsdDiscovery":
                startNsdDiscovery(args.optString(0, "_http._tcp."), callbackContext);
                return true;
            case "stopNsdDiscovery":
                stopNsdDiscoveryInternal();
                callbackContext.success();
                return true;
            case "registerNsdListener":
                nsdListenerCallback = callbackContext;
                sendNoResultKeepCallback(callbackContext);
                return true;
            case "connectToWifi":
                connectToWifi(args.optString(0, ""), args.optString(1, ""), callbackContext);
                return true;
            case "disconnectWifi":
                disconnectWifiInternal();
                callbackContext.success();
                return true;
            case "setOrientation":
                setOrientation(args.optString(0, "unspecified"), callbackContext);
                return true;
            case "setKeepScreenOn":
                setKeepScreenOn(args.optBoolean(0, false), callbackContext);
                return true;
            case "enterHostWindow":
                enterHostWindow(callbackContext);
                return true;
            case "getDeviceInfo":
                callbackContext.success(collectDeviceInfo());
                return true;
            case "getSafeAreaInsets":
                getSafeAreaInsets(callbackContext);
                return true;
            case "setStatusBarStyle":
                setStatusBarStyle(args.optBoolean(0, false), callbackContext);
                return true;
            default:
                return false;
        }
    }

    @Override
    public void onDestroy() {
        releaseHostLock();
        stopHotspotInternal();
        stopApkServerInternal();
        stopNsdDiscoveryInternal();
        disconnectWifiInternal();
        super.onDestroy();
    }

    private void sendNoResultKeepCallback(CallbackContext cb) {
        PluginResult r = new PluginResult(PluginResult.Status.NO_RESULT);
        r.setKeepCallback(true);
        cb.sendPluginResult(r);
    }

    private void emitHotspotEvent(String eventName, JSONObject extra) {
        if (hotspotListenerCallback == null) return;
        try {
            JSONObject ev = extra != null ? extra : new JSONObject();
            ev.put("event", eventName);
            PluginResult r = new PluginResult(PluginResult.Status.OK, ev);
            r.setKeepCallback(true);
            hotspotListenerCallback.sendPluginResult(r);
        } catch (JSONException ignored) {}
    }

    private void startHotspot(CallbackContext callbackContext) {
        synchronized (hotspotLock) {
            if (hotspotReservation != null && "active".equals(hotspotStatus)) {
                callbackContext.success(buildHotspotStatusJson());
                return;
            }
            if ("starting".equals(hotspotStatus) || pendingHotspotCallback != null) {
                callbackContext.error("HOTSPOT_STARTING: 热点正在启动中，请稍候");
                return;
            }
        }

        List<String> needed = getMissingHotspotPermissions();
        if (!needed.isEmpty()) {
            synchronized (hotspotLock) {
                pendingHotspotCallback = callbackContext;
            }
            cordova.requestPermissions(this, REQ_HOTSPOT_PERMS, needed.toArray(new String[0]));
            return;
        }

        launchLocalOnlyHotspot(callbackContext);
    }

    private List<String> getMissingHotspotPermissions() {
        Context ctx = cordova.getContext();
        List<String> missing = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= 33) {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.NEARBY_WIFI_DEVICES) != PackageManager.PERMISSION_GRANTED) {
                missing.add(Manifest.permission.NEARBY_WIFI_DEVICES);
            }
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                missing.add(Manifest.permission.POST_NOTIFICATIONS);
            }
        } else {
            if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
                missing.add(Manifest.permission.ACCESS_FINE_LOCATION);
            }
        }
        return missing;
    }

    @Override
    public void onRequestPermissionResult(int requestCode, String[] permissions, int[] grantResults) throws JSONException {
        if (requestCode == REQ_HOTSPOT_PERMS) {
            CallbackContext cb;
            synchronized (hotspotLock) {
                cb = pendingHotspotCallback;
                pendingHotspotCallback = null;
            }
            if (cb == null) return;

            boolean granted = true;
            for (int i = 0; i < permissions.length; i++) {
                String p = permissions[i];
                if (!Manifest.permission.POST_NOTIFICATIONS.equals(p) && grantResults[i] != PackageManager.PERMISSION_GRANTED) {
                    granted = false;
                    break;
                }
            }
            if (!granted) {
                cb.error("PERMISSION_DENIED: 未授予创建临时热点所需的附近设备或定位权限");
                return;
            }
            launchLocalOnlyHotspot(cb);
        }
    }

    private void launchLocalOnlyHotspot(final CallbackContext callbackContext) {
        launchLocalOnlyHotspot(callbackContext, Build.VERSION.SDK_INT >= 36);
    }

    @SuppressWarnings({"MissingPermission", "deprecation"})
    private void launchLocalOnlyHotspot(final CallbackContext callbackContext, boolean prefer5Ghz) {
        final Context ctx = cordova.getContext().getApplicationContext();
        final WifiManager wifiManager = (WifiManager) ctx.getSystemService(Context.WIFI_SERVICE);
        if (wifiManager == null) {
            callbackContext.error("WIFI_UNAVAILABLE: 设备不支持 Wi-Fi 服务");
            return;
        }

        // Some phones create a second wlan interface, others repurpose wlan0.
        // A station address which already existed cannot identify the new AP.
        JSONArray before = collectNetworkInfo().optJSONArray("interfaces");
        final long gen;
        synchronized (hotspotLock) {
            priorWifiIps.clear();
            for (int i = 0; before != null && i < before.length(); i++) {
                JSONObject iface = before.optJSONObject(i);
                if (iface != null && "wifi".equals(iface.optString("kind"))) {
                    priorWifiIps.add(iface.optString("ip"));
                }
            }
            hotspotStatus = "starting";
            gen = ++hotspotGeneration;
        }
        try {
            final boolean use5Ghz = prefer5Ghz && Build.VERSION.SDK_INT >= 36 && wifiManager.is5GHzBandSupported();
            WifiManager.LocalOnlyHotspotCallback listener = new WifiManager.LocalOnlyHotspotCallback() {
                @Override
                public void onStarted(WifiManager.LocalOnlyHotspotReservation reservation) {
                    String ssid = "";
                    String password = "";

                    if (Build.VERSION.SDK_INT >= 30) {
                        SoftApConfiguration softAp = reservation.getSoftApConfiguration();
                        if (softAp != null) {
                            if (Build.VERSION.SDK_INT >= 33 && softAp.getWifiSsid() != null) {
                                ssid = stripQuotes(softAp.getWifiSsid().toString());
                            } else if (softAp.getSsid() != null) {
                                ssid = stripQuotes(softAp.getSsid());
                            }
                            if (softAp.getPassphrase() != null) {
                                password = softAp.getPassphrase();
                            }
                        }
                    }

                    if (ssid.isEmpty()) {
                        WifiConfiguration legacyCfg = reservation.getWifiConfiguration();
                        if (legacyCfg != null) {
                            ssid = stripQuotes(legacyCfg.SSID != null ? legacyCfg.SSID : "");
                            password = legacyCfg.preSharedKey != null ? legacyCfg.preSharedKey : "";
                        }
                    }

                    synchronized (hotspotLock) {
                        if (gen != hotspotGeneration) {
                            try {
                                reservation.close();
                            } catch (Exception ignored) {}
                            return;
                        }
                        hotspotReservation = reservation;
                        hotspotStatus = "active";
                        hotspotSsid = ssid;
                        hotspotPassword = password;
                    }

                    new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            JSONObject info;
                            synchronized (hotspotLock) {
                                if (gen != hotspotGeneration || hotspotReservation == null || !"active".equals(hotspotStatus)) {
                                    return;
                                }
                                info = buildHotspotStatusJson();
                            }
                            callbackContext.success(info);
                            try {
                                JSONObject ev = new JSONObject();
                                ev.put("info", info);
                                emitHotspotEvent("started", ev);
                            } catch (JSONException ignored) {}
                        }
                    }, 350);
                }

                @Override
                public void onStopped() {
                    synchronized (hotspotLock) {
                        if (gen != hotspotGeneration) {
                            return;
                        }
                        hotspotReservation = null;
                        hotspotStatus = "stopped";
                        hotspotSsid = "";
                        hotspotPassword = "";
                    }
                    emitHotspotEvent("stopped", null);
                }

                @Override
                public void onFailed(int reason) {
                    synchronized (hotspotLock) {
                        if (gen != hotspotGeneration) {
                            return;
                        }
                        hotspotReservation = null;
                    }
                    if (use5Ghz && (reason == ERROR_NO_CHANNEL || reason == ERROR_GENERIC
                            || reason == ERROR_INCOMPATIBLE_MODE)) {
                        launchLocalOnlyHotspot(callbackContext, false);
                        return;
                    }
                    synchronized (hotspotLock) {
                        if (gen != hotspotGeneration) {
                            return;
                        }
                        hotspotStatus = "failed";
                    }
                    String msg = mapHotspotFailure(reason);
                    callbackContext.error("HOTSPOT_FAILED_" + reason + ": " + msg);
                    try {
                        JSONObject ev = new JSONObject();
                        ev.put("reason", reason);
                        ev.put("message", msg);
                        emitHotspotEvent("failed", ev);
                    } catch (JSONException ignored) {}
                }
            };
            if (use5Ghz) {
                // Let Android pick a permitted channel and generate the credentials.
                SparseIntArray channels = new SparseIntArray();
                channels.put(SoftApConfiguration.BAND_5GHZ, 0);
                try {
                    SoftApConfiguration config = new SoftApConfiguration.Builder().setChannels(channels).build();
                    wifiManager.startLocalOnlyHotspotWithConfiguration(config, ctx.getMainExecutor(), listener);
                    return;
                } catch (IllegalArgumentException | UnsupportedOperationException unsupported) {
                    launchLocalOnlyHotspot(callbackContext, false);
                    return;
                }
            }
            wifiManager.startLocalOnlyHotspot(listener, new Handler(Looper.getMainLooper()));
        } catch (SecurityException se) {
            synchronized (hotspotLock) {
                if (gen == hotspotGeneration) hotspotStatus = "failed";
            }
            callbackContext.error("PERMISSION_DENIED: " + se.getMessage());
        } catch (IllegalStateException ise) {
            synchronized (hotspotLock) {
                if (gen == hotspotGeneration) hotspotStatus = "failed";
            }
            callbackContext.error("HOTSPOT_CONFLICT: 可能已开启个人热点或存在冲突 (" + ise.getMessage() + ")");
        } catch (Exception e) {
            synchronized (hotspotLock) {
                if (gen == hotspotGeneration) hotspotStatus = "failed";
            }
            callbackContext.error("HOTSPOT_ERROR: " + e.getMessage());
        }
    }

    private String mapHotspotFailure(int reason) {
        switch (reason) {
            case WifiManager.LocalOnlyHotspotCallback.ERROR_NO_CHANNEL:
                return "当前无线信道不可用";
            case WifiManager.LocalOnlyHotspotCallback.ERROR_GENERIC:
                return "系统启动临时热点失败";
            case WifiManager.LocalOnlyHotspotCallback.ERROR_INCOMPATIBLE_MODE:
                return "与现有个人热点或 Wi-Fi Direct 模式冲突，请先关闭手机个人热点后重试";
            case WifiManager.LocalOnlyHotspotCallback.ERROR_TETHERING_DISALLOWED:
                return "系统限制禁止开启热点";
            default:
                return "未知热点错误 (" + reason + ")";
        }
    }

    private void stopHotspot(CallbackContext callbackContext) {
        stopHotspotInternal();
        callbackContext.success();
    }

    private void stopHotspotInternal() {
        WifiManager.LocalOnlyHotspotReservation res;
        synchronized (hotspotLock) {
            hotspotGeneration++;
            res = hotspotReservation;
            hotspotReservation = null;
            hotspotSsid = "";
            hotspotPassword = "";
            hotspotStatus = "idle";
            pendingHotspotCallback = null;
        }
        if (res != null) {
            try {
                res.close();
            } catch (Exception ignored) {}
        }
    }

    private JSONObject buildHotspotStatusJson() {
        JSONObject obj = new JSONObject();
        try {
            JSONObject net = collectNetworkInfo();
            String hotspotIp = net.optString("hotspotIp", "");
            synchronized (hotspotLock) {
                obj.put("active", "active".equals(hotspotStatus) && hotspotReservation != null);
                obj.put("ssid", hotspotSsid);
                obj.put("password", hotspotPassword);
                obj.put("ip", hotspotIp);
                obj.put("status", hotspotStatus);
            }
        } catch (JSONException ignored) {}
        return obj;
    }

    private JSONObject collectNetworkInfo() {
        JSONObject res = new JSONObject();
        JSONArray list = new JSONArray();
        Set<String> seenIps = new HashSet<>();
        String hotspotIp = "";
        String wifiIp = "";
        String fallbackIp = "";

        try {
            Context ctx = cordova.getContext().getApplicationContext();
            ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null) {
                Network[] networks = cm.getAllNetworks();
                for (Network net : networks) {
                    NetworkCapabilities caps = cm.getNetworkCapabilities(net);
                    if (caps == null || !caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                        || caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) {
                        continue;
                    }
                    // Android 15+ exposes the downstream AP as a WIFI network too.
                    // LOCAL_NETWORK means this device supplies the network addresses.
                    boolean downstream = Build.VERSION.SDK_INT >= 35
                        && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_LOCAL_NETWORK);
                    LinkProperties lp = cm.getLinkProperties(net);
                    if (lp == null) continue;
                    String ifaceName = lp.getInterfaceName() != null ? lp.getInterfaceName() : "wlan";
                    for (LinkAddress la : lp.getLinkAddresses()) {
                        InetAddress addr = la.getAddress();
                        if (addr == null || addr.isLoopbackAddress() || !(addr instanceof Inet4Address)) continue;
                        String ip = addr.getHostAddress();
                        if (ip == null || ip.startsWith("169.254.")) continue;
                        if (downstream) {
                            if (hotspotIp.isEmpty()) hotspotIp = ip;
                        } else if (wifiIp.isEmpty()) {
                            wifiIp = ip;
                        }
                        if (seenIps.add(ip)) {
                            JSONObject item = new JSONObject();
                            item.put("name", ifaceName);
                            item.put("ip", ip);
                            item.put("kind", downstream ? "hotspot" : "wifi");
                            list.put(item);
                        }
                    }
                }
            }

            String wlanApIp = "";
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface intf = ifaces.nextElement();
                if (!intf.isUp() || intf.isLoopback()) continue;
                String name = intf.getName().toLowerCase();
                if (name.startsWith("rmnet") || name.startsWith("r_rmnet") || name.startsWith("ccmni")
                    || name.startsWith("pdp") || name.startsWith("tun") || name.startsWith("utun")
                    || name.startsWith("wg") || name.startsWith("ppp") || name.startsWith("dummy")
                    || name.startsWith("v4-") || name.startsWith("iwlan") || name.startsWith("epdg")
                    || name.startsWith("clat") || name.startsWith("p2p") || name.startsWith("rndis")
                    || name.startsWith("usb") || name.startsWith("sit") || name.startsWith("ip6tnl")
                    || name.startsWith("bt-pan") || name.equals("lo")) {
                    continue;
                }
                Enumeration<InetAddress> addrs = intf.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    if (addr.isLoopbackAddress() || !(addr instanceof Inet4Address)) continue;
                    String ip = addr.getHostAddress();
                    if (ip == null || ip.startsWith("169.254.") || seenIps.contains(ip)) continue;

                    String kind = "other";
                    boolean isHotspotIface = name.startsWith("ap")
                        || name.startsWith("swlan") || name.startsWith("softap")
                        || name.startsWith("wlan_ap") || name.startsWith("br_ap")
                        || name.startsWith("wifi-ap") || name.startsWith("sap");

                    Set<String> priorSnapshot;
                    boolean hasHotspotRes;
                    synchronized (hotspotLock) {
                        priorSnapshot = new HashSet<>(priorWifiIps);
                        hasHotspotRes = hotspotReservation != null;
                    }
                    if (isHotspotIface) {
                        kind = "hotspot";
                        if (hotspotIp.isEmpty()) hotspotIp = ip;
                    } else if (hasHotspotRes && name.startsWith("wlan")
                            && !priorSnapshot.contains(ip)) {
                        kind = "hotspot";
                        if (wlanApIp.isEmpty()) wlanApIp = ip;
                    } else if (name.startsWith("wlan") || name.startsWith("eth") || ip.equals(wifiIp)) {
                        kind = "wifi";
                        if (wifiIp.isEmpty()) wifiIp = ip;
                    } else if (fallbackIp.isEmpty()) {
                        fallbackIp = ip;
                    }

                    if (seenIps.add(ip)) {
                        JSONObject item = new JSONObject();
                        item.put("name", intf.getName());
                        item.put("ip", ip);
                        item.put("kind", kind);
                        list.put(item);
                    }
                }
            }
            if (hotspotIp.isEmpty()) hotspotIp = wlanApIp;
            String activeIp = (!hotspotIp.isEmpty() && "active".equals(hotspotStatus))
                ? hotspotIp
                : (!wifiIp.isEmpty() ? wifiIp : (!hotspotIp.isEmpty() ? hotspotIp : fallbackIp));
            boolean airplane = Settings.Global.getInt(
                cordova.getContext().getContentResolver(),
                Settings.Global.AIRPLANE_MODE_ON, 0) != 0;

            res.put("activeIp", activeIp);
            res.put("hotspotIp", hotspotIp);
            res.put("wifiIp", wifiIp);
            res.put("isAirplaneMode", airplane);
            res.put("interfaces", list);
        } catch (Exception ignored) {}
        return res;
    }

    private JSONObject collectApkInfo() {
        JSONObject obj = new JSONObject();
        try {
            Context ctx = cordova.getContext();
            PackageManager pm = ctx.getPackageManager();
            PackageInfo pkg = pm.getPackageInfo(ctx.getPackageName(), 0);
            ApplicationInfo appInfo = pkg.applicationInfo;
            String sourceDir = appInfo != null ? appInfo.sourceDir : "";
            String[] splits = appInfo != null ? appInfo.splitPublicSourceDirs : null;
            boolean isSplit = splits != null && splits.length > 0;
            File file = sourceDir.isEmpty() ? null : new File(sourceDir);
            boolean exists = file != null && file.exists() && file.isFile();
            long size = exists ? file.length() : 0;
            long vCode = Build.VERSION.SDK_INT >= 28 ? pkg.getLongVersionCode() : pkg.versionCode;

            obj.put("versionName", pkg.versionName != null ? pkg.versionName : "1.0.0");
            obj.put("versionCode", vCode);
            obj.put("apkPath", sourceDir);
            obj.put("sizeBytes", size);
            obj.put("isSplitApk", isSplit);
            obj.put("canDistribute", exists && !isSplit);
            if (isSplit) {
                obj.put("reason", "当前应用为拆分包(Split APK)，无法直接单文件离线分发，请安装完整 Universal APK。");
            } else if (!exists) {
                obj.put("reason", "无法读取本地安装包文件。");
            }
        } catch (Exception e) {
            try {
                obj.put("canDistribute", false);
                obj.put("reason", e.getMessage());
            } catch (JSONException ignored) {}
        }
        return obj;
    }

    private void startApkServer(int port, String token, CallbackContext callbackContext) {
        stopApkServerInternal();
        JSONObject info = collectApkInfo();
        if (!info.optBoolean("canDistribute", false)) {
            callbackContext.error(info.optString("reason", "APK_UNAVAILABLE"));
            return;
        }
        String cleanToken = (token == null || token.isEmpty())
            ? UUID.randomUUID().toString().replace("-", "").substring(0, 12)
            : token.replaceAll("[^a-zA-Z0-9_-]", "");
        File apkFile = new File(info.optString("apkPath"));
        String versionName = info.optString("versionName", "1.0.0");
        long versionCode = info.optLong("versionCode", 1);

        try {
            apkServer = new ApkDownloadServer(port, cleanToken, apkFile, versionName, versionCode);
            apkServer.start(NanoHTTPD.SOCKET_READ_TIMEOUT, false);
            JSONObject res = new JSONObject();
            res.put("port", port);
            res.put("path", apkServer.getExpectedApkPath());
            res.put("sizeBytes", info.optLong("sizeBytes", 0));
            res.put("versionName", versionName);
            callbackContext.success(res);
        } catch (Exception e) {
            apkServer = null;
            callbackContext.error("APK_SERVER_ERROR: " + e.getMessage());
        }
    }

    private void stopApkServerInternal() {
        if (apkServer != null) {
            try {
                apkServer.stop();
            } catch (Exception ignored) {}
            apkServer = null;
        }
    }

    private void startNsdDiscovery(String serviceType, final CallbackContext callbackContext) {
        stopNsdDiscoveryInternal();
        Context ctx = cordova.getContext().getApplicationContext();
        final NsdManager mgr = (NsdManager) ctx.getSystemService(Context.NSD_SERVICE);
        if (mgr == null) {
            callbackContext.error("NSD_UNAVAILABLE");
            return;
        }

        final long gen;
        synchronized (nsdLock) {
            nsdManager = mgr;
            pendingNsdResolves.clear();
            nsdResolving = false;
            gen = ++nsdGeneration;
        }
        final boolean[] replied = { false };

        discoveryListener = new NsdManager.DiscoveryListener() {
            @Override
            public void onDiscoveryStarted(String regType) {
                if (!replied[0]) {
                    replied[0] = true;
                    callbackContext.success();
                }
            }

            @Override
            public void onServiceFound(NsdServiceInfo service) {
                synchronized (nsdLock) {
                    if (gen != nsdGeneration) return;
                    String svcName = service.getServiceName();
                    boolean dup = false;
                    for (NsdServiceInfo item : pendingNsdResolves) {
                        if (svcName != null && svcName.equals(item.getServiceName())) {
                            dup = true;
                            break;
                        }
                    }
                    if (!dup && pendingNsdResolves.size() < 64) {
                        pendingNsdResolves.addLast(service);
                    }
                }
                drainNextNsdResolve(gen);
            }

            @Override
            public void onServiceLost(NsdServiceInfo service) {
                if (nsdListenerCallback == null) return;
                try {
                    JSONObject ev = new JSONObject();
                    ev.put("event", "lost");
                    ev.put("name", service.getServiceName());
                    PluginResult r = new PluginResult(PluginResult.Status.OK, ev);
                    r.setKeepCallback(true);
                    nsdListenerCallback.sendPluginResult(r);
                } catch (JSONException ignored) {}
            }

            @Override
            public void onDiscoveryStopped(String serviceType) {}

            @Override
            public void onStartDiscoveryFailed(String serviceType, int errorCode) {
                synchronized (nsdLock) {
                    if (gen == nsdGeneration) {
                        discoveryListener = null;
                        pendingNsdResolves.clear();
                        nsdResolving = false;
                    }
                }
                if (!replied[0]) {
                    replied[0] = true;
                    callbackContext.error("NSD_START_FAILED_" + errorCode);
                }
            }

            @Override
            public void onStopDiscoveryFailed(String serviceType, int errorCode) {}
        };

        try {
            mgr.discoverServices(serviceType, NsdManager.PROTOCOL_DNS_SD, discoveryListener);
        } catch (Exception e) {
            synchronized (nsdLock) {
                discoveryListener = null;
            }
            if (!replied[0]) {
                replied[0] = true;
                callbackContext.error("NSD_ERROR: " + e.getMessage());
            }
        }
    }

    private void drainNextNsdResolve(final long gen) {
        final NsdServiceInfo next;
        final NsdManager mgr;
        synchronized (nsdLock) {
            if (gen != nsdGeneration || nsdResolving || pendingNsdResolves.isEmpty() || nsdManager == null) {
                return;
            }
            nsdResolving = true;
            next = pendingNsdResolves.pollFirst();
            mgr = nsdManager;
        }
        try {
            mgr.resolveService(next, new NsdManager.ResolveListener() {
                @Override
                public void onResolveFailed(NsdServiceInfo serviceInfo, int errorCode) {
                    synchronized (nsdLock) {
                        if (gen == nsdGeneration) nsdResolving = false;
                    }
                    drainNextNsdResolve(gen);
                }

                @Override
                public void onServiceResolved(NsdServiceInfo serviceInfo) {
                    try {
                        CallbackContext cb = nsdListenerCallback;
                        boolean active;
                        synchronized (nsdLock) {
                            active = (gen == nsdGeneration);
                        }
                        if (active && cb != null) {
                            JSONObject ev = new JSONObject();
                            ev.put("event", "found");
                            ev.put("name", serviceInfo.getServiceName());
                            InetAddress host = serviceInfo.getHost();
                            if (host != null) {
                                ev.put("host", host.getHostAddress());
                            }
                            ev.put("port", serviceInfo.getPort());
                            PluginResult r = new PluginResult(PluginResult.Status.OK, ev);
                            r.setKeepCallback(true);
                            cb.sendPluginResult(r);
                        }
                    } catch (JSONException ignored) {
                    } finally {
                        synchronized (nsdLock) {
                            if (gen == nsdGeneration) nsdResolving = false;
                        }
                        drainNextNsdResolve(gen);
                    }
                }
            });
        } catch (Exception ignored) {
            synchronized (nsdLock) {
                if (gen == nsdGeneration) nsdResolving = false;
            }
            drainNextNsdResolve(gen);
        }
    }

    private void stopNsdDiscoveryInternal() {
        NsdManager mgr;
        NsdManager.DiscoveryListener listener;
        synchronized (nsdLock) {
            nsdGeneration++;
            pendingNsdResolves.clear();
            nsdResolving = false;
            mgr = nsdManager;
            listener = discoveryListener;
            discoveryListener = null;
        }
        if (mgr != null && listener != null) {
            try {
                mgr.stopServiceDiscovery(listener);
            } catch (Exception ignored) {}
        }
    }

    private void connectToWifi(String ssid, String password, final CallbackContext callbackContext) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            callbackContext.error("MANUAL_WIFI_REQUIRED: Android 9 及以下请在系统 Wi-Fi 设置中连接热点 " + ssid);
            return;
        }
        try {
            disconnectWifiInternal();
            final ConnectivityManager cm = (ConnectivityManager) cordova.getContext().getApplicationContext()
                .getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) {
                callbackContext.error("CONNECTIVITY_UNAVAILABLE");
                return;
            }

            WifiNetworkSpecifier.Builder specBuilder = new WifiNetworkSpecifier.Builder()
                .setSsid(ssid);
            if (password != null && !password.isEmpty()) {
                specBuilder.setWpa2Passphrase(password);
            }

            NetworkRequest request = new NetworkRequest.Builder()
                .addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .setNetworkSpecifier(specBuilder.build())
                .build();

            final boolean[] replied = { false };
            wifiNetworkCallback = new ConnectivityManager.NetworkCallback() {
                @Override
                public void onAvailable(Network network) {
                    cm.bindProcessToNetwork(network);
                    if (!replied[0]) {
                        replied[0] = true;
                        try {
                            JSONObject res = new JSONObject();
                            res.put("connected", true);
                            callbackContext.success(res);
                        } catch (JSONException ignored) {}
                    }
                }

                @Override
                public void onLost(Network network) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        try {
                            cm.bindProcessToNetwork(null);
                        } catch (Exception ignored) {}
                    }
                }

                @Override
                public void onUnavailable() {
                    disconnectWifiInternal();
                    if (!replied[0]) {
                        replied[0] = true;
                        callbackContext.error("WIFI_CONNECT_CANCELLED_OR_UNAVAILABLE");
                    }
                }
            };
            cm.requestNetwork(request, wifiNetworkCallback);
        } catch (Exception e) {
            callbackContext.error("WIFI_CONNECT_ERROR: " + e.getMessage());
        }
    }

    private void disconnectWifiInternal() {
        ConnectivityManager cm = (ConnectivityManager) cordova.getContext().getApplicationContext()
            .getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm != null) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    cm.bindProcessToNetwork(null);
                } catch (Exception ignored) {}
            }
            if (wifiNetworkCallback != null) {
                try {
                    cm.unregisterNetworkCallback(wifiNetworkCallback);
                } catch (Exception ignored) {}
                wifiNetworkCallback = null;
            }
        }
    }

    private void setOrientation(final String orientation, final CallbackContext callbackContext) {
        final Activity act = cordova.getActivity();
        if (act == null) {
            callbackContext.success();
            return;
        }
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                switch (orientation) {
                    case "landscape":
                        act.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                        break;
                    case "portrait":
                        act.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
                        break;
                    default:
                        act.setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
                        break;
                }
                callbackContext.success();
            }
        });
    }

    private void releaseHostLock() {
        try {
            if (hostLock != null && hostLock.isHeld()) {
                hostLock.release();
            }
        } catch (RuntimeException ignored) {
        } finally {
            hostLock = null;
        }
    }

    @Override
    public void onReset() {
        releaseHostLock();
        stopHotspotInternal();
        stopApkServerInternal();
        stopNsdDiscoveryInternal();
        disconnectWifiInternal();
        hotspotListenerCallback = null;
        nsdListenerCallback = null;
        Activity act = cordova.getActivity();
        if (act != null) {
            act.runOnUiThread(() -> {
                Window w = act.getWindow();
                if (w != null) {
                    w.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }
        super.onReset();
    }

    private void enterHostWindow(CallbackContext callback) {
        Activity activity = cordova.getActivity();
        if (activity == null || !activity.getPackageManager()
                .hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)) {
            callback.error("当前设备不支持画中画，请保持房间在前台");
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                if (activity.enterPictureInPictureMode(new PictureInPictureParams.Builder().build())) {
                    callback.success();
                    return;
                }
            } catch (RuntimeException ignored) {
                // Some ROMs disable picture-in-picture for individual apps.
            }
            callback.error("未能打开画中画，请允许随聚游戏使用画中画，或保持房间在前台");
        });
    }

    private void setKeepScreenOn(final boolean enabled, final CallbackContext callbackContext) {
        final Activity act = cordova.getActivity();
        if (act == null) {
            callbackContext.success();
            return;
        }
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (enabled) {
                    act.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                    // Window flags stop working when the host opens a browser.
                    if (hostLock == null) {
                        PowerManager power = (PowerManager) act.getSystemService(Context.POWER_SERVICE);
                        if (power != null) {
                            hostLock = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "SuiJu:RoomHost");
                            hostLock.setReferenceCounted(false);
                        }
                    }
                    if (hostLock != null) {
                        hostLock.acquire(2 * 60 * 60 * 1000L);
                    }
                } else {
                    releaseHostLock();
                    act.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
                callbackContext.success();
            }
        });
    }

    @Override
    protected void pluginInitialize() {
        cordova.getActivity().runOnUiThread(this::syncStatusBarVisibility);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        syncStatusBarVisibility();
    }

    @Override
    public void onResume(boolean multitasking) {
        syncStatusBarVisibility();
    }

    private boolean isLandscape(Activity act) {
        return act.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
    }

    private void syncStatusBarVisibility() {
        Activity act = cordova.getActivity();
        if (act == null) return;
        Window window = act.getWindow();
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(window, window.getDecorView());
        if (isLandscape(act)) {
            controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            controller.hide(WindowInsetsCompat.Type.statusBars());
        } else {
            controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_DEFAULT);
            controller.show(WindowInsetsCompat.Type.statusBars());
        }
    }

    private void getSafeAreaInsets(final CallbackContext callbackContext) {
        final Activity act = cordova.getActivity();
        if (act == null || webView == null || webView.getView() == null) {
            callbackContext.success(buildEmptyInsetsJson());
            return;
        }
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                try {
                    View view = webView.getView();
                    WindowInsetsCompat rootInsets = ViewCompat.getRootWindowInsets(view);
                    if (rootInsets == null) {
                        callbackContext.success(buildEmptyInsetsJson());
                        return;
                    }
                    // Rotation can trigger a WebView resize before the status bar animation ends.
                    int types = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
                    if (isLandscape(act)) types &= ~WindowInsetsCompat.Type.statusBars();
                    Insets insets = rootInsets.getInsets(types);
                    float density = act.getResources().getDisplayMetrics().density;
                    if (density <= 0f) density = 1f;
                    JSONObject obj = new JSONObject();
                    obj.put("top", Math.round((insets.top / density) * 100.0) / 100.0);
                    obj.put("bottom", Math.round((insets.bottom / density) * 100.0) / 100.0);
                    obj.put("left", Math.round((insets.left / density) * 100.0) / 100.0);
                    obj.put("right", Math.round((insets.right / density) * 100.0) / 100.0);
                    callbackContext.success(obj);
                } catch (Exception e) {
                    callbackContext.success(buildEmptyInsetsJson());
                }
            }
        });
    }

    private JSONObject buildEmptyInsetsJson() {
        JSONObject obj = new JSONObject();
        try {
            obj.put("top", 0);
            obj.put("bottom", 0);
            obj.put("left", 0);
            obj.put("right", 0);
        } catch (JSONException ignored) {}
        return obj;
    }

    private void setStatusBarStyle(final boolean isDarkBackground, final CallbackContext callbackContext) {
        final Activity act = cordova.getActivity();
        if (act == null) {
            callbackContext.success();
            return;
        }
        act.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Window window = act.getWindow();
                WindowInsetsControllerCompat controller =
                    WindowCompat.getInsetsController(window, window.getDecorView());
                if (controller != null) {
                    controller.setAppearanceLightStatusBars(!isDarkBackground);
                    controller.setAppearanceLightNavigationBars(!isDarkBackground);
                }
                callbackContext.success();
            }
        });
    }

    private JSONObject collectDeviceInfo() {
        JSONObject obj = new JSONObject();
        try {
            Context ctx = cordova.getContext();
            PackageInfo pkg = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            long vCode = Build.VERSION.SDK_INT >= 28 ? pkg.getLongVersionCode() : pkg.versionCode;
            obj.put("sdkInt", Build.VERSION.SDK_INT);
            obj.put("release", Build.VERSION.RELEASE);
            obj.put("model", Build.MODEL);
            obj.put("manufacturer", Build.MANUFACTURER);
            obj.put("versionName", pkg.versionName != null ? pkg.versionName : "1.0.0");
            obj.put("versionCode", vCode);
        } catch (Exception ignored) {}
        return obj;
    }

    private static String stripQuotes(String value) {
        if (value.length() >= 2 && value.startsWith("\"") && value.endsWith("\"")) {
            return value.substring(1, value.length() - 1);
        }
        return value;
    }
}
