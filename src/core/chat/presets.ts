export interface ChatEmojiItem {
  id: string;
  emoji: string;
  label: string;
  tint: string;
}

export const CHAT_EMOJIS: readonly ChatEmojiItem[] = [
  { id: 'laugh', emoji: '😄', label: '哈哈', tint: 'from-amber-400/20 to-yellow-300/10 border-amber-400/30' },
  { id: 'nice', emoji: '👍', label: '厉害', tint: 'from-emerald-400/20 to-teal-300/10 border-emerald-400/30' },
  { id: 'clap', emoji: '👏', label: '鼓掌', tint: 'from-sky-400/20 to-cyan-300/10 border-sky-400/30' },
  { id: 'fire', emoji: '🔥', label: '给力', tint: 'from-orange-400/20 to-rose-300/10 border-orange-400/30' },
  { id: 'cool', emoji: '😎', label: '稳了', tint: 'from-indigo-400/20 to-sky-300/10 border-indigo-400/30' },
  { id: 'party', emoji: '🎉', label: '庆祝', tint: 'from-fuchsia-400/20 to-pink-300/10 border-fuchsia-400/30' },
  { id: 'think', emoji: '🤔', label: '思考', tint: 'from-slate-400/20 to-zinc-300/10 border-slate-400/30' },
  { id: 'sweat', emoji: '😅', label: '尴尬', tint: 'from-cyan-400/20 to-blue-300/10 border-cyan-400/30' },
  { id: 'shock', emoji: '😱', label: '震惊', tint: 'from-violet-400/20 to-purple-300/10 border-violet-400/30' },
  { id: 'cry', emoji: '😭', label: '哭了', tint: 'from-blue-400/20 to-indigo-300/10 border-blue-400/30' },
  { id: 'please', emoji: '🙏', label: '拜托', tint: 'from-amber-300/20 to-orange-200/10 border-amber-300/30' },
  { id: 'handshake', emoji: '🤝', label: '合作', tint: 'from-teal-400/20 to-emerald-300/10 border-teal-400/30' }
] as const;

export interface QuickPhraseItem {
  id: string;
  text: string;
  tag?: string;
}

const GAME_SPECIFIC_PHRASES: Record<string, QuickPhraseItem[]> = {
  guandan: [
    { id: 'gd_1', text: '这手炸弹漂亮！', tag: '掼蛋' },
    { id: 'gd_2', text: '队友接风，我先走啦', tag: '掼蛋' },
    { id: 'gd_3', text: '配合得真默契！', tag: '掼蛋' }
  ],
  mahjong: [
    { id: 'mj_1', text: '手气旺，红中满天飞！', tag: '麻将' },
    { id: 'mj_2', text: '哎呀，又听牌啦', tag: '麻将' },
    { id: 'mj_3', text: '这把抓鸟稳了！', tag: '麻将' }
  ],
  uno: [
    { id: 'uno_1', text: '快喊 UNO 别忘啦！', tag: 'UNO' },
    { id: 'uno_2', text: '这一张转色太狠了', tag: 'UNO' },
    { id: 'uno_3', text: '反手一个 +4！', tag: 'UNO' }
  ],
  gomoku: [
    { id: 'gm_1', text: '这步棋妙啊！', tag: '五子棋' },
    { id: 'gm_2', text: '让我好好算一算', tag: '五子棋' },
    { id: 'gm_3', text: '小心四连哦', tag: '五子棋' }
  ],
  checkers: [
    { id: 'ck_1', text: '这波连跳真丝滑！', tag: '跳棋' },
    { id: 'ck_2', text: '给你搭个跳板', tag: '跳棋' }
  ],
  flight: [
    { id: 'fl_1', text: '保佑掷个六！', tag: '飞行棋' },
    { id: 'fl_2', text: '求别撞我飞机～', tag: '飞行棋' },
    { id: 'fl_3', text: '起飞咯！', tag: '飞行棋' }
  ]
};

const UNIVERSAL_PHRASES: QuickPhraseItem[] = [
  { id: 'u_1', text: '快点呀，等得花儿都谢了' },
  { id: 'u_2', text: '打得太漂亮了！' },
  { id: 'u_3', text: '别急，让我再想想' },
  { id: 'u_4', text: '手气不错哟～' },
  { id: 'u_5', text: '承让承让，侥幸赢了' },
  { id: 'u_6', text: '这局太刺激了！' },
  { id: 'u_7', text: '再来一局，不服再战！' },
  { id: 'u_8', text: '各位开心最重要～' }
];

export function getQuickPhrasesForGame(gameId?: string): QuickPhraseItem[] {
  const specific = gameId ? GAME_SPECIFIC_PHRASES[gameId] ?? [] : [];
  return [...specific, ...UNIVERSAL_PHRASES];
}
