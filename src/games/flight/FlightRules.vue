<template>
  <div class="text-sm space-y-3">
    <label class="flex items-center justify-between font-bold">
      起飞点数
      <select class="rounded-xl p-2 bg-sky-50 text-sky-800" :disabled="readonly" :value="modelValue.takeoff"
        @change="emit('update:modelValue', { takeoff: Number(($event.target as HTMLSelectElement).value) })">
        <option v-for="option in flightModule.configSchema[0].options" :key="option.label" :value="option.value">
          {{ option.label }}
        </option>
      </select>
    </label>
    <p class="text-xs leading-6 text-slate-500 dark:text-slate-300">
      掷骰后点选飞机，起飞时停在箭头格。顺时针前进，掷出 6 点可再掷一次。落在同色格跳 4 格，闪电格飞越 12 格，每次最多触发一次，接近终点的同色格不跳。
      最终落点上的对手全部返回机场。同色飞机可以叠放。进入本色跑道后，点数超出终点会折返。先让 4 架飞机全部抵达星标的一方获胜。
    </p>
  </div>
</template>
<script setup lang="ts">
import { flightModule, type Rules } from './index';
defineProps<{ modelValue: Rules; readonly: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [value: Rules] }>();
</script>
