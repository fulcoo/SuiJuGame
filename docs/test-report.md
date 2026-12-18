# 自动化测试报告、验收对照与设备兼容性说明

## 底层引擎审查修复与回归测试（2026-12-18）

完成全项目底层联机引擎、6 款游戏状态机/AI、原生安卓插件与存储层的全面审计修复后，自动化验证结果如下：

| 验证类别 | 命令 | 实测结果 | 覆盖内容 |
|---|---|---|---|
| TypeScript 严格类型检查 | `npm run typecheck` | 通过（0 错误） | 全量 Vue 组件、引擎、网络与测试源码 |
| Vitest 单元测试与集成测试 | `npm test` | **11 个测试文件，86 / 86 全部通过** | 6 款游戏引擎规则与 AI 边界回归、客户端生命周期与重连防风暴、LIFO 安卓返回栈、`HostServer` 串行队列与鉴权、Android Cordova 桥接与扩展性 |
| Vite 生产构建 | `npm run build` | 通过（输出至 `www/`） | 完整生产包与代码分块验证 |

> 注：以上 86 项测试覆盖 Node/模拟 Cordova 环境；`native/cordova-plugin-suiju-native` 中的 Java 修复（Android 10+ `connectToWifi`、NSD 串行解析队列、热点并发锁、`WakeLock`、`ApkDownloadServer` HTTP `Range`）已写入源码，需通过 `npm run cordova:build` / `npm run android:run` 打包至真机进行真机复测。

---

## 局域网入房复测（2026-12-18）

安卓 17 小米真机建房，Windows 电脑通过 Chromium 直接访问手机的无线地址。验证入房时未使用 USB 转发。修复包为 `release/SuiJuGame-v1.0.0-lan-fix-debug.apk`。

| 场景 | 观察与结果 |
|---|---|
| 同 Wi-Fi | 浏览器网络日志显示请求经系统代理超时。仅为手机地址添加直连例外后，完整链接和短地址进入附近房间两条路径均收到 AUTH_OK 和 STATE_SNAPSHOT，房间人数由 1 变 2。 |
| 临时热点 | 2.4 GHz 信道 11 的一组 ping 丢失 3/4，HTTP 间歇超时。改为优先请求 5 GHz 后，信道 60 的一组 ping 收到 6/6，3–9 ms，健康接口返回 200，浏览器收到认证和快照，人数由 1 变 2。未确定 2.4 GHz 丢包的具体物理原因。 |
| 切换应用 | 系统日志记录了快速冻结，监听端口仍在但请求超时。房主使用画中画后，电脑通过附近房间成功加入。锁屏或隐藏小窗后的长期可用性未验证。 |
| 模式切换与清理 | 从热点切回 Wi-Fi，邀请主地址更新，热点网卡释放。退出测试房间后，手机不再监听 8080、8081、8082。 |
| 自动化测试 | 类型检查通过，Vitest 63/63、Playwright 13/13 通过。之后调整了原生热点频段选择，再次构建 APK 并实测上述两种入房路径。 |

以上覆盖一台手机和一台电脑的入房流程。下方保留早期版本测试记录，四人整局和多机型兼容性仍需单独验证。

## 1. 初版自动化构建与测试实测汇总

| 验证类别 | 命令 | 实测结果 | 耗时 |
|---|---|---|---|
| TypeScript 类型检查 + Vite 生产构建 | `npm run build` | 通过（0 错误，输出 `www/`） | 2.41s |
| Vitest 单元测试 | `npm run test:unit` | `tests/unit/guandan.test.ts`：11 / 11 通过 | 66ms |
| Vitest 集成测试 | `npm run test:integration` | `tests/integration/host-server.test.ts` (2/2) + `game-extensibility.test.ts` (1/1) 共 3 / 3 通过 | 360ms |
| Playwright 端到端测试 | `npm run test:e2e` | `tests/e2e/app.spec.ts`：2 / 2 通过（零外链、双端显隐、单人局、3 Web + 模拟房主联机、刷新重连） | 4.2s |
| Cordova Android Universal APK 构建 | `npx cordova build android` | 编译成功，生成 `release/SuiJuGame-v1.0.0-universal-debug.apk`（`3,710,369` 字节） | 18s |

---

## 2. 需求第十七节 10 项验收标准对照表

