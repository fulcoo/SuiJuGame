<template>
  <div
    :data-card-id="card.id"
    class="relative rounded-lg border select-none transition-transform duration-150 overflow-hidden"
    :class="[
      sizeClass,
      selected && stacked
        ? 'ring-2 ring-inset ring-amber-500 border-amber-500 bg-amber-100 shadow-lg'
        : selected
          ? '-translate-y-3.5 ring-2 ring-amber-400 border-amber-400 shadow-lg bg-white'
          : isWild
            ? 'border-slate-300 shadow-card bg-gradient-to-b from-amber-50 to-white'
            : 'border-slate-300 shadow-card bg-white',
      disabled ? 'opacity-65' : 'cursor-pointer'
    ]"
  >
    <!-- Top-left corner index -->
    <div
      class="absolute top-1 left-1 flex flex-col items-center leading-none font-bold tracking-tight"
      :class="[colorClass, compact || mini ? 'text-[11px]' : 'text-xs sm:text-sm']"
    >
      <span v-if="card.rank >= 15" class="text-[9px] leading-none"
        :style="stacked ? {} : { writingMode: 'vertical-rl', textOrientation: 'upright', letterSpacing: mini ? '-2px' : '0' }">{{ rankText }}</span>
      <template v-else>
        <span>{{ rankText }}</span>
        <span :class="compact || mini ? 'text-[10px]' : 'text-xs'">{{ suitSymbol }}</span>
      </template>
    </div>

    <!-- In-place selection checkmark for vertically stacked cards (never covers upper card) -->
    <div
      v-if="selected && stacked"
      class="absolute top-0.5 right-0.5 w-3.5 h-3.5 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center text-[9px] font-black shadow-sm pointer-events-none"
    >
      ✓
    </div>

    <!-- Center graphic -->
    <div class="w-full h-full flex items-center justify-center pointer-events-none">
      <svg
        v-if="card.rank >= 15"
        viewBox="0 0 40 44" fill="currentColor" aria-hidden="true"
        class="ml-2.5 w-[62%]" :class="colorClass"
      >
        <path d="M8 28Q8 13 3 12Q11 9 15 18Q15 10 20 5Q25 10 25 18Q29 9 37 12Q32 13 32 28Q20 23 8 28Z"/>
        <circle cx="4" cy="10" r="3"/><circle cx="20" cy="4" r="3"/><circle cx="36" cy="10" r="3"/>
        <path d="M10 30Q20 26 30 30M14 35Q20 42 26 35" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
      </svg>
      <span
        v-else
        :class="[colorClass, mini ? 'text-base' : compact ? 'text-lg' : 'text-2xl sm:text-3xl opacity-85']"
      >
        {{ suitSymbol }}
      </span>
    </div>

    <!-- Wildcard / Level badge -->
    <div
      v-if="isWild"
      class="absolute bottom-0.5 right-0.5 px-1 py-0.5 rounded bg-amber-500 text-white text-[9px] font-bold leading-none shadow"
    >
      癞子
    </div>
    <div
      v-else-if="isLevel"
      class="absolute bottom-0.5 right-0.5 px-1 py-0.5 rounded bg-emerald-700/90 text-champagne-100 text-[9px] font-bold leading-none"
    >
      级
    </div>

    <!-- Slide-select preview highlight overlay -->
    <div
      v-if="preview"
      class="absolute inset-0 bg-sky-400/30 ring-2 ring-inset ring-sky-400 pointer-events-none z-10"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { formatRankLabel, formatSuitSymbol, isWildCard } from '../engine/deck';
import type { Card, LevelRank } from '../types';

const props = withDefaults(
  defineProps<{
    card: Card;
    levelRank: LevelRank;
    selected?: boolean;
    stacked?: boolean;
    preview?: boolean;
    compact?: boolean;
    mini?: boolean;
    disabled?: boolean;
  }>(),
  {
    selected: false,
    stacked: false,
    preview: false,
    compact: false,
    mini: false,
    disabled: false
  }
);

const isWild = computed(() => isWildCard(props.card, props.levelRank));
const isLevel = computed(() => props.card.rank === props.levelRank && !isWild.value);
const rankText = computed(() => formatRankLabel(props.card.rank));
const suitSymbol = computed(() => formatSuitSymbol(props.card.suit));

const colorClass = computed(() => {
  if (props.card.rank === 16) return 'text-rose-600';
  if (props.card.rank === 15) return 'text-slate-800';
  if (props.card.suit === 'hearts' || props.card.suit === 'diamonds') return 'text-rose-600';
  return 'text-slate-900';
});

const sizeClass = computed(() => {
  if (props.mini) return 'w-9 h-12';
  if (props.compact) return 'w-11 h-16 sm:w-12 sm:h-[68px]';
  return 'w-12 h-[70px] sm:w-14 sm:h-20';
});
</script>
