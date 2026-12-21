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

const RANDOM_NICKNAME_REGEX = new RegExp(`^(?:${ADJECTIVES.join('|')})(?:${NOUNS.join('|')})\\d{2}$`);

export function randomNickname(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const noun = NOUNS[Math.floor(Math.random() * NOUNS.length)];
  const suffix = Math.floor(10 + Math.random() * 89);
  return `${adj}${noun}${suffix}`;
}

export function isSystemRandomNickname(name: string): boolean {
  return RANDOM_NICKNAME_REGEX.test(name.trim());
}

export const MAX_CUSTOM_AVATAR_LENGTH = 65536;
const CUSTOM_AVATAR_DATA_URL_REGEX = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function isCustomAvatar(avatar: string): boolean {
  return (
    typeof avatar === 'string' &&
    avatar.length <= MAX_CUSTOM_AVATAR_LENGTH &&
    CUSTOM_AVATAR_DATA_URL_REGEX.test(avatar)
  );
}

export const AVATAR_PRESETS = [
  { id: 'av1', label: '熊猫', emoji: '🐼', bg: '#1e3a2f', gradient: 'linear-gradient(145deg, #2d5a47 0%, #142b22 100%)' },
  { id: 'av2', label: '柴犬', emoji: '🐶', bg: '#4a3219', gradient: 'linear-gradient(145deg, #754d24 0%, #33200f 100%)' },
  { id: 'av3', label: '橘猫', emoji: '🐱', bg: '#4c2b17', gradient: 'linear-gradient(145deg, #7c4522 0%, #351b0c 100%)' },
  { id: 'av4', label: '狐狸', emoji: '🦊', bg: '#5a2614', gradient: 'linear-gradient(145deg, #913d1e 0%, #3b170b 100%)' },
  { id: 'av5', label: '小兔', emoji: '🐰', bg: '#2f3856', gradient: 'linear-gradient(145deg, #4b5a8a 0%, #1f263d 100%)' },
  { id: 'av6', label: '锦鲤', emoji: '🐠', bg: '#183d54', gradient: 'linear-gradient(145deg, #246489 0%, #0f293a 100%)' },
  { id: 'av7', label: '企鹅', emoji: '🐧', bg: '#253547', gradient: 'linear-gradient(145deg, #3c5876 0%, #182330 100%)' },
  { id: 'av8', label: '考拉', emoji: '🐨', bg: '#2d3b38', gradient: 'linear-gradient(145deg, #48615b 0%, #1e2826 100%)' }
] as const;

export function sanitizeAvatar(avatar: unknown): string {
  if (typeof avatar !== 'string') return 'av1';
  if (AVATAR_PRESETS.some((a) => a.id === avatar)) return avatar;
  if (isCustomAvatar(avatar)) return avatar;
  return 'av1';
}

export function getAvatarMeta(avatarId: string) {
  return AVATAR_PRESETS.find((a) => a.id === avatarId) ?? AVATAR_PRESETS[0];
}