| 编号 | 验收场景 | 自动化验证情况 | 真实设备状态 |
|---|---|---|---|
| 1 | 四台安卓手机均安装 APP，无互联网完成一整场掼蛋游戏 | 规则引擎已完成 4 AI 整场对局打 A 通关测试；`HostServer` 已通过真实 WebSocket 4 端联机测试 | **待真机验证**（本环境无连接 ADB 真机） |
| 2 | 一台安卓手机安装 APP，另外三台苹果手机通过 Safari 完成游戏 | Playwright 已模拟安卓房主服务端 + iPhone Safari UA + 桌面/移动多上下文 WebSocket 联机入桌 | **待真机验证**（需真实 iPhone Safari 扫码连热点验证） |
| 3 | 安卓 APP 用户与安卓 Web、苹果 Web 混合联机 | 集成测试与 E2E 已验证 `InProcessBridge`（模拟 APP 房主）与多浏览器 WebSocket 混合联机 | **待真机验证** |
| 4 | 未安装 APP 的安卓手机通过临时热点下载 APK 并完成安装 | 原生已实现单路由白名单 `ApkDownloadServer` 与 Split APK 检测；E2E 已验证 Android UA 可见下载入口及 200 MIME 响应、iOS UA 隐藏入口 | **待真机验证**（真机浏览器拉起 Android 系统安装器） |
| 5 | 游戏过程中切换后台或刷新网页后恢复原有座位 | 集成测试已验证 WS 断开后触发 `RECONNECT` 恢复原座位与手牌；Playwright 已实测 `p2.reload()` 刷新后自动恢复 27 张手牌与「局域网在线」 | **待真机验证**（真机锁屏/切后台恢复表现） |
| 6 | 普通客户端无法通过非法请求修改游戏状态 | 集成测试已验证：非房主调用 `START_GAME`、非当前回合出牌、使用他人手牌 ID、错误 `inviteToken` 均被 `HostServer` 拒绝 | 已通过集成测试验证 |
| 7 | 普通客户端无法获取其他玩家隐藏手牌 | 单元测试与集成测试均对每个客户端收到的 `STATE_SNAPSHOT` 序列化全文断言，确认绝不含其他座位手牌 ID | 已通过单测及集成测试验证 |
| 8 | 游戏结束后临时热点和服务器能够正常释放 | 代码已实现 `leaveRoomCleanup(true)` 释放 `HostServer`、`boogieWebserver`、`ApkDownloadServer` 与 `LocalOnlyHotspotReservation` | **待真机验证**（真机硬件热点关闭与状态回调） |
| 9 | 游戏运行期间不存在外部网络资源请求 | Playwright `page.on('request')` 监听并断言全部请求均为 `127.0.0.1` / `data:` / `blob:`，外部请求数为 `0` | 已通过 E2E 验证 |
| 10 | 不修改大厅核心通信架构下注册测试游戏模块 | `tests/integration/game-extensibility.test.ts` 注册 `HighCardDuelModule` 完成 2 人建房到结算全流程，正式大厅仅展示掼蛋 | 已通过集成测试验证 |

---

## 3. 已知问题与设备兼容性说明

1. **Android `LocalOnlyHotspot` 系统版本差异（Android 8.0–16）**：
   - Android 13+（API 33+）使用 `NEARBY_WIFI_DEVICES` 权限；Android 8–12 使用 `ACCESS_FINE_LOCATION`。
   - Android 16 及部分厂商 ROM 阻止第三方应用通过反射修改 `SoftApConfiguration` 自定义 SSID/密码，本应用遵循公开 API 规范，由系统分配独立随机热点名称与密码，绝不读取或暴露手机原有个人热点密码。
   - 若手机当前正在开启「个人热点」，部分机型会返回 `ERROR_INCOMPATIBLE_MODE` 冲突提示，需先关闭个人热点或使用「已有 Wi-Fi 局域网模式」。
2. **后台保活边界**：
   - 已集成 `boogie-webserver` 的 `WebserverForegroundService`（`dataSync` 前台服务）并在牌桌启用屏幕常亮，但部分国内定制 Android ROM（如 MIUI/ColorOS/HarmonyOS 激进省电策略）仍可能在房主切后台后冻结 WebView JS 线程。因此当前版本明确提示房主在牌局期间保持 APP 在前台运行。
3. **iOS Safari 限制**：
   - iOS Safari 无法通过网页 API 自动连接 Wi-Fi 或静默锁定横屏，因此采用「系统相机扫双二维码」与「非阻塞横屏引导提示 + 竖屏兼容布局」。
4. **Web 端本地存储来源**：
   - 浏览器 IndexedDB / LocalStorage 受同源策略约束，当连接不同房主（局域网 IP 变化）时浏览器存储来源会变化，仅在同一次房主地址下持久保留会话重连凭据。
