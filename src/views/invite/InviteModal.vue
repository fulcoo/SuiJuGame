<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
    <div class="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 my-auto animate-pop-in max-h-[90vh] overflow-y-auto">
      <div class="flex items-center justify-between mb-4">
        <div>
          <h2 class="text-lg font-bold text-slate-900 dark:text-white">邀请好友加入 · {{ gameName }}</h2>
          <p class="text-xs text-slate-500 dark:text-slate-400">
            房间号 <span class="font-mono font-semibold text-emerald-600 dark:text-emerald-400">{{ room?.roomId }}</span>
            · 在线 {{ onlineCount }}/{{ room?.maxPlayers ?? 4 }} 人
          </p>
        </div>
        <button
          type="button"
          class="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white"
          @click="$emit('close')"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- Hotspot + Game Dual QR Codes -->
      <div v-if="roomStore.localServicesStarted" class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
        <!-- QR 1: Wi-Fi Hotspot -->
        <div
          v-if="roomStore.hotspotState.active && roomStore.hotspotState.ssid"
          class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 p-3 flex flex-col items-center"
        >
          <span class="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-2">
            ① 第一步：扫码连接临时热点
          </span>
          <QrCodeBox :value="wifiQrValue" :size="144" />
          <div class="w-full mt-2 space-y-1 text-xs">
            <div class="flex items-center justify-between gap-1 bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
              <span class="text-slate-500 shrink-0">名称</span>
              <span class="font-mono font-medium text-slate-800 dark:text-slate-100 truncate">{{ roomStore.hotspotState.ssid }}</span>
              <button type="button" class="text-emerald-600 text-[11px] shrink-0" @click="copyText(roomStore.hotspotState.ssid)">复制</button>
            </div>
            <div class="flex items-center justify-between gap-1 bg-white dark:bg-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
              <span class="text-slate-500 shrink-0">密码</span>
              <span class="font-mono font-medium text-slate-800 dark:text-slate-100 truncate">{{ roomStore.hotspotState.password }}</span>
              <button type="button" class="text-emerald-600 text-[11px] shrink-0" @click="copyText(roomStore.hotspotState.password)">复制</button>
            </div>
          </div>
        </div>

        <!-- QR 2: Room Entry URL -->
        <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 p-3 flex flex-col items-center">
          <span class="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-2">
            {{ roomStore.hotspotState.active ? '② 第二步：扫码进入游戏大厅' : '扫码加入游戏房间' }}
          </span>
          <QrCodeBox :value="roomJoinUrl" :size="144" />
          <p class="mt-2 text-[11px] text-slate-500 dark:text-slate-400 text-center break-all">
            {{ roomJoinUrl }}
          </p>
          <button
            type="button"
            class="mt-1.5 px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100"
            @click="copyText(roomJoinUrl)"
          >
            {{ copiedTip || '复制房间链接' }}
          </button>
          <div
            v-if="(endpoints?.availableIps?.length ?? 0) > 1"
            class="mt-2 w-full flex flex-wrap items-center justify-center gap-1"
          >
            <span class="text-[10px] text-slate-400">切换局域网 IP:</span>
            <button
              v-for="candIp in endpoints?.availableIps"
              :key="candIp"
              type="button"
              class="px-1.5 py-0.5 rounded text-[10px] font-mono border"
              :class="
                candIp === endpoints?.ip
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              "
              @click="roomStore.selectHostIp(candIp)"
            >
              {{ candIp }}
            </button>
          </div>
          <p class="mt-2 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            电脑可直接打开 <strong class="select-text">{{ endpoints?.httpUrl }}</strong>，点击「加入房间」→「附近房间」。请让代理直连该 IP，并保持房主游戏在前台或画中画中。
          </p>
          <button type="button" class="mt-2 text-xs font-medium text-emerald-600" :disabled="checking" @click="checkServers">
            {{ checking ? '检测中…' : '检测本机房间服务' }}
          </button>
          <p v-if="checkResult" role="status" class="mt-1 text-[11px] leading-relaxed">{{ checkResult }}</p>
        </div>
      </div>

      <!-- Connected Players -->
      <div class="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 mb-4">
        <div class="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">当前房间玩家状态</div>
        <div class="grid grid-cols-2 gap-2">
          <div
            v-for="seat in room?.seats ?? []"
            :key="seat.seatIndex"
            class="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60"
          >
            <AvatarBadge :avatar-id="seat.avatar" :size="28" />
            <div class="min-w-0 flex-1">
              <div class="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                {{ seat.playerId ? seat.nickname : `空位 ${seat.seatIndex + 1}` }}
              </div>
              <div class="text-[10px]" :class="seat.online ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'">
                {{ seat.playerId ? (seat.isAi ? 'AI 托管' : seat.online ? '在线' : '离线') : '等待加入' }}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Android APK Offline Distribution Card (Hidden on iOS Browsers) -->
      <div
        v-if="!appStore.capabilities.isIosBrowser"
        class="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 mb-4"
      >
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="text-sm font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
              <Smartphone class="w-4 h-4" />
              安卓 APP 离线安装包分发
            </h3>
            <p v-if="endpoints?.canDistributeApk" class="text-xs text-emerald-700 dark:text-emerald-300 mt-1">
              版本 v{{ endpoints.apkVersionName }} · 大小 {{ formatSize(endpoints.apkSizeBytes || 0) }}
              <br />
              未安装 APP 的安卓朋友连上热点后，打开浏览器访问大厅即可零流量下载安装。
            </p>
            <p v-else-if="endpoints?.apkUnavailableReason" class="text-xs text-amber-700 dark:text-amber-300 mt-1">
              {{ endpoints.apkUnavailableReason }}
            </p>
            <p v-else class="text-xs text-emerald-700 dark:text-emerald-300 mt-1">
              连接房主热点后，使用手机浏览器打开房主地址即可直接游玩，安卓设备可下载完整安装包。
            </p>
          </div>
          <a
            v-if="endpoints?.canDistributeApk && endpoints.apkDownloadUrl"
            :href="endpoints.apkDownloadUrl"
            target="_blank"
            rel="noopener"
            class="shrink-0 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
          >
            下载 APK
          </a>
        </div>
      </div>

      <button
        type="button"
        class="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-semibold"
        @click="$emit('close')"
      >
        关闭邀请页
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { WebSocketClientTransport } from '@/network/transport/WebSocketClientTransport';
import { fetchWithTimeout } from '@/utils/http';
import { Smartphone, X } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import QrCodeBox from '@/components/QrCodeBox.vue';
import { useAppStore } from '@/stores/app';
import { useRoomStore } from '@/stores/room';
import { useBackHandler } from '@/utils/backButton';

