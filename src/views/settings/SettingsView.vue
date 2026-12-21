<template>
  <div class="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 safe-area-pad pb-10">
    <div class="max-w-xl mx-auto px-4 pt-2 space-y-5">
      <header class="flex items-center justify-between">
        <button
          type="button"
          class="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium flex items-center gap-1"
          @click="router.push('/')"
        >
          <ArrowLeft class="w-4 h-4" />
          返回大厅
        </button>
        <h1 class="text-base font-bold">设置与战绩</h1>
        <div class="w-16" />
      </header>

      <!-- Profile Card -->
      <section class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
        <div class="flex items-center gap-3">
          <AvatarBadge :avatar-id="appStore.profile.avatar" :size="48" />
          <div>
            <div class="text-sm font-bold">{{ appStore.profile.nickname }}</div>
            <div class="text-[11px] font-mono text-slate-400">ID: {{ appStore.profile.playerId }}</div>
          </div>
        </div>
        <button
          type="button"
          class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-medium"
          @click="showProfile = true"
        >
          修改
        </button>
      </section>

      <!-- Preferences -->
      <section class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
        <div class="p-4 flex items-center justify-between">
          <div>
            <div class="text-sm font-medium">深色主题</div>
            <div class="text-xs text-slate-400">夜间聚会更护眼</div>
          </div>
          <input
            type="checkbox"
            class="w-4 h-4 accent-emerald-600"
            :checked="appStore.settings.theme === 'dark'"
            @change="appStore.updateSettings({ theme: ($event.target as HTMLInputElement).checked ? 'dark' : 'light' })"
          />
        </div>
        <div class="p-4 flex items-center justify-between">
          <div>
            <div class="text-sm font-medium">游戏音效</div>
            <div class="text-xs text-slate-400">出牌、胜利与回合提示音</div>
          </div>
          <input
            type="checkbox"
            class="w-4 h-4 accent-emerald-600"
            :checked="appStore.settings.sfxEnabled"
            @change="appStore.updateSettings({ sfxEnabled: ($event.target as HTMLInputElement).checked })"
          />
        </div>
        <div class="p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="text-sm font-medium">背景音乐</div>
              <div class="text-xs text-slate-400">
                {{ appStore.settings.bgmEnabled ? `当前：${currentBgmTrack.name}` : '已关闭' }}
              </div>
            </div>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition active:scale-95"
                @click="appStore.cycleBgmTrack()"
              >
                下一首
              </button>
              <input
                type="checkbox"
                class="w-4 h-4 accent-emerald-600"
                aria-label="背景音乐开关"
                :checked="appStore.settings.bgmEnabled"
                @change="appStore.updateSettings({ bgmEnabled: ($event.target as HTMLInputElement).checked })"
              />
            </div>
          </div>

          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="track in BGM_TRACKS"
              :key="track.id"
              type="button"
              :data-settings-bgm-track="track.id"
              class="px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition"
              :class="
                appStore.settings.bgmTrack === track.id
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300'
              "
              @click="appStore.updateSettings({ bgmTrack: track.id, bgmEnabled: true })"
            >
              {{ track.name }}
            </button>
          </div>
        </div>
        <div class="p-4 flex items-center justify-between">
          <div>
            <div class="text-sm font-medium">震动反馈</div>
            <div class="text-xs text-slate-400">关键操作与回合提醒震动</div>
          </div>
          <input
            type="checkbox"
            class="w-4 h-4 accent-emerald-600"
            :checked="appStore.settings.vibrateEnabled"
            @change="appStore.updateSettings({ vibrateEnabled: ($event.target as HTMLInputElement).checked })"
          />
        </div>
        <div class="p-4 flex items-center justify-between">
          <div>
            <div class="text-sm font-medium">减少动画</div>
            <div class="text-xs text-slate-400">减少界面动效</div>
          </div>
          <input
            type="checkbox"
            class="w-4 h-4 accent-emerald-600"
            :checked="appStore.settings.reducedMotion"
            @change="appStore.updateSettings({ reducedMotion: ($event.target as HTMLInputElement).checked })"
          />
        </div>
      </section>

      <button
        v-if="!appStore.capabilities.isIosBrowser"
        type="button"
        class="w-full p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-3 text-left"
        @click="showShareHelp = true"
      >
        <Share2 class="w-5 h-5 shrink-0 text-amber-500" />
        <span>
          <span class="block text-sm font-medium">离线分享 APP</span>
          <span class="block text-xs text-slate-400">分享安装包给好友</span>
        </span>
      </button>

      <!-- Stats -->
      <section class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <h2 class="text-sm font-bold">本地战绩统计</h2>
        <div class="grid grid-cols-4 gap-2 text-center">
          <div class="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <div class="text-lg font-black text-emerald-600">{{ appStore.stats.totalGames }}</div>
            <div class="text-[11px] text-slate-400">总局数</div>
          </div>
          <div class="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <div class="text-lg font-black text-amber-500">{{ appStore.stats.wins }}</div>
            <div class="text-[11px] text-slate-400">胜场</div>
          </div>
          <div class="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <div class="text-lg font-black text-sky-500">{{ appStore.stats.firstPlaceCount }}</div>
            <div class="text-[11px] text-slate-400">头游次数</div>
          </div>
          <div class="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
            <div class="text-lg font-black text-rose-500">{{ appStore.stats.doubleWinCount }}</div>
            <div class="text-[11px] text-slate-400">双上次数</div>
          </div>
        </div>
      </section>

      <!-- History -->
      <section class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
        <h2 class="text-sm font-bold">历史游戏记录</h2>
        <div v-if="appStore.matchHistory.length === 0" class="text-xs text-slate-400 py-4 text-center">
          暂无对局记录，完成一局后将自动保存于本地
        </div>
        <div
          v-for="item in appStore.matchHistory"
          :key="item.id"
          class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-2"
        >
          <div class="min-w-0">
            <div class="text-xs font-semibold truncate">{{ item.gameName }} · {{ item.winnerSummary }}</div>
            <div class="text-[11px] text-slate-400 mt-0.5">
              房号 {{ item.roomId }} · {{ new Date(item.timestamp).toLocaleString() }}
            </div>
          </div>
          <span
            class="px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0"
            :class="item.myResult === 'win' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'"
          >
            {{ item.myResult === 'win' ? '胜' : '负' }}
          </span>
        </div>
      </section>

      <!-- About -->
      <section class="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500 dark:text-slate-400">
        <div class="font-semibold text-slate-700 dark:text-slate-200">随聚游戏 v{{ appStore.appVersion }}</div>
      </section>
    </div>

    <ProfileModal v-if="showProfile" @close="showProfile = false" />

    <div
      v-if="showShareHelp"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      @click.self="showShareHelp = false"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-help-title"
        class="bg-white dark:bg-slate-900 rounded-3xl p-5 max-w-md w-full space-y-3 border border-slate-200 dark:border-slate-800"
      >
        <h2 id="share-help-title" class="text-base font-bold">离线分享安卓 APP 给朋友</h2>
        <ol class="text-xs text-slate-600 dark:text-slate-300 space-y-2 list-decimal pl-4">
          <li>由一台已安装本 APP 的安卓手机点击「创建房间」并开启独立临时热点。</li>
          <li>朋友连接该临时热点并用手机浏览器打开邀请页二维码。</li>
          <li>若朋友使用安卓手机，网页上会显示「离线安装安卓 APP」按钮，可直接零流量下载完整 APK 安装包并由系统安装器安装。</li>
          <li>若朋友使用苹果手机（iPhone/iPad），直接在 Safari 浏览器内即可完整游玩，无需安装任何软件。</li>
        </ol>
        <button
          type="button"
          class="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
          @click="showShareHelp = false"
        >
          我知道了
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, Share2 } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import ProfileModal from '@/components/ProfileModal.vue';
import { useAppStore } from '@/stores/app';
import { useBackHandler } from '@/utils/backButton';
import { BGM_TRACKS } from '@/utils/sound';

const router = useRouter();
const appStore = useAppStore();
const showProfile = ref(false);
const showShareHelp = ref(false);
const currentBgmTrack = computed(
  () => BGM_TRACKS.find((t) => t.id === appStore.settings.bgmTrack) ?? BGM_TRACKS[0]
);

useBackHandler(() => {
  if (showShareHelp.value) {
    showShareHelp.value = false;
    return true;
  }
  if (showProfile.value) {
    showProfile.value = false;
    return true;
  }
  void router.replace('/');
  return true;
});
</script>
