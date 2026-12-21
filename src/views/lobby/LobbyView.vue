<template>
  <div class="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 safe-area-pad pb-10">
    <div class="max-w-xl mx-auto px-4 pt-2 space-y-4">
      <!-- Top Bar: Profile + Status + Settings -->
      <header class="flex items-center justify-between gap-3">
        <button
          type="button"
          class="flex items-center gap-3 text-left p-1.5 pr-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm hover:border-emerald-400 transition min-w-0"
          @click="showProfileModal = true"
        >
          <AvatarBadge :avatar-id="appStore.profile.avatar" :size="42" />
          <div class="min-w-0">
            <div class="text-sm font-bold truncate">{{ appStore.profile.nickname }}</div>
            <div class="text-[11px] text-emerald-600 dark:text-emerald-400">编辑名片</div>
          </div>
        </button>

        <div class="flex items-center gap-2 shrink-0">
          <BgmControl variant="lobby" />
          <button
            type="button"
            class="p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm text-slate-600 dark:text-slate-300"
            title="切换浅色/深色主题"
            @click="toggleTheme"
          >
            <Sun v-if="appStore.settings.theme === 'dark'" class="w-5 h-5" />
            <Moon v-else class="w-5 h-5" />
          </button>
          <button
            type="button"
            class="p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm text-slate-600 dark:text-slate-300"
            title="设置与战绩"
            @click="router.push('/settings')"
          >
            <Settings class="w-5 h-5" />
          </button>
        </div>
      </header>

      <!-- Active Host Network Banner (shown only when local host services are running) -->
      <section
        v-if="roomStore.localServicesStarted"
        class="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-3.5 shadow-sm flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="w-2.5 h-2.5 rounded-full shrink-0 bg-emerald-500 animate-pulse" />
          <div class="min-w-0">
            <div class="text-xs font-semibold truncate">
              本地局域网服务在线 ({{ roomStore.serverEndpoints?.ip }})
            </div>
            <div v-if="roomStore.hotspotState.active" class="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              临时热点: {{ roomStore.hotspotState.ssid }}
            </div>
          </div>
        </div>
        <button
          type="button"
          class="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-medium shrink-0"
          @click="releaseHostNetwork"
        >
          释放热点
        </button>
      </section>

      <!-- Primary CTAs: Create & Join -->
      <section class="grid grid-cols-2 gap-3">
        <button
          type="button"
          class="p-4 rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white text-left shadow-lg shadow-emerald-600/20 hover:brightness-105 transition flex flex-col justify-between min-h-[112px]"
          @click="openCreate('guandan')"
        >
          <div class="w-9 h-9 rounded-2xl bg-white/20 flex items-center justify-center">
            <PlusCircle class="w-5 h-5" />
          </div>
          <div class="mt-3">
            <div class="text-base font-bold">创建房间</div>
            <div class="text-[11px] text-emerald-100 mt-0.5">
              {{ appStore.capabilities.canHostServer ? '多人联机 / 单人练习' : '单人 AI 练习' }}
            </div>
          </div>
        </button>

        <button
          type="button"
          class="p-4 rounded-3xl bg-gradient-to-br from-amber-500 to-orange-600 text-white text-left shadow-lg shadow-amber-500/20 hover:brightness-105 transition flex flex-col justify-between min-h-[112px]"
          @click="showJoinModal = true"
        >
          <div class="w-9 h-9 rounded-2xl bg-white/20 flex items-center justify-center">
            <QrCode class="w-5 h-5" />
          </div>
          <div class="mt-3">
            <div class="text-base font-bold">加入房间</div>
            <div class="text-[11px] text-amber-50 mt-0.5">附近房间 / 扫码 / 输房号</div>
          </div>
        </button>
      </section>

      <!-- Modular Game List (2-Column Half-Width Cards) -->
      <section class="space-y-2.5">
        <div class="flex items-center justify-between px-1">
          <h2 class="text-sm font-bold text-slate-800 dark:text-slate-200">游戏列表</h2>
          <span class="text-[11px] text-slate-400">当前收录 {{ games.length }} 款</span>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <button
            v-for="game in games"
            :key="game.id"
            type="button"
            :data-game="game.id"
            class="relative overflow-hidden rounded-3xl bg-gradient-to-br text-white text-left p-3.5 min-h-[142px] shadow-md hover:brightness-105 active:scale-[0.98] transition flex flex-col justify-between"
            :class="game.coverGradient"
            @click="openCreate(game.id)"
          >
            <GameCardArtwork :game-id="game.id" />

            <div class="relative z-10 flex items-center justify-between gap-1.5">
              <span class="px-2 py-0.5 rounded-full bg-white/20 backdrop-blur-sm text-[10px] font-semibold">
                {{ game.badgeText }}
              </span>
              <span class="text-[10px] font-semibold text-white/90 shrink-0">
                {{ game.supportsAiFill ? 1 : game.minPlayers }}~{{ game.maxPlayers }}人
              </span>
            </div>

            <div class="relative z-10 mt-5">
              <div class="text-lg font-black tracking-wide leading-tight">{{ game.name }}</div>
              <p class="text-[11px] text-white/85 mt-1 line-clamp-2 leading-snug">{{ game.subtitle }}</p>
            </div>
          </button>
        </div>
      </section>

      <!-- Android Web Offline APK Banner (When opened in Android Browser from Host) -->
      <section
        v-if="webHostApkInfo?.canDistributeApk && !appStore.capabilities.isIosBrowser && !appStore.capabilities.isNativeApp"
        class="rounded-3xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-4 flex items-center justify-between gap-3"
      >
        <div>
          <h3 class="text-sm font-bold text-emerald-900 dark:text-emerald-200">离线安装「随聚游戏」安卓 APP</h3>
          <p class="text-xs text-emerald-700 dark:text-emerald-300 mt-0.5">
            v{{ webHostApkInfo.apkVersionName }} · {{ formatSize(webHostApkInfo.apkSizeBytes) }} · 直接从房主手机零流量下载
          </p>
        </div>
        <a
          :href="webHostApkInfo.apkDownloadUrl"
          class="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold shrink-0"
        >
          下载安装
        </a>
      </section>

      <!-- Nearby / Recent Rooms -->
      <section v-if="appStore.recentRooms.length > 0" class="space-y-2">
        <h2 class="text-sm font-bold text-slate-800 dark:text-slate-200 px-1">最近加入的房间</h2>
        <div class="space-y-2">
          <div
            v-for="r in appStore.recentRooms.slice(0, 3)"
            :key="`${r.roomId}_${r.hostAddress}`"
            class="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2"
          >
            <div class="min-w-0">
              <div class="text-xs font-semibold truncate">{{ r.gameName }} · 房号 {{ r.roomId }}</div>
              <div class="text-[11px] text-slate-400 truncate">房主 {{ r.hostNickname }} · {{ r.hostAddress }}</div>
            </div>
            <button
              type="button"
              class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium text-emerald-600 dark:text-emerald-400 shrink-0"
              @click="quickJoinRecent(r)"
            >
              重新进入
            </button>
          </div>
        </div>
      </section>
    </div>

    <!-- Modals -->
    <ProfileModal
      v-if="showProfileModal || (appStore.initialized && !appStore.settings.onboardingDone && !showJoinModal)"
      :is-onboarding="!appStore.settings.onboardingDone"
      @close="showProfileModal = false"
    />

    <CreateRoomModal
      v-if="createTargetGame"
      :game-id="createTargetGame"
      :initial-mode="createInitialMode"
      @close="createTargetGame = null"
    />

    <JoinModal
      v-if="showJoinModal"
      :initial-params="joinParams"
      @close="showJoinModal = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Moon, PlusCircle, QrCode, Settings, Sun } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import BgmControl from '@/components/BgmControl.vue';
