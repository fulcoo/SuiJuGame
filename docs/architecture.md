# 「随聚游戏」整体架构与技术选型说明

## 1. 项目定位与核心原则

「随聚游戏」（SuiJuGame）是一款面向朋友聚会、家庭娱乐、旅行场景的**离线局域网游戏大厅**。在无互联网、无路由器的环境中，由一台已安装 APP 的安卓手机作为房主设备创建临时热点并托管本地服务，邀请周边安卓、苹果、平板、电脑玩家通过 APP 或浏览器加入对战。

核心设计原则：
- **完全离线**：无互联网依赖、无云服务器、无外部 CDN/字体/图标/统计/广告。
- **零账号门槛**：无需注册或登录，本地生成玩家标识与会话凭据。
- **双端同源**：APP 端与 Web 端共用同一套 Vue 3 + TypeScript 前端界面、业务逻辑和通信协议，通过 `src/platform/` 适配层识别运行环境。
- **可扩展架构**：游戏大厅公共层与具体游戏模块解耦，目前已内置 **6 款完整游戏**（掼蛋、红中麻将、UNO、飞行棋、五子棋、跳棋），后续新游戏仍可通过注册 `GameModule` 无侵入接入。

---

## 2. 技术栈与插件选型验证

| 模块 | 选型 | 说明 |
|---|---|---|
| 前端框架 | Vue 3 (`^3.5`) + TypeScript (`^5.7`) | Composition API + 严格类型检查 |
| 构建工具 | Vite 6 (`base: './'`, `outDir: 'www'`) | 直接打包到 Cordova `www/` 并同时被内嵌 HTTP 托管 |
| 状态管理 | Pinia (`^2.3`) | 房间、玩家、大厅与牌局 UI 状态管理 |
| UI 样式 | Tailwind CSS v3.4 + CSS Animation + GSAP | 兼容 iOS 14+ Safari 与 Android WebView |
| 原生容器 | Cordova 13 + `cordova-android@15.1.0` | 生成完整 Universal APK（`minSdk=26`, `targetSdk=36`） |
| HTTP + WS 服务 | `cordova-plugin-boogie-webserver` (v1.5.0) | 原生 NanoHTTPD + NanoWSD + 前台保活服务 + mDNS |
| 系统能力桥接 | `cordova-plugin-suiju-native` (自研最小桥接) | LocalOnlyHotspot（5 GHz 优先）、LAN IP 识别、安全单路由 APK 分发（含 Range 断点续传）、NSD 串行解析发现、Wi-Fi 绑定（API 29+ 兼容）、画中画与方向/常亮控制 |
| 本地存储 | IndexedDB (`idb`) + LocalStorage 辅助 | 玩家身份、设置、规则偏好、战绩、房主牌局快照、重连凭据 |
| 二维码 | `qrcode` (生成) + `jsqr` (离线扫码) | 双二维码（Wi-Fi 热点 + 游戏房间入口） |
| 测试体系 | Vitest + Playwright | 单元测试、HostServer 集成测试、多浏览器 E2E 离线验证 |

### 2.1 `cordova-plugin-boogie-webserver` 评估结果

