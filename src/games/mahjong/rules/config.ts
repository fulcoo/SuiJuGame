import type { GameConfigField } from '@/core/game/types';
import type { MahjongConfig, MahjongPresetKey } from '../types';

export const DEFAULT_MAHJONG_CONFIG: MahjongConfig = {
  presetName: 'classic',
  totalRounds: 8,
  hongzhongCount: 4,
  baseScore: 2,
  birdCount: 4,
  birdScore: 2,
  maxMultiplier: 16,
  enableFourHongzhong: true,
  enableSevenPairs: true,
  enablePengPengHu: true,
  enableQingYiSe: true,
  enableNoHongzhongDouble: true,
  enableGangShangKaiHuaDouble: true,
  enableQiangGangHu: true,
  enableMultiQiangGangHu: false,
  enableTianDiHu: true,
  enableGoldenBird: false,
  keepGangScoreOnDraw: true,
  enablePassPengLimit: true,
  enableDealerDouble: true
};

export interface MahjongRulePreset {
  name: string;
  description: string;
  config: Partial<MahjongConfig>;
}

export const MAHJONG_RULE_PRESETS: Record<Exclude<MahjongPresetKey, 'custom'>, MahjongRulePreset> = {
  classic: {
    name: '经典红中',
    description: '112张4红中 · 8局 · 抓4鸟(2分/鸟) · 16倍封顶 · 标准竞技规则',
    config: {
      totalRounds: 8,
      hongzhongCount: 4,
      baseScore: 2,
      birdCount: 4,
      birdScore: 2,
      maxMultiplier: 16,
      enableFourHongzhong: true,
      enableSevenPairs: true,
      enablePengPengHu: true,
      enableQingYiSe: true,
      enableNoHongzhongDouble: true,
      enableGangShangKaiHuaDouble: true,
      enableQiangGangHu: true,
      enableMultiQiangGangHu: false,
      enableTianDiHu: true,
      enableGoldenBird: false,
      keepGangScoreOnDraw: true,
      enablePassPengLimit: true,
      enableDealerDouble: true
    }
  },
  high_stakes: {
    name: '高倍狂欢',
    description: '112张4红中 · 抓6鸟(3分/鸟) · 32倍封顶 · 开启金鸟与一杠多响',
    config: {
      totalRounds: 8,
      hongzhongCount: 4,
      baseScore: 3,
      birdCount: 6,
      birdScore: 3,
      maxMultiplier: 32,
      enableFourHongzhong: true,
      enableSevenPairs: true,
      enablePengPengHu: true,
      enableQingYiSe: true,
      enableNoHongzhongDouble: true,
      enableGangShangKaiHuaDouble: true,
      enableQiangGangHu: true,
      enableMultiQiangGangHu: true,
      enableTianDiHu: true,
      enableGoldenBird: true,
      keepGangScoreOnDraw: true,
      enablePassPengLimit: true,
      enableDealerDouble: true
    }
  },
  eight_wild_fun: {
    name: '八红中娱乐',
    description: '116张8红中 · 四红中极速胡 · 抓4鸟 · 金鸟开启 · 聚会爽局模式',
    config: {
      totalRounds: 8,
      hongzhongCount: 8,
      baseScore: 2,
      birdCount: 4,
      birdScore: 2,
      maxMultiplier: 16,
      enableFourHongzhong: true,
      enableSevenPairs: true,
      enablePengPengHu: true,
      enableQingYiSe: true,
      enableNoHongzhongDouble: true,
      enableGangShangKaiHuaDouble: true,
      enableQiangGangHu: true,
      enableMultiQiangGangHu: false,
      enableTianDiHu: true,
      enableGoldenBird: true,
      keepGangScoreOnDraw: true,
      enablePassPengLimit: true,
      enableDealerDouble: true
    }
  }
};