import GameCardArtwork from '@/components/GameCardArtwork.vue';
import ProfileModal from '@/components/ProfileModal.vue';
import { gameRegistry } from '@/games/registry';
import { useAppStore } from '@/stores/app';
import { useRoomStore, type HostNetworkMode } from '@/stores/room';
import { fetchWithTimeout } from '@/utils/http';
import CreateRoomModal from './CreateRoomModal.vue';
import JoinModal from './JoinModal.vue';

const route = useRoute();
const router = useRouter();
const appStore = useAppStore();
const roomStore = useRoomStore();

const games = computed(() => gameRegistry.list());
const showProfileModal = ref(false);
const createTargetGame = ref<string | null>(null);
const createInitialMode = ref<HostNetworkMode | undefined>(undefined);
const showJoinModal = ref(false);

const joinParams = ref<{ host?: string; wsPort?: number; roomId?: string; token?: string }>({});
const webHostApkInfo = ref<{
  canDistributeApk: boolean;
  apkDownloadUrl: string;
  apkVersionName: string;
  apkSizeBytes: number;
} | null>(null);

function openCreate(gameId: string, mode?: HostNetworkMode) {
  createInitialMode.value = mode;
  createTargetGame.value = gameId;
}

async function toggleTheme() {
  await appStore.updateSettings({
    theme: appStore.settings.theme === 'dark' ? 'light' : 'dark'
  });
}

