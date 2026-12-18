<div align="center">

# 随聚游戏 · SuiJuGame

**完全离线 · 零流量 · 跨平台局域网多人游戏大厅**

内置 **掼蛋 / 红中麻将 / UNO / 飞行棋 / 五子棋 / 跳棋** 6 款完整棋牌与益智游戏

![Vue 3.5](https://img.shields.io/badge/Vue-3.5-4FC08D?style=flat-square&logo=vuedotjs&logoColor=white)
![TypeScript 5.7](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite 6](https://img.shields.io/badge/Vite-6.x-646CFF?style=flat-square&logo=vite&logoColor=white)
![Cordova Android](https://img.shields.io/badge/Cordova_Android-15_(API_26--36)-3DDC84?style=flat-square&logo=android&logoColor=white)
![Games](https://img.shields.io/badge/内置游戏-6_款完整模块-f59e0b?style=flat-square)
![Offline](https://img.shields.io/badge/运行模式-100%25_离线局域网-059669?style=flat-square)
![Tests](https://img.shields.io/badge/Vitest-86_Passing-16a34a?style=flat-square)

[核心亮点](#-核心亮点) · [内置游戏](#-内置游戏一览6-款) · [系统架构](#-系统架构) · [快速开始](#-快速开始) · [联机流程](#-30-秒开局联机流程) · [项目结构](#-项目结构) · [文档导航](#-文档导航)

</div>

---

「随聚游戏」（**SuiJuGame**）专为**朋友聚会、家庭娱乐、高铁露营与无网环境**打造：只要有一台安卓手机安装了本应用，即可一键开启**独立临时 Wi-Fi 热点**与本地游戏服务器，邀请周围的**安卓 APP、iPhone / iPad（Safari）、以及平板和电脑浏览器**零流量扫码加入同桌对战。

## ✨ 核心亮点

- **100% 离线零外链**：不依赖互联网与云服务器，无外部 CDN、字体、图标或音效资源请求，无广告、无追踪、无需注册登录。
- **独立临时热点 + 5 GHz 优先**：基于 Android `LocalOnlyHotspot` 公开 API 生成随机临时热点，绝不暴露房主原有个人热点密码；Android 16+ 优先协商 5 GHz 信道，并支持**画中画（PiP）小窗**与 `WakeLock` 保活，降低切应用时断连风险。
- **双端同源 & 零流量离线分发 APK**：一套 Vue 3 + TypeScript 前端同时驱动安卓 APP 与 Web 端；未装 APP 的安卓好友连接热点后可直接在房主手机零流量下载完整 Universal APK（支持 HTTP `Range` 断点续传），iOS Safari 自动隐藏 APK 入口并直接开玩。
- **房主权威服务端与严格防窥隐私**：基于 WebSocket Protocol v1，房主端 `HostServer` 通过串行操作队列执行全量规则校验、防作弊、幂等去重与限流；玩家快照严格按座位生成，**隐藏手牌与麻将暗杠牌型绝不透传给对手**。
- **本地公平 AI & 断线重连恢复**：每款游戏内置规则型 / 搜索型本地 AI（支持单人练习或多人缺位补齐）；客户端支持基于 `sessionToken` 的刷新/切后台自动重连与陈旧快照丢弃。
- **安卓原生返回导航栈**：针对 Cordova 安卓端内置 LIFO 返回拦截栈，弹窗逐层关闭、房间页退出清理、对局页 2 秒内连按两次确认退局防误触。
- **模块化 `GameModule` 扩展体系**：大厅、房间、通信协议与具体玩法彻底解耦，实现接口并在注册表登记即可接入新游戏。

---

## 🎮 内置游戏一览（6 款）

| 游戏 | 人数 / AI | 核心玩法与引擎特性 |
|---|---|---|
| **掼蛋** (`guandan`) | 4 人（1~4 真人 + AI 补位） | 两副牌 108 张、级牌与红桃癞子、顺子/三连对/钢板/同花顺/四王炸、全桌公开进贡还贡与抗贡、接风、打 A / 过 A 及连败退级、3 套地区规则预设、27 张手牌智能理牌与滑动选牌 |
| **红中麻将** (`mahjong`) | 4 人（1~4 真人 + AI 补位） | 红中百搭、碰 / 明杠 / 暗杠 / 补杠 / 抢杠胡 / 多响、扎鸟与金鸟翻倍、实时精确听牌提示（排除已耗尽牌张）、暗杠隐私隔离 |
| **UNO** (`uno`) | 2~4 人（支持 AI 补位） | +2 / +4 叠加转移、摸到可出为止、两人局反转等价跳过、预喊 / 后喊 UNO 及严格忘喊举报罚牌 |
| **飞行棋** (`flight`) | 4 人（支持 AI 补位） | 可配置起飞点数（5·6 / 仅 6 / 任意）、同色跳跃 4 格、航道飞越 12 格、终落点叠机击退、专属安全跑道与终点溢出弹回 |
| **五子棋** (`gomoku`) | 2 人（支持 AI 对战） | 13 / 15 / 19 路可选棋盘、专业连珠黑棋禁手（长连 / 双四 / 双三 / 无子可落判负）、三档 Alpha-Beta 剪枝搜索 AI、悔棋与复盘提示 |
| **跳棋** (`checkers`) | 2 / 3 / 6 人（支持 AI 补位） | 121 孔六角星棋盘、经典邻格单步与链式连跳、可选对称超级连跳（Super Jump）、悔棋与进军进度评估 AI |

---

## 🏗️ 系统架构

```mermaid
flowchart LR
  subgraph Host["房主安卓设备 (Android APP)"]
    direction TB
    subgraph Native["Cordova Native Layer"]
      Hotspot["LocalOnlyHotspot<br/>(5 GHz 优先)"]
      HttpWs["Boogie HTTP (:8080)<br/>WebSocket (:8081)"]
      ApkSrv["ApkDownloadServer (:8082)<br/>(单路由防遍历 + Range)"]
      SysBridge["NsdManager / Wi-Fi 绑定<br/>PiP 画中画 / WakeLock"]
    end
    subgraph WebView["WebView (Vue 3 + TypeScript)"]
      HostSrv["HostServer 权威服务端<br/>(opQueue · 鉴权 · 手牌隔离)"]
      Modules["6 大 GameModule 引擎<br/>+ 本地规则/搜索 AI"]
      InProc["InProcessBridge<br/>+ 本地 GameClient UI"]
      HostSrv --- Modules
      HostSrv <--> InProc
    end
    HttpWs <--> HostSrv
    Hotspot -. 提供局域网链路 .- HttpWs
  end

  subgraph Clients["同桌客户端（局域网 / 临时热点直连）"]
    direction TB
    AndroidCli["其他安卓 APP 客户端<br/>(HTTP / WS + NSD 自动发现)"]
    IosCli["iPhone / iPad Safari<br/>(扫码连热点 -> 浏览器直接开玩)"]
    DesktopCli["电脑浏览器 (Chrome / Edge)<br/>(访问房主 IP:8080 加入附近房间)"]
  end

  Host <== "局域网 Wi-Fi / 临时热点<br/>Protocol v1 (JSON over WS)" ==> Clients
```

---

## 🛠️ 技术栈

| 领域 | 核心技术与依赖 |
|---|---|
| **前端与交互** | Vue 3 (`^3.5`) · TypeScript (`^5.7`) · Vite 6 · Pinia · Vue Router 4 · Tailwind CSS v3.4 · GSAP · `lucide-vue-next` |
| **本地存储与媒体** | IndexedDB (`idb`) · `localStorage` 会话备份 · `qrcode`（生成）· `jsqr`（离线扫码）· Web Audio API 零资源合成音效 |
| **安卓原生与服务** | Cordova 13 (`cordova-android@15.1.0`, API 26–36) · `cordova-plugin-boogie-webserver` · `native/cordova-plugin-suiju-native` |
| **测试与质量保障** | `vue-tsc` 严格类型检查 · Vitest（86 项单元测试与真实 WebSocket 集成测试）· Playwright（多端与零外链 E2E 测试） |

---

## 🚀 快速开始

### 环境要求

- **Node.js**：`>= 20.17.0` 或 `>= 22.9.0`
- **构建安卓 APK（可选）**：JDK 17 / JDK 21、Android SDK（`platforms;android-36`、`build-tools;36.0.0`）、Gradle `8.14.2+`

### 常用命令

```bash
# 1. 安装依赖
npm install

# 2. 本地 Web 开发调试（支持 6 款游戏单人练习与多标签页调试）
npm run dev

# 3. 严格类型检查与生产构建（产物输出至 www/）
npm run typecheck
npm run build

# 4. 运行全部单元测试与集成测试（Vitest）
npm test

# 5. 运行浏览器端到端离线测试（Playwright）
npm run test:e2e

# 6. 构建安卓 Universal APK（调试版 / 发布版 / 真机部署）
npm run cordova:build
npm run cordova:release
npm run android:run
```

<details>
<summary>📋 全部 npm scripts 一览</summary>

| 命令 | 说明 |
|---|---|
| `npm run dev` | 启动 Vite 开发服务器（端口 `5173`，监听 `0.0.0.0`） |
| `npm run typecheck` | 运行 `vue-tsc --noEmit` 类型检查 |
| `npm run build` | 类型检查并构建生产产物到 `www/` |
| `npm run test` | 运行 `tests/unit` 与 `tests/integration` 全部 Vitest 用例 |
| `npm run test:unit` | 仅运行单元测试 |
| `npm run test:integration` | 仅运行集成测试（含真实 `ws` 联机与 Cordova 桥接测试） |
| `npm run test:e2e` | 运行 Playwright 端到端测试 |
| `npm run cordova:prepare` | 构建 `www/` 并同步代码与原生插件到 `platforms/android` |
| `npm run cordova:build` | 构建安卓 Debug Universal APK |
| `npm run cordova:release` | 构建安卓 Release Universal APK |
| `npm run android:run` | 构建并通过 `adb` 部署安装到连接的安卓设备 |
| `npm run android:install` | 仅将已构建好的 APK 安装到连接的安卓设备 |

</details>

---

## 📱 30 秒开局联机流程

1. **房主建房（安卓 APP）**：打开应用选择任意游戏，选用 **「临时热点（推荐）」**、**「同 Wi-Fi 局域网」** 或 **「单人练习」** 模式创建房间。
2. **扫码入局（双二维码）**：房主点击右上角 **「邀请」** 展示双二维码：
   - **① 临时热点二维码**：好友用手机系统相机扫码一键连接临时 Wi-Fi（已装安卓 APP 也可直接在「扫码加入」内拉起系统连接授权）；
   - **② 游戏房间二维码**：连上热点后扫码进入房间；未装 APP 的安卓好友可在页面零流量下载安装包，iPhone / 电脑打开浏览器即可直接开局。
3. **保活与重连**：房主切出应用时可点击房间页 **「画中画」** 保持小窗活跃；客户端刷新或短暂切后台后自动携带 `sessionToken` 恢复原座位与手牌。

---

## 📂 项目结构

```text
SuiJuGame/
├── src/
│   ├── core/               # 通用 GameModule 接口、Protocol v1、玩家/房间/会话模型
│   ├── games/              # 6 款独立游戏模块（guandan / mahjong / uno / flight / gomoku / checkers）及 registry.ts
│   ├── network/            # 房主权威服务端 HostServer、客户端 GameClient 及双模式 Transport
│   ├── platform/           # Android Cordova 与 Web 双端能力适配层
│   ├── storage/            # 基于 IndexedDB (idb) 的本地持久化与会话恢复
│   ├── stores/             # Pinia 状态管理（app.ts / room.ts）
│   ├── utils/              # 返回键 LIFO 栈 (backButton.ts)、ID/音效/HTTP 工具
│   └── views/              # 大厅、等待房间、双二维码邀请、加入弹窗、设置与战绩页
├── native/
│   └── cordova-plugin-suiju-native/  # 自研原生插件（LocalOnlyHotspot、NSD、Wi-Fi 绑定、ApkDownloadServer、PiP）
├── scripts/
│   ├── hooks/android-lan.js          # Cordova prepare 钩子（自动同步原生 Java/JS 与局域网 Socket 工厂）
│   └── adb-deploy.mjs                # 真机快速构建部署脚本
├── tests/                  # Vitest 单元测试、集成测试与 Playwright E2E 测试
├── docs/                   # 架构、协议、规则、构建、模块开发与测试验收文档
└── config.xml              # Cordova 工程与权限配置
```

---

## 📚 文档导航

| 文档 | 内容说明 |
|---|---|
| [整体架构与技术选型](docs/architecture.md) | 离线架构、Boogie + 自研原生插件能力边界、技术风险与对策 |
| [局域网 WebSocket 通信协议 v1](docs/protocol.md) | 消息信封格式、房间/游戏指令枚举、手牌隔离与服务端安全校验 |
| [掼蛋规则与地区配置说明](docs/guandan-rules.md) | 108 张牌型与癞子、炸弹层级、公开进贡还贡、打 A 过 A 与地区预设 |
| [新增游戏模块开发指南](docs/game-module-guide.md) | `GameModule` 契约、隐私隔离规范与 3 步接入大厅流程 |
| [开发、构建与 APK 发布指南](docs/build-and-dev.md) | 开发环境、Universal APK 打包签名、覆盖升级与插件同步机制 |
| [玩家与房主使用说明书](docs/user-guide.md) | 建房邀请、多端加入、电脑代理排查、安卓返回键与断线重连指引 |
| [自动化测试报告与验收清单](docs/test-report.md) | 最新 86/86 Vitest 回归、真机局域网复测、验收矩阵与兼容性说明 |
| [开发任务进度跟踪](docs/progress.md) | 从原型验证到 6 游戏扩展与全量引擎审计的阶段演进记录 |
