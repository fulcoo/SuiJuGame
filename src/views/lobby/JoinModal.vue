<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 overflow-y-auto">
    <div class="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 my-auto animate-pop-in">
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-lg font-bold text-slate-900 dark:text-white">加入游戏房间</h2>
        <button type="button" class="p-1.5 rounded-full text-slate-400 hover:text-slate-600" @click="closeModal">
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- Mode Tabs -->
      <div class="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 mb-4 text-xs font-medium">
        <button
          type="button"
          class="py-2 rounded-xl transition"
          :class="tab === 'nearby' ? 'bg-white dark:bg-slate-900 shadow text-emerald-600 dark:text-emerald-400' : 'text-slate-500'"
          @click="switchTab('nearby')"
        >
          附近房间
        </button>
        <button
          type="button"
          class="py-2 rounded-xl transition"
          :class="tab === 'scan' ? 'bg-white dark:bg-slate-900 shadow text-emerald-600 dark:text-emerald-400' : 'text-slate-500'"
          @click="switchTab('scan')"
        >
          扫码加入
        </button>
        <button
          type="button"
          class="py-2 rounded-xl transition"
          :class="tab === 'manual' ? 'bg-white dark:bg-slate-900 shadow text-emerald-600 dark:text-emerald-400' : 'text-slate-500'"
          @click="switchTab('manual')"
        >
          手动输入
        </button>
      </div>

      <!-- Tab 1: Nearby / Discovered -->
      <div v-if="tab === 'nearby'" class="space-y-3">
        <div class="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>正在探测局域网大厅服务...</span>
          <button type="button" class="text-emerald-600 font-medium" @click="probeCurrentAndDiscovered">刷新</button>
        </div>

        <div v-if="discoveredRooms.length === 0" class="py-8 text-center text-sm text-slate-400 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
          暂未发现开放房间，请先连接房主热点或切换「扫码/手动输入」
        </div>

        <div
          v-for="item in discoveredRooms"
          :key="`${item.host}_${item.roomId}`"
          class="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3"
        >
          <div>
            <div class="text-sm font-semibold text-slate-900 dark:text-white">
              {{ item.gameName }} · 房号 {{ item.roomId }}
            </div>
            <div class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              房主 {{ item.hostNickname }} · {{ item.currentPlayers }}/{{ item.maxPlayers }} 人 · {{ item.host }}
            </div>
          </div>
          <button
            type="button"
            class="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shrink-0"
            @click="joinWithParams(item.host, item.wsPort, item.roomId, item.inviteToken || '')"
          >
            加入
          </button>
        </div>
      </div>

      <!-- Tab 2: QR Scanner -->
      <div v-if="tab === 'scan'" class="space-y-3">
        <div class="relative aspect-square w-full max-w-[260px] mx-auto rounded-2xl overflow-hidden bg-slate-950 flex items-center justify-center">
          <video ref="videoRef" playsinline muted class="w-full h-full object-cover" />
          <canvas ref="scanCanvasRef" class="hidden" />
          <div class="absolute inset-6 border-2 border-emerald-400/80 rounded-xl pointer-events-none" />
          <p v-if="cameraError" class="absolute inset-x-4 text-center text-xs text-amber-300 bg-black/70 p-2 rounded-lg">
            {{ cameraError }}
          </p>
        </div>

        <div class="text-center">
          <label class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
            <ImageIcon class="w-4 h-4" />
            从相册选择二维码图片
            <input type="file" accept="image/*" class="hidden" @change="decodeImageFile" />
          </label>
        </div>

        <div
          v-if="scannedWifi"
          class="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs space-y-2"
        >
          <div class="font-semibold text-emerald-800 dark:text-emerald-200">
            识别到热点：{{ scannedWifi.ssid }}
          </div>
          <p class="text-emerald-700 dark:text-emerald-300">
            密码：<span class="font-mono font-bold">{{ scannedWifi.password }}</span>
          </p>
          <button
            v-if="appStore.capabilities.canAutoConnectWifi"
            type="button"
            class="w-full py-2 rounded-xl bg-emerald-600 text-white font-semibold"
            @click="connectWifiNative"
          >
            请求系统连接此 Wi-Fi 热点
          </button>
          <p v-else class="text-slate-500">请在系统 Wi-Fi 设置中连接上述热点后，再扫描房主游戏二维码。</p>
        </div>
      </div>

      <!-- Tab 3: Manual Input -->
      <div v-if="tab === 'manual'" class="space-y-3">
        <div>
          <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">房主局域网地址 (IP)</label>
          <input
            v-model="manualHost"
            type="text"
            placeholder="例如 192.168.43.1"
            class="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
          />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">房间编号</label>
            <input
              v-model="manualRoomId"
              type="text"
              placeholder="4位数字"
              class="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">WS 端口</label>
            <input
              v-model.number="manualWsPort"
              type="number"
              class="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
            />
          </div>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">邀请访问令牌</label>
          <input
            v-model="manualToken"
            type="text"
            placeholder="扫码自动填入或向房主获取"
            class="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-white"
          />
        </div>
        <button
          type="button"
          :disabled="joining"
          class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold"
          @click="joinWithParams(manualHost, manualWsPort, manualRoomId, manualToken)"
        >
          {{ joining ? '正在加入...' : '立即加入房间' }}
        </button>
      </div>

      <p v-if="localError" class="mt-3 text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-xl">
        {{ localError }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import jsQR from 'jsqr';
import { Image as ImageIcon, X } from 'lucide-vue-next';
import { useAppStore } from '@/stores/app';
import { useRoomStore } from '@/stores/room';
import { useBackHandler } from '@/utils/backButton';
import { fetchWithTimeout } from '@/utils/http';

const props = defineProps<{
  initialParams?: {
    host?: string;
    wsPort?: number;
    roomId?: string;
    token?: string;
  };
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const router = useRouter();
const appStore = useAppStore();
const roomStore = useRoomStore();

const tab = ref<'nearby' | 'scan' | 'manual'>(props.initialParams?.roomId ? 'manual' : 'nearby');
const manualHost = ref(
  props.initialParams?.host ||
    (typeof window !== 'undefined' && !appStore.capabilities.isNativeApp ? window.location.hostname : '192.168.43.1')
);
const manualWsPort = ref(props.initialParams?.wsPort || 8081);
const manualRoomId = ref(props.initialParams?.roomId || '');
const manualToken = ref(props.initialParams?.token || '');
const joining = ref(false);
const localError = ref('');

const discoveredRooms = ref<
  Array<{
    roomId: string;
    gameName: string;
    hostNickname: string;
    currentPlayers: number;
    maxPlayers: number;
    host: string;
    wsPort: number;
    inviteToken?: string;
  }>
>([]);

const videoRef = ref<HTMLVideoElement | null>(null);
const scanCanvasRef = ref<HTMLCanvasElement | null>(null);
const cameraError = ref('');
const scannedWifi = ref<{ ssid: string; password: string } | null>(null);
let mediaStream: MediaStream | null = null;
let scanTimer: number | null = null;

async function probeHost(host: string, httpPort: number) {
  try {
    const resp = await fetchWithTimeout(`http://${host}:${httpPort}/api/host-info`, 2500);
    if (!resp.ok) return;
    const data = (await resp.json()) as {
      wsPort?: number;
      rooms?: Array<{
        roomId: string;
        gameName: string;
        hostNickname: string;
        currentPlayers: number;
        maxPlayers: number;
        inviteToken?: string;
      }>;
    };
    for (const r of data.rooms ?? []) {
      const existing = discoveredRooms.value.find((x) => x.host === host && x.roomId === r.roomId);
      if (!existing) {
        discoveredRooms.value.push({
          ...r,
          host,
          wsPort: data.wsPort ?? httpPort + 1,
          inviteToken: r.inviteToken || ''
        });
      } else if (r.inviteToken && !existing.inviteToken) {
        existing.inviteToken = r.inviteToken;
      }
    }
  } catch {
    // host unreachable
  }
}

watch(
  () => roomStore.discoveredHosts,
  (hosts) => {
    if (tab.value !== 'nearby') return;
    for (const svc of hosts) {
      void probeHost(svc.host, svc.port);
    }
  },
  { deep: true }
);

async function probeCurrentAndDiscovered() {
  discoveredRooms.value = [];
  if (!appStore.capabilities.isNativeApp && typeof window !== 'undefined' && window.location.hostname) {
    await probeHost(window.location.hostname, Number(window.location.port || 8080));
  }
  await roomStore.startDiscovery();
  for (const svc of roomStore.discoveredHosts) {
    await probeHost(svc.host, svc.port);
  }
}

function switchTab(next: 'nearby' | 'scan' | 'manual') {
  tab.value = next;
  localError.value = '';
  if (next === 'scan') {
    void startCameraScan();
  } else {
    stopCamera();
  }
}

async function startCameraScan() {
  cameraError.value = '';
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraError.value = '当前环境不支持直接调用摄像头，请使用下方「从相册选择二维码图片」或手动输入。';
    return;
  }
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    if (videoRef.value) {
      videoRef.value.srcObject = mediaStream;
      await videoRef.value.play();
      scanTimer = window.setInterval(scanFrame, 320);
    }
  } catch {
    cameraError.value = '未获取到相机权限，可使用相册图片识别或手动输入房号。';
  }
}