export const MAHJONG_CONFIG_SCHEMA: GameConfigField[] = [
  {
    key: 'totalRounds',
    label: '游戏局数',
    description: '整场总计进行的局数',
    type: 'select',
    options: [
      { label: '4局', value: 4 },
      { label: '8局（默认）', value: 8 },
      { label: '16局', value: 16 },
      { label: '32局', value: 32 }
    ]
  },
  {
    key: 'hongzhongCount',
    label: '红中数量',
    description: '8张红中为116张娱乐模式，四红中概率显著提高',
    type: 'select',
    options: [
      { label: '4张（112张经典）', value: 4 },
      { label: '8张（116张娱乐）', value: 8 }
    ]
  },
  {
    key: 'baseScore',
    label: '基础胡牌分',
    description: '胡牌基础底分（1倍平胡分）',
    type: 'select',
    options: [
      { label: '1分', value: 1 },
      { label: '2分（默认）', value: 2 },
      { label: '3分', value: 3 },
      { label: '5分', value: 5 }
    ]
  },
  {
    key: 'birdCount',
    label: '抓鸟数量',
    description: '每局牌墙尾部预留的抓鸟牌数',
    type: 'select',
    options: [
      { label: '不抓鸟', value: 0 },
      { label: '2鸟', value: 2 },
      { label: '4鸟（默认）', value: 4 },
      { label: '6鸟', value: 6 },
      { label: '8鸟', value: 8 }
    ]
  },
  {
    key: 'birdScore',
    label: '单鸟奖励分',
    description: '每中1只鸟，每家额外支付的分数',
    type: 'select',
    options: [
      { label: '1分', value: 1 },
      { label: '2分（默认）', value: 2 },
      { label: '3分', value: 3 }
    ]
  },
  {
    key: 'maxMultiplier',
    label: '最大胡牌倍率',
    description: '胡牌倍率上限（抓鸟与杠分不受封顶限制）',
    type: 'select',
    options: [
      { label: '8倍', value: 8 },
      { label: '16倍（默认）', value: 16 },
      { label: '32倍', value: 32 },
      { label: '不封顶', value: 0 }
    ]
  },
  {
    key: 'enableFourHongzhong',
    label: '四红中胡牌',
    description: '手牌集齐4张红中可直接按4倍自摸胡牌',
    type: 'boolean'
  },
  {
    key: 'enableSevenPairs',
    label: '七对系列牌型',
    description: '开启七对(×2)、豪华(×4)、双豪华(×8)、三豪华(×16)',
    type: 'boolean'
  },
  {
    key: 'enablePengPengHu',
    label: '碰碰胡倍率',
    description: '全刻子/杠子加将牌胡牌倍率翻倍(×2)',
    type: 'boolean'
  },
  {
    key: 'enableQingYiSe',
    label: '清一色倍率',
    description: '所有普通牌同一花色倍率×4（可含红中）',
    type: 'boolean'
  },
  {
    key: 'enableNoHongzhongDouble',
    label: '无红中翻倍（硬胡）',
    description: '胡牌时手牌不含红中倍率×2',
    type: 'boolean'
  },
  {
    key: 'enableGangShangKaiHuaDouble',
    label: '杠上开花翻倍',
    description: '杠牌后补摸胡牌倍率×2（仅计一次）',
    type: 'boolean'
  },
  {
    key: 'enableQiangGangHu',
    label: '抢杠胡',
    description: '允许抢补杠胡牌，被抢杠者独自承担3家分',
    type: 'boolean'
  },
  {
    key: 'enableMultiQiangGangHu',
    label: '一杠多响',
    description: '开启后补杠时可由多名玩家同时抢杠胡',
    type: 'boolean'
  },
  {
    key: 'enableTianDiHu',
    label: '天胡、地胡',
    description: '庄家起手天胡(×8)、闲家首摸地胡(×4)',
    type: 'boolean'
  },
  {
    key: 'enableGoldenBird',
    label: '金鸟规则',
    description: '抓鸟全部未中鸟时，视同全部中鸟',
    type: 'boolean'
  },
  {
    key: 'keepGangScoreOnDraw',
    label: '荒庄不荒杠',
    description: '流局时已完成的杠牌积分仍正常结算',
    type: 'boolean'
  },
  {
    key: 'enablePassPengLimit',
    label: '过碰限制',
    description: '放弃碰牌后，下次自己摸牌前不可再碰同一张牌',
    type: 'boolean'
  },
  {
    key: 'enableDealerDouble',
    label: '庄家奖惩（赢输双倍）',
    description: '庄家胡牌时三家各付双倍胡牌分，闲家胡牌时庄家付双倍胡牌分',
    type: 'boolean'
  }
];