const emit = defineEmits<{
  (e: 'close'): void;
}>();

useBackHandler(() => {
  emit('close');
  return true;
});

const appStore = useAppStore();
const roomStore = useRoomStore();
const copiedTip = ref('');

const room = computed(() => roomStore.room);
const endpoints = computed(() => roomStore.serverEndpoints);
const checking = ref(false);
const checkResult = ref('');
watch(endpoints, () => { checkResult.value = ''; });

async function checkServers() {
  const ep = endpoints.value;
  if (!ep || checking.value) return;
  checking.value = true;
  checkResult.value = '';
  const socket = new WebSocketClientTransport(ep.wsUrl);
  const [http, ws] = await Promise.allSettled([
    fetchWithTimeout(ep.httpUrl + '/api/health', 3500).then(async response =>
      response.ok && (await response.json()).ok === true),
    socket.connect()
  ]);
  socket.disconnect();
  checking.value = false;
  if (ep !== endpoints.value) return;
  const httpOk = http.status === 'fulfilled' && http.value;
  const wsOk = ws.status === 'fulfilled';
  checkResult.value = httpOk && wsOk
    ? '本机 HTTP 和 WebSocket 均正常。若电脑仍打不开，请核对网络、代理和路由器设备隔离设置。'
    : `本机 HTTP ${ep.httpPort} ${httpOk ? '正常' : '失败'}，WebSocket ${ep.wsPort} ${wsOk ? '正常' : '失败'}。请确认 IP 或重新建房。`;
}
const gameName = computed(() => room.value?.gameName ?? '掼蛋');
const onlineCount = computed(() => (room.value?.seats ?? []).filter((s) => s.playerId && s.online).length);

const wifiQrValue = computed(() => {
  const ssid = roomStore.hotspotState.ssid;
  const pwd = roomStore.hotspotState.password;
  if (!ssid) return '';
  return `WIFI:T:WPA;S:${ssid};P:${pwd};;`;
});

const roomJoinUrl = computed(() => {
  const ep = endpoints.value;
  if (!ep || !room.value) return '';
  return `${ep.httpUrl}/#/join?room=${encodeURIComponent(room.value.roomId)}&token=${encodeURIComponent(
    roomStore.inviteToken
  )}&host=${encodeURIComponent(ep.ip)}&wsPort=${ep.wsPort}`;
});

function formatSize(bytes: number): string {
  if (!bytes) return '未知';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function copyText(text: string) {
  if (!text) return;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      copiedTip.value = '已复制!';
      setTimeout(() => (copiedTip.value = ''), 1800);
      return;
    }
  } catch {
    // Fallback below for non-HTTPS contexts (e.g., local HTTP or WebView)
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    if (ok) {
      copiedTip.value = '已复制!';
      setTimeout(() => (copiedTip.value = ''), 1800);
      return;
    }
  } catch {
    // ignore
  }
  copiedTip.value = '请长按手动复制';
}
</script>
