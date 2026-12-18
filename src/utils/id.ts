/**
 * Generate short random alphanumeric IDs suitable for room codes, tokens, and requestIds.
 */
export function randomId(prefix = '', length = 10): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  const arr = new Uint8Array(length);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  for (let i = 0; i < length; i++) {
    out += chars[arr[i] % chars.length];
  }
  return prefix ? `${prefix}_${out}` : out;
}

export function randomRoomCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return String(num);
}

const ADJECTIVES = ['快乐', '冷静', '灵巧', '稳健', '机智', '幸运', '爽朗', '热情', '潇洒', '淡定'];
const NOUNS = ['牌友', '高手', '旅人', '伙伴', '星辰', '清风', '竹林', '锦鲤', '山茶', '云朵'];

export function randomNickname(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const suffix = Math.floor(10 + Math.random() * 89);
  return `${adj}${noun}${suffix}`;
}

export const AVATAR_PRESETS = [
  { id: 'av1', label: '熊猫', emoji: '🐼', bg: '#1e3a2f' },
  { id: 'av2', label: '柴犬', emoji: '🐶', bg: '#4a3219' },
  { id: 'av3', label: '橘猫', emoji: '🐱', bg: '#4c2b17' },
  { id: 'av4', label: '狐狸', emoji: '🦊', bg: '#5a2614' },
  { id: 'av5', label: '小兔', emoji: '🐰', bg: '#2f3856' },
  { id: 'av6', label: '锦鲤', emoji: '🐠', bg: '#183d54' },
  { id: 'av7', label: '企鹅', emoji: '🐧', bg: '#253547' },
  { id: 'av8', label: '考拉', emoji: '🐨', bg: '#2d3b38' }
] as const;

export function getAvatarMeta(avatarId: string) {
  return AVATAR_PRESETS.find((a) => a.id === avatarId) ?? AVATAR_PRESETS[0];
}
