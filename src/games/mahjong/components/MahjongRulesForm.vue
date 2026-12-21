<template>
  <div class="space-y-3.5 text-sm">
    <!-- Quick Rule Presets -->
    <div class="space-y-1.5">
      <div class="flex items-center justify-between">
        <span class="text-xs font-bold text-slate-600 dark:text-slate-300">玩法预设</span>
        <span class="text-[11px] text-slate-400">可一键套用后再微调</span>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="(preset, key) in MAHJONG_RULE_PRESETS"
          :key="key"
          type="button"
          :disabled="readonly"
          class="p-2.5 rounded-2xl border text-left transition"
          :class="
            modelValue.presetName === key
              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 shadow-sm'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50'
          "
          @click="applyPreset(key)"
        >
          <div class="text-xs font-bold text-slate-900 dark:text-white">{{ preset.name }}</div>
          <div class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2 leading-tight">
            {{ key === 'classic' ? '112张 · 4鸟 · 16倍' : key === 'high_stakes' ? '6鸟 · 32倍 · 金鸟' : '116张8红中娱乐' }}
          </div>
        </button>
      </div>
    </div>

    <!-- Live Summary Pill -->
    <div class="rounded-2xl bg-gradient-to-r from-emerald-950/90 to-teal-900/90 text-emerald-50 px-3 py-2 text-[11px] leading-relaxed border border-emerald-700/40">
      <span class="font-bold text-amber-300">当前配置：</span>
      {{ modelValue.totalRounds }}局 ·
      {{ modelValue.hongzhongCount === 8 ? '116张(8红中)' : '112张(4红中)' }} ·
      底分{{ modelValue.baseScore }}分 ·
      {{ modelValue.birdCount === 0 ? '不抓鸟' : `抓${modelValue.birdCount}鸟(${modelValue.birdScore}分/鸟)` }} ·
      {{ modelValue.maxMultiplier === 0 ? '不封顶' : `${modelValue.maxMultiplier}倍封顶` }}<template v-if="modelValue.enableDealerDouble"> · 庄家×2</template>
    </div>

    <!-- 8-Hongzhong Entertainment Hint -->
    <div
      v-if="modelValue.hongzhongCount === 8"
      class="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200"
    >
      提示：8张红中将牌数扩充至 116 张，四红中胡牌条件仍为集齐任意 4 张红中，属于高胡率独立娱乐模式。
    </div>

    <!-- Core Segmented Options -->
    <div class="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-3">
      <div class="text-xs font-bold text-slate-700 dark:text-slate-200">基础局制与分值</div>

      <!-- Total Rounds -->
      <div class="space-y-1">
        <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">游戏局数</span>
        <div class="grid grid-cols-4 gap-1.5">
          <button
            v-for="r in [4, 8, 16, 32] as const"
            :key="r"
            type="button"
            :disabled="readonly"
            class="py-1.5 rounded-xl text-xs font-semibold border transition"
            :class="pillClass(modelValue.totalRounds === r)"
            @click="patch({ totalRounds: r })"
          >
            {{ r }}局
          </button>
        </div>
      </div>

      <!-- Hongzhong Count & Base Score -->
      <div class="grid grid-cols-2 gap-2.5">
        <div class="space-y-1">
          <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">红中数量</span>
          <div class="grid grid-cols-2 gap-1.5">
            <button
              v-for="cnt in [4, 8] as const"
              :key="cnt"
              type="button"
              :disabled="readonly"
              class="py-1.5 rounded-xl text-xs font-semibold border transition"
              :class="pillClass(modelValue.hongzhongCount === cnt)"
              @click="patch({ hongzhongCount: cnt })"
            >
              {{ cnt }}张
            </button>
          </div>
        </div>

        <div class="space-y-1">
          <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">基础胡牌分</span>
          <div class="grid grid-cols-4 gap-1">
            <button
              v-for="bs in [1, 2, 3, 5] as const"
              :key="bs"
              type="button"
              :disabled="readonly"
              class="py-1.5 rounded-xl text-xs font-semibold border transition"
              :class="pillClass(modelValue.baseScore === bs)"
              @click="patch({ baseScore: bs })"
            >
              {{ bs }}分
            </button>
          </div>
        </div>
      </div>

      <!-- Bird Count -->
      <div class="space-y-1">
        <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">抓鸟数量（一五九及红中中鸟）</span>
        <div class="grid grid-cols-5 gap-1.5">
          <button
            v-for="bc in [0, 2, 4, 6, 8] as const"
            :key="bc"
            type="button"
            :disabled="readonly"
            class="py-1.5 rounded-xl text-xs font-semibold border transition"
            :class="pillClass(modelValue.birdCount === bc)"
            @click="patch({ birdCount: bc })"
          >
            {{ bc === 0 ? '不抓' : `${bc}鸟` }}
          </button>
        </div>
      </div>

      <!-- Bird Score & Max Multiplier -->
      <div class="grid grid-cols-2 gap-2.5">
        <div class="space-y-1">
          <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">单鸟奖励分</span>
          <div class="grid grid-cols-3 gap-1">
            <button
              v-for="bscore in [1, 2, 3] as const"
              :key="bscore"
              type="button"
              :disabled="readonly"
              class="py-1.5 rounded-xl text-xs font-semibold border transition"
              :class="pillClass(modelValue.birdScore === bscore)"
              @click="patch({ birdScore: bscore })"
            >
              {{ bscore }}分
            </button>
          </div>
        </div>

        <div class="space-y-1">
          <span class="text-[11px] font-semibold text-slate-500 dark:text-slate-400">最大胡牌倍率</span>
          <div class="grid grid-cols-4 gap-1">
            <button
              v-for="cap in [8, 16, 32, 0] as const"
              :key="cap"
              type="button"
              :disabled="readonly"
              class="py-1.5 rounded-xl text-[11px] font-semibold border transition"
              :class="pillClass(modelValue.maxMultiplier === cap)"
              @click="patch({ maxMultiplier: cap })"
            >
              {{ cap === 0 ? '无限' : `${cap}倍` }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Pattern & Gameplay Toggles -->
    <div class="space-y-2">
      <div class="text-xs font-bold text-slate-700 dark:text-slate-200 px-0.5">牌型倍率开关</div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label
          v-for="item in patternToggles"
          :key="item.key"
          class="flex items-center justify-between gap-2 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          :class="readonly ? 'opacity-75' : 'cursor-pointer'"
        >
          <div class="min-w-0">
            <div class="text-xs font-semibold text-slate-800 dark:text-slate-100">{{ item.label }}</div>
            <div class="text-[10px] text-slate-400 truncate">{{ item.desc }}</div>
          </div>
          <input
            type="checkbox"
            class="w-4 h-4 accent-rose-600 shrink-0"
            :disabled="readonly"
            :checked="Boolean(modelValue[item.key])"
            @change="patch({ [item.key]: ($event.target as HTMLInputElement).checked })"
          />
        </label>
      </div>
    </div>

    <div class="space-y-2">
      <div class="text-xs font-bold text-slate-700 dark:text-slate-200 px-0.5">抢杠、抓鸟与流局规则</div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label
          v-for="item in gameplayToggles"
          :key="item.key"
          class="flex items-center justify-between gap-2 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition"
          :class="readonly || isToggleDisabled(item.key) ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'"
        >
          <div class="min-w-0">
            <div class="text-xs font-semibold text-slate-800 dark:text-slate-100">{{ item.label }}</div>
            <div class="text-[10px] text-slate-400 truncate">
              {{ disabledHint(item.key) ?? item.desc }}
            </div>
          </div>
          <input
            type="checkbox"
            class="w-4 h-4 accent-rose-600 shrink-0"
            :disabled="readonly || isToggleDisabled(item.key)"
            :checked="Boolean(modelValue[item.key])"
            @change="patch({ [item.key]: ($event.target as HTMLInputElement).checked })"
          />
        </label>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { MAHJONG_RULE_PRESETS } from '../rules/config';
import type { MahjongConfig } from '../types';

const props = defineProps<{
  modelValue: MahjongConfig;
  readonly?: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', val: MahjongConfig): void;
}>();

const patternToggles: Array<{ key: keyof MahjongConfig; label: string; desc: string }> = [
  { key: 'enableFourHongzhong', label: '四红中胡牌 (×4)', desc: '集齐4张红中直接特殊自摸' },
  { key: 'enableSevenPairs', label: '七对系列 (×2~×16)', desc: '含豪华/双豪华/三豪华七对' },
  { key: 'enablePengPengHu', label: '碰碰胡倍率 (×2)', desc: '四组刻子或杠子加将牌' },
  { key: 'enableQingYiSe', label: '清一色倍率 (×4)', desc: '普通牌同花色（可含红中）' },
  { key: 'enableNoHongzhongDouble', label: '无红中翻倍 (×2)', desc: '手牌无红中硬胡翻倍' },
  { key: 'enableGangShangKaiHuaDouble', label: '杠上开花 (×2)', desc: '杠牌补摸胡牌翻倍（限1次）' },
  { key: 'enableTianDiHu', label: '天胡 / 地胡', desc: '庄起手天胡×8 · 闲首摸地胡×4' }
];

const gameplayToggles: Array<{ key: keyof MahjongConfig; label: string; desc: string }> = [
  { key: 'enableQiangGangHu', label: '抢杠胡', desc: '仅可抢补杠，被抢者独付3家' },
  { key: 'enableMultiQiangGangHu', label: '一杠多响', desc: '允许多人同时抢同一个补杠' },
  { key: 'enableGoldenBird', label: '金鸟规则', desc: '抓鸟全不中时视作全部中鸟' },
  { key: 'keepGangScoreOnDraw', label: '荒庄不荒杠', desc: '流局时已完成的杠分仍结算' },
  { key: 'enablePassPengLimit', label: '过碰限制', desc: '弃碰后下一次摸牌前禁碰同牌' },
  { key: 'enableDealerDouble', label: '庄家奖惩 (×2)', desc: '庄赢三家付双倍 · 闲赢庄家付双倍' }
];

function isToggleDisabled(key: keyof MahjongConfig): boolean {
  if (key === 'enableMultiQiangGangHu') return !props.modelValue.enableQiangGangHu;
  if (key === 'enableGoldenBird') return props.modelValue.birdCount === 0;
  return false;
}

function disabledHint(key: keyof MahjongConfig): string | null {
  if (key === 'enableMultiQiangGangHu' && !props.modelValue.enableQiangGangHu) {
    return '需先开启「抢杠胡」';
  }
  if (key === 'enableGoldenBird' && props.modelValue.birdCount === 0) {
    return '需将抓鸟数量设为 ≥2 鸟';
  }
  return null;
}

function pillClass(active: boolean) {
  return active
    ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-200 shadow-sm'
    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-600 dark:text-slate-300';
}

function patch(partial: Partial<MahjongConfig>) {
  if (props.readonly) return;
  emit('update:modelValue', {
    ...props.modelValue,
    ...partial,
    presetName: 'custom'
  });
}

function applyPreset(key: keyof typeof MAHJONG_RULE_PRESETS) {
  if (props.readonly) return;
  emit('update:modelValue', {
    ...props.modelValue,
    ...MAHJONG_RULE_PRESETS[key].config,
    presetName: key
  });
}
</script>
