<template>
  <div class="space-y-4 text-sm">
    <!-- Board Size -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-600 dark:text-slate-300">棋盘规格</span>
        <span class="text-[11px] text-slate-400">推荐 15 路</span>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="opt in sizeOptions"
          :key="String(opt.value)"
          type="button"
          :disabled="readonly"
          :aria-pressed="modelValue.boardSize === opt.value"
          class="py-2 px-2 rounded-xl text-xs font-semibold border transition"
          :class="
            modelValue.boardSize === opt.value
              ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 shadow-sm'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
          "
          @click="patch({ boardSize: opt.value as GomokuConfig['boardSize'] })"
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
              ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 shadow-sm'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
          "
          @click="patch({ aiLevel: opt.value as GomokuConfig['aiLevel'] })"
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
          <div class="text-xs font-bold text-slate-800 dark:text-slate-100">允许悔棋</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400">撤回最近一手并重新落子</div>
        </div>
        <input
          type="checkbox"
          class="w-4 h-4 accent-amber-600"
          :disabled="readonly"
          :checked="modelValue.allowUndo"
          @change="patch({ allowUndo: ($event.target as HTMLInputElement).checked })"
        />
      </label>

      <label
        class="flex items-center justify-between p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
        :class="readonly ? 'opacity-75' : 'cursor-pointer'"
      >
        <div>
          <div class="text-xs font-bold text-slate-800 dark:text-slate-100">黑棋禁手</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400">限制黑棋长连、双四、双三，平衡先手优势</div>
        </div>
        <input
          type="checkbox"
          class="w-4 h-4 accent-amber-600"
          :disabled="readonly"
          :checked="modelValue.forbiddenMoves"
          @change="patch({ forbiddenMoves: ($event.target as HTMLInputElement).checked })"
        />
      </label>
    </div>

    <p class="text-xs leading-5 text-slate-500 dark:text-slate-400 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/40 rounded-2xl p-3">
      执黑先行，白棋后手。率先在横、竖或斜线方向连成五子的一方获胜；开启禁手后，黑棋恰好五连为胜，长连（六子及以上）、双四、双三将被标记并禁止落子。
    </p>
  </div>
</template>

<script setup lang="ts">
import { GOMOKU_CONFIG_SCHEMA } from '../rules/config';
import type { GomokuConfig } from '../types';

const props = defineProps<{
  modelValue: GomokuConfig;
  readonly: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: GomokuConfig];
}>();

const sizeOptions = GOMOKU_CONFIG_SCHEMA[0].options ?? [];
const aiOptions = GOMOKU_CONFIG_SCHEMA[1].options ?? [];

function patch(partial: Partial<GomokuConfig>) {
  if (props.readonly) return;
  emit('update:modelValue', {
    ...props.modelValue,
    ...partial
  });
}
</script>