async function releaseHostNetwork() {
  await roomStore.leaveRoomCleanup(true);
}

function quickJoinRecent(r: { hostAddress: string; wsUrl: string; roomId: string; inviteToken?: string }) {
  const portMatch = r.wsUrl.match(/:(\d+)/);
  joinParams.value = {
    host: r.hostAddress,
    wsPort: portMatch ? Number(portMatch[1]) : 8081,
    roomId: r.roomId,
    token: r.inviteToken || ''
  };
  showJoinModal.value = true;
}

function formatSize(bytes: number): string {
  if (!bytes) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function applyJoinQuery() {
  const q = route.query;
  if (!q.room) return;
  if (!appStore.settings.onboardingDone) {
    await appStore.updateSettings({ onboardingDone: true });
  }
  const pageHost =
    typeof window !== 'undefined' && !appStore.capabilities.isNativeApp ? window.location.hostname : '';
  const queryHost = q.host ? String(q.host) : '';
  // The browser loaded the page directly from the room server. Its address
  // also works when the host switches interfaces or tests via loopback.
  const preferredHost = pageHost || queryHost;
  joinParams.value = {
    roomId: String(q.room),
    token: q.token ? String(q.token) : '',
    host: preferredHost,
    wsPort: q.wsPort ? Number(q.wsPort) : 8081
  };
  showJoinModal.value = true;
}

watch(
  () => route.query,
  () => {
    void applyJoinQuery();
  }
);

onMounted(async () => {
  await appStore.init();

  // Check URL join query parameters (e.g. from scanning QR code or opening copied link)
  await applyJoinQuery();

  // If running in Web mode from a host server, probe /api/host-info for offline APK card
  if (!appStore.capabilities.isNativeApp && !appStore.capabilities.isIosBrowser) {
    try {
      const resp = await fetchWithTimeout('/api/host-info', 2000);
      if (resp.ok) {
        const info = (await resp.json()) as {
          canDistributeApk?: boolean;
          apkDownloadUrl?: string;
          apkDownloadPath?: string;
          apkPort?: number;
          apkVersionName?: string;
          apkSizeBytes?: number;
        };
        if (info.canDistributeApk) {
          const url =
            info.apkDownloadUrl ||
            (info.apkDownloadPath
              ? `http://${window.location.hostname}:${info.apkPort || 8082}${info.apkDownloadPath}`
              : '');
          if (url) {
            webHostApkInfo.value = {
              canDistributeApk: true,
              apkDownloadUrl: url,
              apkVersionName: info.apkVersionName || '1.0.0',
              apkSizeBytes: info.apkSizeBytes || 0
            };
          }
        }
      }
    } catch {
      // ignore when running standalone vite dev/preview
    }
  }
});
</script>