function pickAllowed<T extends number>(val: unknown, allowed: readonly T[], fallback: T): T {
  const num = typeof val === 'number' ? val : Number(val);
  return (allowed as readonly number[]).includes(num) ? (num as T) : fallback;
}

function pickBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

export function normalizeMahjongConfig(raw?: Record<string, unknown> | null): MahjongConfig {
  const src = raw ?? {};
  const presetRaw = src.presetName;
  const presetName: MahjongPresetKey =
    presetRaw === 'classic' || presetRaw === 'high_stakes' || presetRaw === 'eight_wild_fun' || presetRaw === 'custom'
      ? presetRaw
      : 'classic';

  return {
    presetName,
    totalRounds: pickAllowed(src.totalRounds, [4, 8, 16, 32] as const, DEFAULT_MAHJONG_CONFIG.totalRounds),
    hongzhongCount: pickAllowed(src.hongzhongCount, [4, 8] as const, DEFAULT_MAHJONG_CONFIG.hongzhongCount),
    baseScore: pickAllowed(src.baseScore, [1, 2, 3, 5] as const, DEFAULT_MAHJONG_CONFIG.baseScore),
    birdCount: pickAllowed(src.birdCount, [0, 2, 4, 6, 8] as const, DEFAULT_MAHJONG_CONFIG.birdCount),
    birdScore: pickAllowed(src.birdScore, [1, 2, 3] as const, DEFAULT_MAHJONG_CONFIG.birdScore),
    maxMultiplier: pickAllowed(src.maxMultiplier, [8, 16, 32, 0] as const, DEFAULT_MAHJONG_CONFIG.maxMultiplier),
    enableFourHongzhong: pickBool(src.enableFourHongzhong, DEFAULT_MAHJONG_CONFIG.enableFourHongzhong),
    enableSevenPairs: pickBool(src.enableSevenPairs, DEFAULT_MAHJONG_CONFIG.enableSevenPairs),
    enablePengPengHu: pickBool(src.enablePengPengHu, DEFAULT_MAHJONG_CONFIG.enablePengPengHu),
    enableQingYiSe: pickBool(src.enableQingYiSe, DEFAULT_MAHJONG_CONFIG.enableQingYiSe),
    enableNoHongzhongDouble: pickBool(src.enableNoHongzhongDouble, DEFAULT_MAHJONG_CONFIG.enableNoHongzhongDouble),
    enableGangShangKaiHuaDouble: pickBool(
      src.enableGangShangKaiHuaDouble,
      DEFAULT_MAHJONG_CONFIG.enableGangShangKaiHuaDouble
    ),
    enableQiangGangHu: pickBool(src.enableQiangGangHu, DEFAULT_MAHJONG_CONFIG.enableQiangGangHu),
    enableMultiQiangGangHu: pickBool(src.enableMultiQiangGangHu, DEFAULT_MAHJONG_CONFIG.enableMultiQiangGangHu),
    enableTianDiHu: pickBool(src.enableTianDiHu, DEFAULT_MAHJONG_CONFIG.enableTianDiHu),
    enableGoldenBird: pickBool(src.enableGoldenBird, DEFAULT_MAHJONG_CONFIG.enableGoldenBird),
    keepGangScoreOnDraw: pickBool(src.keepGangScoreOnDraw, DEFAULT_MAHJONG_CONFIG.keepGangScoreOnDraw),
    enablePassPengLimit: pickBool(src.enablePassPengLimit, DEFAULT_MAHJONG_CONFIG.enablePassPengLimit),
    enableDealerDouble: pickBool(src.enableDealerDouble, DEFAULT_MAHJONG_CONFIG.enableDealerDouble)
  };
}