function scanFrame() {
  const video = videoRef.value;
  const canvas = scanCanvasRef.value;
  if (!video || !canvas || video.readyState < 2) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const code = jsQR(imgData.data, imgData.width, imgData.height);
  if (code?.data) {
    handleQrPayload(code.data);
  }
}

function decodeImageFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const img = new Image();
  img.onload = () => {
    const canvas = scanCanvasRef.value;
    if (!canvas) return;
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height);
    const code = jsQR(data.data, data.width, data.height);
    if (code?.data) {
      handleQrPayload(code.data);
    } else {
      localError.value = '未能从图片中识别出有效二维码';
    }
  };
  img.src = URL.createObjectURL(file);
}

function handleQrPayload(raw: string) {
  if (raw.startsWith('WIFI:')) {
    const sMatch = raw.match(/S:([^;]*)/);
    const pMatch = raw.match(/P:([^;]*)/);
    if (sMatch) {
      scannedWifi.value = { ssid: sMatch[1], password: pMatch?.[1] ?? '' };
      stopCamera();
    }
    return;
  }

  try {
    const url = new URL(raw);
    const hashQuery = url.hash.includes('?') ? url.hash.split('?')[1] : '';
    const params = new URLSearchParams(hashQuery || url.search);
    const roomId = params.get('room') || '';
    const token = params.get('token') || '';
    const host = params.get('host') || url.hostname;
    const wsPort = Number(params.get('wsPort') || 8081);
    if (roomId && host) {
      manualHost.value = host;
      manualWsPort.value = wsPort;
      manualRoomId.value = roomId;
      manualToken.value = token;
      stopCamera();
      tab.value = 'manual';
      void joinWithParams(host, wsPort, roomId, token);
    }
  } catch {
    localError.value = `无法解析二维码内容: ${raw}`;
  }
}

