<template>
  <div class="inline-flex">
    <button
      type="button"
      data-bgm-trigger
      aria-label="背景音乐"
      :title="`背景音乐：${appStore.settings.bgmEnabled ? currentTrack.name : '已关闭'}`"
      class="relative inline-flex items-center justify-center transition active:scale-95"
      :class="triggerClass"
      @click="open = true"
    >
      <Music v-if="appStore.settings.bgmEnabled" :class="iconClass" />
      <VolumeX v-else :class="iconClass" class="opacity-65" />
      <span
        v-if="appStore.settings.bgmEnabled"
        class="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]"
      />
    </button>

    <!-- Inline overlay (no Teleport so CSS-rotated landscape containers rotate it automatically) -->
    <div
      v-if="open"
      class="fixed inset-0 z-[55] flex items-center justify-center bg-black/60 backdrop-blur-sm p-3"
      @click.self="open = false"
    >
      <section
        data-bgm-panel
        role="dialog"
        aria-modal="true"
        aria-label="背景音乐设置"
        class="w-full max-w-sm max-h-[86%] flex flex-col rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-pop-in"
      >
        <header class="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 min-w-0">
            <div class="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Music class="w-4 h-4" />
            </div>
            <div class="min-w-0">
              <h2 class="text-sm font-bold leading-tight">背景音乐</h2>
              <p class="text-[11px] text-slate-400 truncate">
                {{ appStore.settings.bgmEnabled ? `当前：${currentTrack.name}` : '已静音' }}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="关闭音乐面板"
            class="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
            @click="open = false"
          >
            <X class="w-4 h-4" />
          </button>
        </header>

        <div class="flex-1 overflow-y-auto p-3.5 space-y-3">
          <!-- Toggles -->
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              class="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border text-xs font-semibold transition"
              :class="
                appStore.settings.bgmEnabled
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400'
              "
              @click="toggleBgm"
            >
              <span class="flex items-center gap-1.5">
                <Music class="w-3.5 h-3.5" />
                背景音乐
              </span>
              <span class="text-[10px] font-bold">{{ appStore.settings.bgmEnabled ? '开' : '关' }}</span>
            </button>

            <button
              type="button"
              class="flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl border text-xs font-semibold transition"
              :class="
                appStore.settings.sfxEnabled
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400'
              "
              @click="toggleSfx"
            >
              <span class="flex items-center gap-1.5">
                <Volume2 v-if="appStore.settings.sfxEnabled" class="w-3.5 h-3.5" />
                <VolumeX v-else class="w-3.5 h-3.5" />
                游戏音效
              </span>
              <span class="text-[10px] font-bold">{{ appStore.settings.sfxEnabled ? '开' : '关' }}</span>
            </button>
          </div>

          <!-- Track List Header + Next Button -->
          <div class="flex items-center justify-between pt-0.5">
            <span class="text-xs font-bold text-slate-600 dark:text-slate-300">选择曲目</span>
            <button
              type="button"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition active:scale-95"
              @click="appStore.cycleBgmTrack()"
            >
              <SkipForward class="w-3.5 h-3.5" />
              切换下一首
            </button>
          </div>

          <!-- Track Cards -->
          <div class="space-y-1.5">
            <button
              v-for="track in BGM_TRACKS"
              :key="track.id"
              type="button"
              :data-bgm-track="track.id"
              class="w-full p-2.5 rounded-2xl border text-left transition flex items-center justify-between gap-2"
              :class="
                appStore.settings.bgmTrack === track.id
                  ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 shadow-sm'
                  : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800/70'
              "
              @click="selectTrack(track.id)"
            >
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="text-xs font-bold text-slate-900 dark:text-white">{{ track.name }}</span>
                  <span class="px-1.5 py-0.5 rounded-md bg-black/5 dark:bg-white/10 text-[10px] font-medium text-slate-500 dark:text-slate-300">
                    {{ track.style }}
                  </span>
                </div>
              </div>

              <span
                v-if="appStore.settings.bgmTrack === track.id"
                class="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold"
                :class="
                  appStore.settings.bgmEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                "
              >
                {{ appStore.settings.bgmEnabled ? '播放中' : '已选' }}
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Music, SkipForward, Volume2, VolumeX, X } from 'lucide-vue-next';
import { useAppStore } from '@/stores/app';
import { useBackHandler } from '@/utils/backButton';
import { BGM_TRACKS, type BgmTrackId } from '@/utils/sound';

const props = withDefaults(
  defineProps<{
    variant?: 'lobby' | 'dark-table' | 'light-table' | 'flight';
    compact?: boolean;
  }>(),
  {
    variant: 'dark-table',
    compact: false
  }
);

const appStore = useAppStore();
const open = ref(false);

const currentTrack = computed(
  () => BGM_TRACKS.find((t) => t.id === appStore.settings.bgmTrack) ?? BGM_TRACKS[0]
);

const triggerClass = computed(() => {
  switch (props.variant) {
    case 'lobby':
      return 'p-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm text-slate-600 dark:text-slate-300 hover:border-emerald-400';
    case 'light-table':
      return 'w-9 h-9 rounded-xl bg-white/65 border border-amber-900/15 backdrop-blur-md text-current';
    case 'flight':
      return 'p-2 rounded-full bg-white/70 text-[#226493] hover:bg-white/90';
    case 'dark-table':
    default:
      return props.compact
        ? 'p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white'
        : 'p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white';
  }
});

const iconClass = computed(() => {
  if (props.variant === 'lobby' || props.variant === 'flight') return 'w-5 h-5';
  if (props.variant === 'light-table') return 'w-4 h-4';
  return 'w-3.5 h-3.5';
});

async function toggleBgm() {
  await appStore.updateSettings({ bgmEnabled: !appStore.settings.bgmEnabled });
}

async function toggleSfx() {
  await appStore.updateSettings({ sfxEnabled: !appStore.settings.sfxEnabled });
}

async function selectTrack(trackId: BgmTrackId) {
  await appStore.updateSettings({ bgmTrack: trackId, bgmEnabled: true });
}

useBackHandler(() => {
  if (!open.value) return false;
  open.value = false;
  return true;
});
</script>