经对其仓库源码（`boogie/cordova-plugin-boogie-webserver` v1.5.0，MIT 协议，2026 年 9 月仍有提交）核查：
1. **静态资源托管**：内置 `StaticConfig`，直接从 APK `assets/www` 流式读取二进制文件并自动匹配常见 MIME 类型（HTML/JS/CSS/SVG/PNG/WOFF2/WASM 等），不经过 JS Bridge，支持 `fallback: 'index.html'` 与 `exclude: ['/api', '/__boogie']`。
2. **WebSocket 服务**：内置 `NanoWSD`（`wsPort = port + 1`），支持 `wsSend` / `wsBroadcast` / `wsClose` / `wsClients`，且内置 3 秒间隔 WebSocket Keepalive Ping。
3. **后台保活**：内置 `WebserverForegroundService`（`foregroundServiceType="dataSync"`），降低房主切后台后被 Android 冻结的概率。
4. **局限与补充方案**：
   - 其 `getLocalIpAddress()` 仅简单遍历网卡，可能误取蜂窝数据网口（如 `rmnet*`）IP；我们在 `cordova-plugin-suiju-native` 中新增 `getNetworkInfo()` 过滤蜂窝/VPN 网卡并优先识别热点网口（`ap*`/`swlan*`/`wlan1`）与 Wi-Fi 网口（`wlan0`）。
   - 其未提供 `LocalOnlyHotspot` 管理、Split APK 检测和单路由白名单 APK 流式下载，由 `cordova-plugin-suiju-native` 的 `ApkDownloadServer` 补充（独立端口 `httpPort + 2`，仅响应 `/apk/<randomToken>/SuiJuGame.apk` 与 `/info`，支持 `Range` 断点续传，严禁路径遍历）。

- **实际编译验证结论**：`cordova-plugin-boogie-webserver` 与 `native/cordova-plugin-suiju-native` 已在 `cordova-android@15.1.0`（compileSdk/targetSdk 36, minSdk 26, JDK 21, Gradle 8.14.2/8.14.3）环境中成功联合编译打包，产出单一完整 Universal APK（`app-debug.apk`）。
- **真机运行态待验证项**：本开发环境中无已连接的物理安卓或苹果真机，真机热点开启、Safari 扫码联机、APK 实际下载安装器拉起需在后续真机验收环节完成（详见 [docs/test-report.md](test-report.md)）。

---

## 3. 整体运行架构

```text
+-------------------------------------------------------------------+
|                        房主安卓设备 (Android APP)                   |
|                                                                   |
|  +---------------------------+    +----------------------------+  |
|  |   Cordova Native Layer    |    |  WebView (TypeScript/Vue)  |  |
|  |  - LocalOnlyHotspot (5GHz) |    |                            |  |
|  |  - Boogie HTTP (:8080)    |<-->|  HostServer (权威游戏逻辑)   |  |
|  |  - Boogie WS (:8081)      |    |    ├─ opQueue 串行调度     |  |
|  |  - ApkDownloadServer(:8082)    |    ├─ Auth & RateLimit     |  |
|  |  - ForegroundService + PiP  |    |    ├─ 6x GameModule 引擎   |  |
|  |  - NsdManager (串行解析)  |    |    └─ Local AI             |  |
|  +---------------------------+    |                            |  |
|              ^                    |  GameClient (InProcess)    |  |
|              |                    |    └─ 大厅 & 牌桌 UI        |  |
|              |                    +----------------------------+  |
+--------------|----------------------------------------------------+
               |  局域网 Wi-Fi (LocalOnlyHotspot / 已有局域网)
     +---------+---------------------------+
     |                                     |
     v                                     v
+------------------------+    +------------------------------+
|  其他安卓 APP 客户端     |    | Web 客户端 (iOS Safari / 浏览器)|
|  HTTP + WS 直连房主     |    | 扫码连热点 -> 访问 :8080 页面   |
|  共用同一套 Vue/TS 前端 |    | 共用同一套 Vue/TS 前端        |
+------------------------+    +------------------------------+
```

---

## 4. 核心模块划分

- `src/platform/`：统一平台能力适配层（`android-cordova` 与 `web` 双环境适配，包含热点、服务、APK 分发、设备方向/屏幕常亮、网络发现）。
- `src/core/game/`：通用游戏模块接口 `GameModule` 与 `GameRegistry`，负责将大厅与具体玩法彻底解耦。
- `src/core/protocol/`：WebSocket 通信协议 v1 定义、校验、心跳及错误码规范。
- `src/core/room/` & `src/core/player/` & `src/core/session/`：玩家本地身份、房间座位、房主审批与会话凭据模型。
- `src/network/host/`：房主权威服务端 `HostServer`（串行操作队列 `opQueue`、权限与操作校验、手牌与暗杠隔离分发、重启重置托管态、断线重连恢复、快照持久化、AI 调度）。
- `src/network/client/`：统一客户端 `GameClient`（支持 WebSocket 远程连接与 `InProcessTransport` 本地接入、上限保护的指数退避自动重连、乱序旧快照丢弃、终端错误即时终止、5 秒心跳）。
- `src/games/`：6 大独立游戏模块与统一注册表 `registry.ts`：
  - `guandan`（掼蛋）、`mahjong`（红中麻将）、`uno`（UNO）、`flight`（飞行棋）、`gomoku`（五子棋）、`checkers`（跳棋）。
