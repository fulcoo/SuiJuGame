# 开发、构建与 APK 发布说明

## 1. 本地开发环境要求

- **Node.js**：`>= 20.17.0` 或 `>= 22.9.0`（本项目验证环境为 `v22.19.0`）
- **Java JDK**：JDK 17 或 JDK 21（本项目验证环境为 `jdk-21`）
- **Android SDK**：建议安装 `platforms;android-36` 与 `build-tools;36.0.0`，设置环境变量 `ANDROID_HOME`
- **Gradle**：`8.14.2` / `8.14.3`（如果系统 `PATH` 未全局配置 `gradle`，可将 Gradle `bin/` 临时加入 `PATH`）

---

## 2. 日常开发与调试命令

```powershell
# 启动 Vite 开发服务器（浏览器调试大厅、牌桌及单人 AI）
npm run dev

# 类型检查与构建 www/ 静态资源
npm run build

# 运行单元测试（掼蛋规则引擎与 AI）
npm run test:unit

# 运行集成测试（HostServer + GameClient + WebSocket + 扩展性）
npm run test:integration

# 运行 Playwright 端到端测试（会自动打包后或基于 www/ 启动离线宿主服务）
npm run test:e2e
```

---

## 3. 构建完整 Universal APK（避免 Split APK）

本项目的 Cordova 工程配置（[config.xml](config.xml) 与 `cordova-android@15.1.0`）默认生成单一完整的 **Universal APK**（不开启 ABI split 或 AAB 拆分），确保房主设备可以通过 `native/cordova-plugin-suiju-native` 的 `ApkDownloadServer` 将完整安装包离线分发给任意架构的安卓设备。

### 3.1 构建 Debug Universal APK

```powershell
# 如本地 gradle 不在 PATH 中，先加入缓存 Gradle 路径（以实际路径为准）
$env:PATH = "$env:USERPROFILE\.gradle\wrapper\dists\gradle-8.14.3-bin\cv11ve7ro1n3o1j4so8xd9n66\gradle-8.14.3\bin;$env:PATH"

# 同步前端产物并构建安卓 APK
npm run cordova:build
```

输出路径：
- `platforms/android/app/build/outputs/apk/debug/app-debug.apk`
- 局域网修复版拷贝位于 `release/SuiJuGame-v1.0.0-lan-fix-debug.apk`。同目录的 `SuiJuGame-v1.0.0-universal-debug.apk` 为初版。

### 3.2 正式签名 Release APK 与离线覆盖升级

不同版本只有使用**相同签名密钥**（同一 `.keystore`），才能在朋友的安卓手机上通过离线 APK 下载实现**保留本地战绩的覆盖升级**。

```powershell
# 1. 生成一次签名密钥（妥善保管，后续升级版本必须复用同一 keystore）
keytool -genkey -v -keystore suiju-release.keystore -alias suiju -keyalg RSA -keysize 2048 -validity 10000

# 2. 构建并签名 Release Universal APK
npm run build
npx cordova build android --release -- `
  --keystore=suiju-release.keystore `
  --storePassword=你的密码 `
  --alias=suiju `
  --password=你的密码
```

---

## 4. 插件同步说明

- 本地自研原生插件源码位于 `native/cordova-plugin-suiju-native/`。
- 修改该目录中的 Java 或 JS 桥接代码后，执行以下指令使其同步到 `platforms/android`：

```powershell
npx cordova plugin rm cordova-plugin-suiju-native --no-telemetry
npx cordova plugin add ./native/cordova-plugin-suiju-native --no-telemetry
npx cordova build android --no-telemetry
```
