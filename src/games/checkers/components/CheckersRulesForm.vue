<template>
  <div class="space-y-4 text-sm">
    <!-- Player Count -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-600 dark:text-slate-300">对局人数</span>
        <span class="text-[11px] text-slate-400">支持对角 / 三角 / 六角</span>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="opt in countOptions"
          :key="String(opt.value)"
          type="button"
          :disabled="readonly"
          :aria-pressed="modelValue.playerCount === opt.value"
          class="py-2 px-2 rounded-xl text-xs font-semibold border transition"
          :class="
            modelValue.playerCount === opt.value
              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 shadow-sm'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
          "
          @click="patch({ playerCount: opt.value as CheckersConfig['playerCount'] })"
        >
          {{ opt.label }}
        </button>
      </div>
    </div>

    <!-- AI Difficulty -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-600 dark:text-slate-300">AI 棋力</span>
        <span class="text-[11px] text-slate-400">AI 补位时生效</span>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="opt in aiOptions"
          :key="String(opt.value)"
          type="button"
          :disabled="readonly"
          :aria-pressed="modelValue.aiLevel === opt.value"
          class="py-2 px-2 rounded-xl text-xs font-semibold border transition"
          :class="
            modelValue.aiLevel === opt.value
              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 shadow-sm'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
          "
          @click="patch({ aiLevel: opt.value as CheckersConfig['aiLevel'] })"
        >
          {{ opt.label }}
        </button>
      </div>
    </div>

    <!-- Toggles -->
    <div class="space-y-2">
      <label
        class="flex items-center justify-between p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
        :class="readonly ? 'opacity-75' : 'cursor-pointer'"
      >
        <div>
          <div class="text-xs font-bold text-slate-800 dark:text-slate-100">对称长跳</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400">沿六角轴线隔空等距跨过单颗棋子并连跳</div>
        </div>
        <input
          type="checkbox"
          class="w-4 h-4 accent-rose-600"
          :disabled="readonly"
          :checked="modelValue.superJump"
          @change="patch({ superJump: ($event.target as HTMLInputElement).checked })"
        />
      </label>

      <label
        class="flex items-center justify-between p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
        :class="readonly ? 'opacity-75' : 'cursor-pointer'"
      >
        <div>
          <div class="text-xs font-bold text-slate-800 dark:text-slate-100">允许悔棋</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400">允许撤回最近一步跳跃并重新走子</div>
        </div>
        <input
          type="checkbox"
          class="w-4 h-4 accent-rose-600"
          :disabled="readonly"
          :checked="modelValue.allowUndo"
          @change="patch({ allowUndo: ($event.target as HTMLInputElement).checked })"
        />
      </label>
    </div>

    <p class="text-xs leading-5 text-slate-500 dark:text-slate-400 bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40 rounded-2xl p-3">
      每方执 10 颗琉璃弹珠，可移动至相邻空孔或连续跳过相邻（开启长跳后可等距跨过）棋子。率先将全部 10 颗棋子送入对面星角阵地者获胜。
    </p>
  </div>
</template>

<script setup lang="ts">
import { CHECKERS_CONFIG_SCHEMA } from '../rules/config';
import type { CheckersConfig } from '../types';

const props = defineProps<{
  modelValue: CheckersConfig;
  readonly: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: CheckersConfig];
}>();

const countOptions = CHECKERS_CONFIG_SCHEMA[0].options ?? [];
const aiOptions = CHECKERS_CONFIG_SCHEMA[1].options ?? [];

function patch(partial: Partial<CheckersConfig>) {
  if (props.readonly) return;
  emit('update:modelValue', {
    ...props.modelValue,
    ...partial
  });
}
</script>