- `src/storage/`：基于 `idb` 的离线存储层（支持瞬时异常自愈重试、并发名片去重与内存回退历史裁剪）。
- `src/utils/`：包含安卓原生 LIFO 返回键拦截栈（`backButton.ts`）、音效合成器（`sound.ts`）、ID 与超时请求工具。
- `src/views/` & `src/components/`：游戏大厅、房间等待厅、双二维码邀请页、扫码/手动加入弹窗、设置与历史战绩页。

---

## 5. 主要技术风险与应对措施

1. **Android 13–16 `LocalOnlyHotspot` 系统策略限制**
   - *风险*：Android 13+ 取消定位依赖改为 `NEARBY_WIFI_DEVICES`，且 Android 16 阻止第三方应用通过反射指定自定义 `SoftApConfiguration`（会强制回落到系统随机 SSID/密码）。部分厂商 ROM 若当前已开启「个人热点」，调用 `startLocalOnlyHotspot` 会返回 `ERROR_INCOMPATIBLE_MODE`。
   - *对策*：严格使用公开 API `WifiManager.startLocalOnlyHotspot` 并读取系统分配的 SSID/密码；遇到 `ERROR_INCOMPATIBLE_MODE` 时清晰提示用户关闭手机个人热点或切换「已有 Wi-Fi 局域网模式」。
2. **Android 后台冻结 WebView 与 JS 定时器**
   - *风险*：尽管有前台服务保持原生 Socket 存活，部分国产 Android ROM 仍会在房主切后台或锁屏后限制 WebView JS 线程。
   - *对策*：启用 `boogieWebserver` 前台服务 + 牌局期间默认开启 `FLAG_KEEP_SCREEN_ON` 屏幕常亮与非引用计数 `WakeLock` 保活，提供**画中画（PiP）小窗**入口，并在 UI 上明确提示房主保持应用在前台或小窗运行；同时在 IndexedDB 实时持久化房主牌局快照。
   - *资源回收*：在 Cordova `onReset()` 与 `onDestroy()` 中统一释放热点、APK 下载服务、NSD 解析队列、Wi-Fi 进程绑定与常亮锁，防止页面重载造成端口或硬件占用泄漏。
3. **iOS Safari 限制**
   - *风险*：iOS Safari 无法通过网页 API 自动连接 Wi-Fi、无法静默强制锁定横屏、也不允许通过网页安装安卓 APK。
   - *对策*：提供独立的「Wi-Fi 热点二维码 + 游戏入口二维码」双码引导（系统相机扫码即可连 Wi-Fi）；牌桌提供横屏引导提示并兼容竖屏操作；对 iOS UA 自动隐藏安卓 APK 下载按钮。
4. **Web 端跨局域网 IP 变化导致浏览器 Origin 变化**
   - *风险*：不同房主的临时热点 IP 可能不同，浏览器的 IndexedDB/LocalStorage 按 Origin 隔离。
   - *对策*：在文档和设置页明确告知 Web 端仅在同一次房主地址下持久保存会话，重连恢复在同房主期间完全可靠。
5. **Android 客户端隔离 / 公共 Wi-Fi AP Isolation**
   - *风险*：若用户切换至「已有 Wi-Fi 局域网模式」且路由器开启了 AP 隔离，设备间无法互通。
   - *对策*：默认优先使用「独立临时热点」模式，并在加入失败时提示排查 AP 隔离或错误 Wi-Fi。
