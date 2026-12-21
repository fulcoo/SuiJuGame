<template>
  <div
    data-turn-alert
    :data-turn-active="active ? 'true' : 'false'"
    class="pointer-events-none absolute inset-0 z-[35] overflow-hidden"
    aria-hidden="true"
  >
    <!-- Persistent breathing edge glow while it is my turn -->
    <div
      v-if="active"
      class="absolute inset-0 turn-edge-glow"
      :class="`accent-${accent}`"
    />

    <!-- Animated top shimmer accent bar while active -->
    <div
      v-if="active"
      class="absolute top-0 inset-x-0 h-[3px] turn-top-bar"
      :class="`bar-${accent}`"
    />

    <!-- Transient pop-in banner on turn entry -->
    <Transition name="turn-banner">
      <div
        v-if="active && bannerVisible"
        class="absolute top-12 sm:top-14 inset-x-0 flex justify-center px-4"
      >
        <div
          class="inline-flex items-center gap-2 px-4 sm:px-5 py-2 rounded-full border-2 shadow-2xl backdrop-blur-md"
          :class="bannerClass"
        >
          <span class="text-sm sm:text-base leading-none animate-pulse">⚡</span>
          <div class="text-center leading-tight">
            <div class="text-sm sm:text-base font-black tracking-wide whitespace-nowrap">
              {{ title }}
            </div>
            <div v-if="subtitle" class="text-[10px] sm:text-[11px] font-semibold opacity-90 whitespace-nowrap">
              {{ subtitle }}
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { soundEngine } from '@/utils/sound';

const props = withDefaults(
  defineProps<{
    active: boolean;
    title?: string;
    subtitle?: string;
    accent?: 'amber' | 'rose' | 'emerald' | 'sky';
    triggerKey?: string | number;
  }>(),
  {
    title: '轮到你了',
    subtitle: undefined,
    accent: 'amber',
    triggerKey: ''
  }
);

const bannerVisible = ref(false);
let hideTimer: ReturnType<typeof setTimeout> | null = null;

function clearHideTimer() {
  if (hideTimer !== null) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }
}

function triggerTurnAlert() {
  clearHideTimer();
  bannerVisible.value = true;
  soundEngine.playYourTurn();
  hideTimer = setTimeout(() => {
    bannerVisible.value = false;
    hideTimer = null;
  }, 1600);
}

watch(
  () => [props.active, props.triggerKey] as const,
  ([isActive], prev) => {
    const wasActive = prev?.[0] ?? false;
    const prevKey = prev?.[1];
    if (isActive && (!wasActive || props.triggerKey !== prevKey)) {
      triggerTurnAlert();
    } else if (!isActive) {
      clearHideTimer();
      bannerVisible.value = false;
    }
  }
);

onMounted(() => {
  if (props.active) {
    triggerTurnAlert();
  }
});

onBeforeUnmount(() => {
  clearHideTimer();
});

const bannerClass = computed(() => {
  switch (props.accent) {
    case 'rose':
      return 'bg-gradient-to-r from-rose-600/95 via-red-500/95 to-amber-500/95 border-amber-200 text-white shadow-rose-600/45';
    case 'emerald':
      return 'bg-gradient-to-r from-emerald-600/95 via-teal-500/95 to-emerald-600/95 border-emerald-200 text-white shadow-emerald-600/45';
    case 'sky':
      return 'bg-gradient-to-r from-sky-600/95 via-blue-500/95 to-cyan-500/95 border-sky-200 text-white shadow-sky-600/45';
    case 'amber':
    default:
      return 'bg-gradient-to-r from-amber-400/95 via-yellow-400/95 to-amber-500/95 border-white text-slate-950 shadow-amber-500/50';
  }
});
</script>

<style scoped>
.turn-edge-glow {
  animation: turnEdgeBreath 1.8s ease-in-out infinite;
}

.turn-edge-glow.accent-amber {
  box-shadow:
    inset 0 0 0 3px rgba(251, 191, 36, 0.72),
    inset 0 0 28px rgba(251, 191, 36, 0.32);
}

.turn-edge-glow.accent-rose {
  box-shadow:
    inset 0 0 0 3px rgba(244, 63, 94, 0.8),
    inset 0 0 30px rgba(244, 63, 94, 0.36);
}

.turn-edge-glow.accent-emerald {
  box-shadow:
    inset 0 0 0 3px rgba(52, 211, 153, 0.75),
    inset 0 0 28px rgba(16, 185, 129, 0.3);
}

.turn-edge-glow.accent-sky {
  box-shadow:
    inset 0 0 0 3px rgba(56, 189, 248, 0.82),
    inset 0 0 28px rgba(14, 165, 233, 0.34);
}

.turn-top-bar {
  background-size: 200% 100%;
  animation: turnBarSlide 2s linear infinite;
}

.turn-top-bar.bar-amber {
  background-image: linear-gradient(90deg, transparent, #fde047, #f59e0b, #fde047, transparent);
}

.turn-top-bar.bar-rose {
  background-image: linear-gradient(90deg, transparent, #fb7185, #f59e0b, #fb7185, transparent);
}

.turn-top-bar.bar-emerald {
  background-image: linear-gradient(90deg, transparent, #6ee7b7, #10b981, #6ee7b7, transparent);
}

.turn-top-bar.bar-sky {
  background-image: linear-gradient(90deg, transparent, #7dd3fc, #2563eb, #7dd3fc, transparent);
}

@keyframes turnEdgeBreath {
  0%, 100% {
    opacity: 0.55;
  }
  50% {
    opacity: 1;
  }
}

@keyframes turnBarSlide {
  0% {
    background-position: -100% 0;
  }
  100% {
    background-position: 200% 0;
  }
}

.turn-banner-enter-active {
  animation: turnBannerIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.turn-banner-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.turn-banner-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.94);
}

@keyframes turnBannerIn {
  0% {
    opacity: 0;
    transform: translateY(-14px) scale(0.88);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
</style>
