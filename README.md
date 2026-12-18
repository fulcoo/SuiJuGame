# 随聚游戏 (SuiJuGame)

> 轻量化、跨平台、无需互联网的离线局域网游戏大厅（内置完整四人两副牌「掼蛋」）

「随聚游戏」专为朋友聚会、家庭娱乐、旅行等无网或弱网环境设计：只要有一台安卓手机安装了本应用，即可一键开启**独立临时 Wi-Fi 热点**与本地局域网游戏服务，邀请周围安卓、苹果（iPhone/iPad）、平板及电脑设备零流量加入对战。

---

## 核心特性

- **完全离线运行**：无需互联网、无需云服务器、无需外部 CDN/字体/音效资源、无广告无追踪。
- **零账号门槛**：无需注册或登录，本地生成玩家昵称、头像与会话凭据。
- **独立临时热点**：基于 Android `LocalOnlyHotspot` 公开 API 生成独立热点名与随机密码，绝不读取或暴露房主原有个人热点配置。
- **APP 与 Web 同源共用**：同一套 Vue 3 + TypeScript 前端同时服务 Cordova 安卓 APP 与 Safari/Chrome 浏览器，通过 `src/platform/` 统一识别运行环境。
- **安卓离线分发**：未安装 APP 的安卓用户连接临时热点后，可直接从房主设备零流量下载完整 Universal APK 安装包；iOS Safari 自动隐藏安卓下载入口并直接引导浏览器开玩。
- **完整掼蛋体验**：支持 108 张牌、级牌、癞子、全牌型识别、同花顺/四王炸比较、进贡/还贡/抗贡、接风、过 A 及退级、三套地区规则预设、27 张手牌分组列/平铺与滑动选牌、规则型本地公平 AI 补位（支持 1~4 人配合 AI 开局）。
- **房主权威服务端**：基于 WebSocket 协议 v1，服务端执行全量规则校验、防作弊、限流、去重与断线重连恢复，**严格隔离玩家手牌**。
- **游戏模块化架构**：大厅、房间与联机层与具体游戏解耦，通过 `GameModule` 与 `src/games/registry.ts` 即可扩展新棋牌游戏。

---

## 技术栈

- **前端与业务**：Vue 3 + TypeScript + Vite 6 + Pinia + Vue Router 4 + Tailwind CSS v3.4 + GSAP
- **二维码与存储**：`qrcode` + `jsqr` + IndexedDB (`idb`) + 本地 Web Audio API 合成音效
- **安卓容器与原生插件**：Cordova 13 (`cordova-android@15.1.0`) + `cordova-plugin-boogie-webserver` + `native/cordova-plugin-suiju-native`
- **自动化测试**：Vitest（单元测试 + 真实 WebSocket 集成测试）+ Playwright（多端与零外链端到端测试）

---

## 快速开始

```bash
# 1. 安装依赖
npm install

# 2. 本地 Web 开发预览
npm run dev

# 3. 生产构建（输出至 www/）
npm run build

# 4. 运行单元测试与集成测试
npm run test

# 5. 运行端到端测试
npm run test:e2e

# 6. 构建安卓 Universal APK（输出至 platforms/android/app/build/outputs/apk/debug/app-debug.apk）
npm run cordova:build
```

---

## 文档导航

- [整体架构与技术风险说明](docs/architecture.md)
- [掼蛋规则与地区差异配置说明](docs/guandan-rules.md)
- [局域网 WebSocket 通信协议 v1 规范](docs/protocol.md)
- [新增游戏模块开发指南](docs/game-module-guide.md)
- [开发、构建与 APK 签名发布指南](docs/build-and-dev.md)
- [玩家与房主使用说明书](docs/user-guide.md)
- [自动化测试报告与真机验收清单](docs/test-report.md)
- [开发任务进度跟踪](docs/progress.md)
