import type { GameConfigField } from '@/core/game/types';
import type { GuandanConfig, LevelRank } from '../types';

export const DEFAULT_GUANDAN_CONFIG: GuandanConfig = {
  presetName: 'standard',
  startLevel: 2,
  antiTributeMode: 'doubleBigJoker',
  returnTributeMaxRank: 10,
  jiefengTarget: 'teammate',
  passACondition: 'notLast',
  mustPassAMaxTries: 3,
  allowExtendedStraight: false,
  allowJokerPairInFullHouse: false,
  turnTimeoutSeconds: 0,
  allowHint: true
};

export const GUANDAN_RULE_PRESETS: Record<
  'standard' | 'jiangsu' | 'casual',
  { name: string; description: string; config: Partial<GuandanConfig> }
> = {
  standard: {
    name: '国标竞技',
    description: '国家体育总局竞技掼蛋通用规则：双大王抗贡、还贡≤10、对家接风、三次不过A退回2',
    config: {
      presetName: 'standard',
      startLevel: 2,
      antiTributeMode: 'doubleBigJoker',
      returnTributeMaxRank: 10,
      jiefengTarget: 'teammate',
      passACondition: 'notLast',
      mustPassAMaxTries: 3,
      allowExtendedStraight: false,
      allowJokerPairInFullHouse: false,
      turnTimeoutSeconds: 0,
      allowHint: true
    }
  },
  jiangsu: {
    name: '江苏民间经典',
    description: '单人双大王才可抗贡、还贡≤10、对家接风、严格双上过A且不过退2',
    config: {
      presetName: 'jiangsu',
      startLevel: 2,
      antiTributeMode: 'singlePlayerDoubleBigJoker',
      returnTributeMaxRank: 10,
      jiefengTarget: 'teammate',
      passACondition: 'doubleWinOnly',
      mustPassAMaxTries: 3,
      allowExtendedStraight: false,
      allowJokerPairInFullHouse: false,
      turnTimeoutSeconds: 0,
      allowHint: true
    }
  },
  casual: {
    name: '聚会轻松娱乐',
    description: '永不退级、允许三带双王、还贡不限点数（非王）、允许超长顺子',
    config: {
      presetName: 'casual',
      startLevel: 2,
      antiTributeMode: 'doubleBigJoker',
      returnTributeMaxRank: 14,
      jiefengTarget: 'teammate',
      passACondition: 'notLast',
      mustPassAMaxTries: 0,
      allowExtendedStraight: true,
      allowJokerPairInFullHouse: true,
      turnTimeoutSeconds: 0,
      allowHint: true
    }
  }
};

export const LEVEL_RANKS: Array<{ value: LevelRank; label: string }> = [
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 5, label: '5' },
  { value: 6, label: '6' },
  { value: 7, label: '7' },
  { value: 8, label: '8' },
  { value: 9, label: '9' },
  { value: 10, label: '10' },
  { value: 11, label: 'J' },
  { value: 12, label: 'Q' },
  { value: 13, label: 'K' },
  { value: 14, label: 'A' }
];

export const GUANDAN_CONFIG_SCHEMA: GameConfigField[] = [
  {
    key: 'startLevel',
    label: '起始级牌',
    description: '整场比赛从几开始升级（直接选 A 可快速进行决胜局）',
    type: 'select',
    options: LEVEL_RANKS.map((r) => ({ label: `打 ${r.label}`, value: r.value }))
  },
  {
    key: 'antiTributeMode',
    label: '抗贡规则',
    description: '不同地区对双大王抗贡的判定条件差异',
    type: 'select',
    options: [
      { label: '进贡方合计两张大王抗贡（国标）', value: 'doubleBigJoker' },
      { label: '须单人手握两张大王抗贡（部分江苏局）', value: 'singlePlayerDoubleBigJoker' },
      { label: '禁止抗贡（必须进贡）', value: 'disabled' }
    ]
  },
  {
    key: 'returnTributeMaxRank',
    label: '还贡上限',
    description: '赢方还给进贡者的非王牌最大点数限制',
    type: 'select',
    options: [
      { label: '≤ 10（国标通用）', value: 10 },
      { label: '≤ 8（部分严格局）', value: 8 },
      { label: '≤ 5（超严规则）', value: 5 },
      { label: '任意非王牌均可（休闲局）', value: 14 }
    ]
  },
  {
    key: 'jiefengTarget',
    label: '接风归属',
    description: '某玩家出完最后一手牌且三家不出时的出牌权归属',
    type: 'select',
    options: [
      { label: '对家接风（现代通用）', value: 'teammate' },
      { label: '下家接风（早期土规则）', value: 'nextPlayer' }
    ]
  },
  {
    key: 'passACondition',
    label: '过 A 条件',
    description: '打 A 局赢得整场比赛的要求',
    type: 'select',
    options: [
      { label: '拿头游且对家非末游（国标）', value: 'notLast' },
      { label: '必须双上才能过 A（严格局）', value: 'doubleWinOnly' }
    ]
  },
  {
    key: 'mustPassAMaxTries',
    label: '打 A 失败退级',
    description: '连续打 A 未能成功过关的惩罚机制',
    type: 'select',
    options: [
      { label: '三次不过退回打 2（经典）', value: 3 },
      { label: '一次不过立即退回打 2', value: 1 },
      { label: '永不退级（休闲）', value: 0 }
    ]
  },
  {
    key: 'allowExtendedStraight',
    label: '允许 6 张及以上顺子',
    description: '默认严格只允许 5 张顺子，开启后允许同长度长顺子比大小',
    type: 'boolean'
  },
  {
    key: 'allowJokerPairInFullHouse',
    label: '三带二允许带双王',
    description: '部分休闲局允许三个头带一对大王或一对小王',
    type: 'boolean'
  },
  {
    key: 'turnTimeoutSeconds',
    label: '单步出牌限时',
    description: '聚会模式建议不限时，也可设自动托管倒计时',
    type: 'select',
    options: [
      { label: '不限时（聚会推荐）', value: 0 },
      { label: '30 秒', value: 30 },
      { label: '45 秒', value: 45 }
    ]
  },
  {
    key: 'allowHint',
    label: '启用出牌提示',
    description: '关闭后牌桌隐藏提示按钮，纯靠手动理牌配合',
    type: 'boolean'
  }
];
