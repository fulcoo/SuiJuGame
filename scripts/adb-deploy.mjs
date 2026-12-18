import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const rootDir = process.cwd();
const isWin = process.platform === 'win32';
const shouldBuild = process.argv.includes('--build');

const apkCandidates = [
  path.join(rootDir, 'platforms', 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'),
  path.join(rootDir, 'release', 'SuiJuGame-v1.0.0-lan-fix-debug.apk'),
  path.join(rootDir, 'release', 'SuiJuGame-v1.0.0-universal-debug.apk')
];

function findCachedGradleBin() {
  const distsDir = path.join(os.homedir(), '.gradle', 'wrapper', 'dists');
  if (!fs.existsSync(distsDir)) return null;
  const dirs = fs.readdirSync(distsDir).filter((d) => d.startsWith('gradle-8.14'));
  for (const d of dirs) {
    const sub = path.join(distsDir, d);
    for (const hashDir of fs.readdirSync(sub)) {
      const binDir = path.join(sub, hashDir, d.replace(/-bin$|-all$/, ''), 'bin');
      const exe = path.join(binDir, isWin ? 'gradle.bat' : 'gradle');
      if (fs.existsSync(exe)) return binDir;
    }
  }
  return null;
}

function buildEnvWithGradle() {
  const env = { ...process.env };
  const sep = isWin ? ';' : ':';
  const pathKey = Object.keys(env).find((k) => k.toLowerCase() === 'path') ?? 'PATH';
  const currentPath = env[pathKey] ?? '';
  const extraDirs = [];

  const nodeBin = path.dirname(process.execPath);
  if (nodeBin) extraDirs.push(nodeBin);

  const gradleBin = findCachedGradleBin();
  if (gradleBin) extraDirs.push(gradleBin);

  if (extraDirs.length > 0) {
    env[pathKey] = `${extraDirs.join(sep)}${currentPath ? `${sep}${currentPath}` : ''}`;
  }
  return env;
}

function runStep(cmd, args, env = process.env) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: isWin,
    env
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function findAdb() {
  const sdkHome = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT;
  if (sdkHome) {
    const candidate = path.join(sdkHome, 'platform-tools', isWin ? 'adb.exe' : 'adb');
    if (fs.existsSync(candidate)) return candidate;
  }
  if (isWin) {
    const defaultSdk = path.join(os.homedir(), 'AppData', 'Local', 'Android', 'Sdk', 'platform-tools', 'adb.exe');
    if (fs.existsSync(defaultSdk)) return defaultSdk;
  }
  return 'adb';
}

function getConnectedDevices(adbPath) {
  const res = spawnSync(adbPath, ['devices'], { encoding: 'utf8' });
  if (res.error) {
    console.error(`\n[ADB 错误] 无法执行 "${adbPath}": ${res.error.message}`);
    process.exit(1);
  }
  const lines = (res.stdout || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('List of devices'));
  return lines
    .map((line) => {
      const [serial, state] = line.split(/\s+/);
      return { serial, state };
    })
    .filter((d) => d.state === 'device');
}

if (shouldBuild) {
  const env = buildEnvWithGradle();
  runStep('npm', ['run', 'build'], env);
  runStep('npx', ['cordova', 'prepare', 'android', '--no-telemetry'], env);
  runStep('npx', ['cordova', 'build', 'android', '--no-telemetry'], env);
}

const apkPath = apkCandidates.find((p) => fs.existsSync(p));
if (!apkPath) {
  console.error('\n[错误] 未找到可用的 APK 文件，请先执行构建（npm run cordova:build）。');
  process.exit(1);
}

const adbPath = findAdb();
const devices = getConnectedDevices(adbPath);
if (devices.length === 0) {
  console.error('\n[未检测到已连接的安卓手机]');
  console.error('请通过 USB 连接手机并开启「开发者选项 -> USB 调试」，或在弹窗中点击「允许 USB 调试」。');
  console.error(`已生成的 APK 路径：${apkPath}`);
  process.exit(1);
}

const target = devices[0];
console.log(`\n检测到设备 ${target.serial}，正在安装 ${path.basename(apkPath)}...`);
runStep(adbPath, ['-s', target.serial, 'install', '-r', '-d', apkPath]);

console.log('\n正在手机上启动「随聚游戏」(com.suiju.game)...');
runStep(adbPath, ['-s', target.serial, 'shell', 'monkey', '-p', 'com.suiju.game', '-c', 'android.intent.category.LAUNCHER', '1']);
console.log('\n安装并启动完成！');
