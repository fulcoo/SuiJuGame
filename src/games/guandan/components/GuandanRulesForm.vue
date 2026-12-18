<template>
  <div class="space-y-2">
    <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400">游戏规则</label>

    <div class="flex flex-col gap-2">
      <!-- 1. 【自定义】 (First, full-width, expandable) -->
      <div
        class="w-full rounded-2xl border overflow-hidden transition"
        :class="
          modelValue.presetName === 'custom'
            ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
        "
      >
        <button
          type="button"
          class="w-full p-3 text-left flex items-center justify-between gap-2 transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
          :aria-pressed="modelValue.presetName === 'custom'"
          :aria-expanded="expanded"
          @click="toggleCustom"
        >
          <div class="min-w-0">
            <div class="text-xs font-semibold text-slate-900 dark:text-white">自定义</div>
            <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              自由调整进贡、抗贡、过A、接风等详细规则
            </div>
          </div>
          <span class="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
            <span>{{ expanded ? '收起' : '展开' }}</span>
            <ChevronUp v-if="expanded" class="w-4 h-4" />
            <ChevronDown v-else class="w-4 h-4" />
          </span>
        </button>

        <div
          v-if="expanded"
          class="p-3.5 pt-2 space-y-3 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <div v-for="field in GUANDAN_CONFIG_SCHEMA" :key="field.key" class="flex flex-col gap-1">
            <div class="flex items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="text-xs font-medium text-slate-800 dark:text-slate-100">{{ field.label }}</div>
                <div v-if="field.description" class="text-[11px] text-slate-400">{{ field.description }}</div>
              </div>

              <template v-if="field.type === 'boolean'">
                <input
                  type="checkbox"
                  :disabled="readonly"
                  :checked="Boolean(modelValue[field.key])"
                  class="w-4 h-4 accent-emerald-600 shrink-0"
                  @change="updateField(field.key, ($event.target as HTMLInputElement).checked)"
                />
              </template>

              <template v-else-if="field.type === 'select'">
                <select
                  :disabled="readonly"
                  :value="String(modelValue[field.key])"
                  class="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 max-w-[180px]"
                  @change="onSelectChange(field.key, ($event.target as HTMLSelectElement).value, field.options)"
                >
                  <option v-for="opt in field.options" :key="String(opt.value)" :value="String(opt.value)">
                    {{ opt.label }}
                  </option>
                </select>
              </template>
            </div>
          </div>
        </div>
      </div>

      <!-- 2~4. 【国标竞技】 + 【江苏民间经典】 + 【聚会轻松娱乐】 (Full-width) -->
      <button
        v-for="(preset, key) in GUANDAN_RULE_PRESETS"
        :key="key"
        type="button"
        :disabled="readonly"
        class="w-full p-3 rounded-2xl border text-left transition"
        :class="
          modelValue.presetName === key
            ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50'
        "
        @click="applyPreset(key)"
      >
        <div class="text-xs font-semibold text-slate-900 dark:text-white">{{ preset.name }}</div>
        <div class="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{{ preset.description }}</div>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { ChevronDown, ChevronUp } from 'lucide-vue-next';
import type { GameConfigFieldOption } from '@/core/game/types';
import { GUANDAN_CONFIG_SCHEMA, GUANDAN_RULE_PRESETS } from '../rules/config';
import type { GuandanConfig } from '../types';

const props = defineProps<{
  modelValue: GuandanConfig;
  readonly?: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', val: GuandanConfig): void;
}>();

const expanded = ref(false);

function toggleCustom() {
  expanded.value = !expanded.value;
  if (!props.readonly && expanded.value && props.modelValue.presetName !== 'custom') {
    emit('update:modelValue', {
      ...props.modelValue,
      presetName: 'custom'
    });
  }
}

function applyPreset(key: keyof typeof GUANDAN_RULE_PRESETS) {
  if (props.readonly) return;
  expanded.value = false;
  emit('update:modelValue', {
    ...props.modelValue,
    ...GUANDAN_RULE_PRESETS[key].config,
    presetName: key
  });
}

function updateField(key: string, val: unknown) {
  if (props.readonly) return;
  emit('update:modelValue', {
    ...props.modelValue,
    presetName: 'custom',
    [key]: val
  });
}

function onSelectChange(key: string, rawVal: string, options?: GameConfigFieldOption[]) {
  const matched = options?.find((o) => String(o.value) === rawVal);
  updateField(key, matched ? matched.value : rawVal);
}
</script>
