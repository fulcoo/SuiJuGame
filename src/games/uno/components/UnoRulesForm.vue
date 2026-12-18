<template>
  <div class="space-y-4 text-sm">
    <!-- Player Count -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-600 dark:text-slate-300">对局人数</span>
        <span class="text-[11px] text-slate-400">支持 2~4 人顺逆时针轮转</span>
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
              ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-200 shadow-sm'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
          "
          @click="patch({ playerCount: opt.value as UnoConfig['playerCount'] })"
        >
          {{ opt.label }}
        </button>
      </div>
    </div>

    <!-- Initial Hand Size -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-600 dark:text-slate-300">起始手牌</span>
        <span class="text-[11px] text-slate-400">经典为 7 张</span>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="opt in handOptions"
          :key="String(opt.value)"
          type="button"
          :disabled="readonly"
          :aria-pressed="modelValue.initialHandSize === opt.value"
          class="py-2 px-2 rounded-xl text-xs font-semibold border transition"
          :class="
            modelValue.initialHandSize === opt.value
              ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-200 shadow-sm'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
          "
          @click="patch({ initialHandSize: opt.value as UnoConfig['initialHandSize'] })"
        >
          {{ opt.label }}
        </button>
      </div>
    </div>

    <!-- AI Difficulty -->
    <div class="space-y-2">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-600 dark:text-slate-300">AI 难度</span>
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
              ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-200 shadow-sm'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300'
          "
          @click="patch({ aiLevel: opt.value as UnoConfig['aiLevel'] })"
        >
          {{ opt.label }}
        </button>
      </div>
    </div>

    <!-- Boolean Toggles -->
    <div class="space-y-2">
      <label
        class="flex items-center justify-between p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
        :class="readonly ? 'opacity-75' : 'cursor-pointer'"
      >
        <div>
          <div class="text-xs font-bold text-slate-800 dark:text-slate-100">叠加抽牌 (+2 / +4)</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400">可用 +2 或 +4 叠加转移惩罚（+4 仅可叠 +4）</div>
        </div>
        <input
          type="checkbox"
          class="w-4 h-4 accent-orange-600"
          :disabled="readonly"
          :checked="modelValue.stackDrawCards"
          @change="patch({ stackDrawCards: ($event.target as HTMLInputElement).checked })"
        />
      </label>

      <label
        class="flex items-center justify-between p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
        :class="readonly ? 'opacity-75' : 'cursor-pointer'"
      >
        <div>
          <div class="text-xs font-bold text-slate-800 dark:text-slate-100">摸到可出为止</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400">无牌可出时连续摸牌，直到摸到可出的牌</div>
        </div>
        <input
          type="checkbox"
          class="w-4 h-4 accent-orange-600"
          :disabled="readonly"
          :checked="modelValue.drawUntilPlayable"
          @change="patch({ drawUntilPlayable: ($event.target as HTMLInputElement).checked })"
        />
      </label>

      <label
        class="flex items-center justify-between p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40"
        :class="readonly ? 'opacity-75' : 'cursor-pointer'"
      >
        <div>
          <div class="text-xs font-bold text-slate-800 dark:text-slate-100">忘喊 UNO 举报罚摸 2 张</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400">打出倒数第 2 张未喊 UNO 时可被其他玩家举报</div>
        </div>
        <input
          type="checkbox"
          class="w-4 h-4 accent-orange-600"
          :disabled="readonly"
          :checked="modelValue.strictUnoPenalty"
          @change="patch({ strictUnoPenalty: ($event.target as HTMLInputElement).checked })"
        />
      </label>
    </div>

    <p class="text-xs leading-5 text-slate-500 dark:text-slate-400 bg-orange-50/60 dark:bg-orange-950/20 border border-orange-200/60 dark:border-orange-900/40 rounded-2xl p-3">
      出同色、同数字或万能变色牌清空手牌即获胜。打出倒数第 2 张牌前别忘点击「UNO!」按钮，2 人局「反转」效果等同「跳过」。
    </p>
  </div>
</template>

<script setup lang="ts">
import { UNO_CONFIG_SCHEMA } from '../rules/config';
import type { UnoConfig } from '../types';

const props = defineProps<{
  modelValue: UnoConfig;
  readonly: boolean;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: UnoConfig];
}>();

const countOptions = UNO_CONFIG_SCHEMA[0].options ?? [];
const handOptions = UNO_CONFIG_SCHEMA[1].options ?? [];
const aiOptions = UNO_CONFIG_SCHEMA[2].options ?? [];

function patch(partial: Partial<UnoConfig>) {
  if (props.readonly) return;
  emit('update:modelValue', {
    ...props.modelValue,
    ...partial
  });
}
</script>