async function connectWifiNative() {
  if (!scannedWifi.value) return;
  try {
    await appStore.platform.connectToWifi(scannedWifi.value.ssid, scannedWifi.value.password);
  } catch (err) {
    localError.value = err instanceof Error ? err.message : 'Wi-Fi 连接请求失败';
  }
}

function stopCamera() {
  if (scanTimer !== null) {
    window.clearInterval(scanTimer);
    scanTimer = null;
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
}

async function joinWithParams(host: string, wsPort: number, roomId: string, token: string) {
  if (!host.trim() || !roomId.trim()) {
    localError.value = '请输入有效的房主地址和房间编号';
    return;
  }
  joining.value = true;
  localError.value = '';
  try {
    await roomStore.joinRemoteRoom({
      hostAddress: host.trim(),
      wsPort,
      roomId: roomId.trim(),
      inviteToken: token.trim()
    });
    emit('close');
    await router.push(`/room/${roomId.trim()}`);
  } catch (err) {
    localError.value = err instanceof Error ? err.message : '加入房间失败';
  } finally {
    joining.value = false;
  }
}

function closeModal() {
  stopCamera();
  void roomStore.stopDiscovery();
  emit('close');
}

useBackHandler(() => {
  if (joining.value) return true;
  closeModal();
  return true;
});

onMounted(() => {
  if (tab.value === 'nearby') {
    void probeCurrentAndDiscovered();
  }
});

onBeforeUnmount(() => {
  stopCamera();
  void roomStore.stopDiscovery();
});
</script>
