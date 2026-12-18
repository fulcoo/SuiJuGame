<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4"
    role="dialog"
    aria-modal="true"
    aria-label="选择万能牌颜色"
  >
    <div class="w-full max-w-[310px] rounded-3xl bg-slate-900/95 border border-white/15 shadow-2xl p-5 text-white text-center space-y-4 animate-pop-in">
      <div class="space-y-1">
        <div class="text-base font-black tracking-wide">选择下轮花色</div>
        <p class="text-[11px] text-slate-300">点击四色宝石指定场上生效颜色</p>
      </div>

      <!-- Four-Color Gemstone Wheel -->
      <div class="relative mx-auto w-56 h-56">
        <div class="grid grid-cols-2 grid-rows-2 gap-2.5 w-full h-full">
          <button
            v-for="item in colorOptions"
            :key="item.color"
            type="button"
            :data-wild-color="item.color"
            :aria-label="`选择${item.meta.label}`"
            class="relative overflow-hidden flex flex-col items-center justify-center border border-white/30 shadow-lg transition-transform duration-150 hover:scale-[1.03] active:scale-95"
            :class="item.cornerClass"
            :style="{
              background: `radial-gradient(circle at 30% 25%, ${item.meta.light}, ${item.meta.hex} 62%, ${item.meta.dark})`
            }"
            @click="$emit('select', item.color)"
          >
            <span class="text-base font-black drop-shadow">{{ item.meta.label }}</span>
            <span class="text-[11px] font-semibold text-white/90 mt-0.5">
              手牌 {{ colorCounts[item.color] }} 张
            </span>
          </button>
        </div>

        <!-- Center Card Preview Badge -->
        <div
          class="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full bg-slate-950 border-2 border-white/80 shadow-xl flex items-center justify-center"
        >
          <span class="text-sm font-black tracking-wider text-amber-300">
            {{ card?.value === 'wild4' ? '+4' : 'WILD' }}
          </span>
        </div>
      </div>

      <button
        type="button"
        class="w-full py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold text-slate-200 transition"
        @click="$emit('cancel')"
      >
        取消出牌
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { UNO_COLOR_META } from '../rules/config';
import type { UnoCard, UnoColor } from '../types';

const props = defineProps<{
  card: UnoCard | null;
  hand: readonly UnoCard[];
}>();

defineEmits<{
  (e: 'select', color: UnoColor): void;
  (e: 'cancel'): void;
}>();

const colorOptions: Array<{ color: UnoColor; cornerClass: string; meta: (typeof UNO_COLOR_META)[UnoColor] }> = [
  { color: 'red', cornerClass: 'rounded-tl-[56px] rounded-tr-2xl rounded-bl-2xl rounded-br-lg', meta: UNO_COLOR_META.red },
  { color: 'blue', cornerClass: 'rounded-tr-[56px] rounded-tl-2xl rounded-br-2xl rounded-bl-lg', meta: UNO_COLOR_META.blue },
  { color: 'yellow', cornerClass: 'rounded-bl-[56px] rounded-tl-2xl rounded-br-2xl rounded-tr-lg', meta: UNO_COLOR_META.yellow },
  { color: 'green', cornerClass: 'rounded-br-[56px] rounded-tr-2xl rounded-bl-2xl rounded-tl-lg', meta: UNO_COLOR_META.green }
];

const colorCounts = computed(() => {
  const counts: Record<UnoColor, number> = { red: 0, yellow: 0, green: 0, blue: 0 };
  for (const c of props.hand) {
    if (c.color !== 'wild' && c.id !== props.card?.id) {
      counts[c.color] += 1;
    }
  }
  return counts;
});
</script>
