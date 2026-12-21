import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { AppSettings, LocalStats, MatchRecord, PlayerProfile } from '@/core/player/types';
import { getPlatformAdapter } from '@/platform';
import {
  appendMatchRecord,
  DEFAULT_SETTINGS,
  DEFAULT_STATS,
  loadMatchHistory,
  loadOrCreateProfile,
  loadRecentRooms,
  loadRulePreferences,
  loadSettings,
  loadStats,
  saveProfile,
  saveRulePreferences,
  saveSettings,
  saveStats
} from '@/storage/db';
import { isSystemRandomNickname, randomNickname, sanitizeAvatar } from '@/utils/id';
import { soundEngine } from '@/utils/sound';

export const useAppStore = defineStore('app', () => {
  const initialized = ref(false);
  const profile = ref<PlayerProfile>({
    playerId: '',
    nickname: '牌友',
    avatar: 'av1',
    createdAt: 0,
    updatedAt: 0
  });
  const settings = ref<AppSettings>({ ...DEFAULT_SETTINGS });
  const stats = ref<LocalStats>({ ...DEFAULT_STATS });
  const matchHistory = ref<MatchRecord[]>([]);
  const recentRooms = ref<
    Array<{
      roomId: string;
      hostAddress: string;
      wsUrl: string;
      inviteToken?: string;
      gameName: string;
      hostNickname: string;
      joinedAt: number;
    }>
  >([]);
  const appVersion = ref('1.0.0');
  const platformRevision = ref(0);

  const platform = computed(() => {
    void platformRevision.value;
    return getPlatformAdapter();
  });
  const capabilities = computed(() => platform.value.capabilities);
  const isUsingRandomNickname = computed(() =>
    typeof profile.value.isRandomNickname === 'boolean'
      ? profile.value.isRandomNickname
      : isSystemRandomNickname(profile.value.nickname)
  );

  function refreshPlatform() {
    platformRevision.value++;
  }

  async function syncSystemBars(forceDark?: boolean) {
    const adapter = platform.value;
    const isDark = forceDark ?? settings.value.theme === 'dark';
    await adapter.setStatusBarStyle?.(isDark).catch(() => {});
    if (adapter.capabilities.isNativeApp && typeof document !== 'undefined') {
      const insets = await adapter.getSafeAreaInsets?.().catch(() => null);
      if (insets) {
        const root = document.documentElement.style;
        root.setProperty('--safe-top', `${Math.max(0, insets.top)}px`);
        root.setProperty('--safe-bottom', `${Math.max(0, insets.bottom)}px`);
        root.setProperty('--safe-left', `${Math.max(0, insets.left)}px`);
        root.setProperty('--safe-right', `${Math.max(0, insets.right)}px`);
      }
    }
  }

  async function init() {
    refreshPlatform();
    if (initialized.value) {
      void syncSystemBars();
      return;
    }
    const [p, s, st, hist, recent, ver] = await Promise.all([
      loadOrCreateProfile(),
      loadSettings(),
      loadStats(),
      loadMatchHistory(20),
      loadRecentRooms(),
      platform.value.getAppVersion().catch(() => ({ versionName: '1.0.0', versionCode: 1 }))
    ]);
    profile.value = p;
    settings.value = s;
    stats.value = st;
    matchHistory.value = hist;
    recentRooms.value = recent;
    appVersion.value = ver.versionName;
    applyThemeAndAudio();
    initialized.value = true;
    void syncSystemBars();
  }

  function applyThemeAndAudio() {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', settings.value.theme === 'dark');
      document.documentElement.classList.toggle('reduced-motion', settings.value.reducedMotion);
    }
    soundEngine.configure({
      sfxEnabled: settings.value.sfxEnabled,
      bgmEnabled: settings.value.bgmEnabled,
      bgmTrack: settings.value.bgmTrack,
      vibrateEnabled: settings.value.vibrateEnabled
    });
    void syncSystemBars();
  }

  async function updateProfile(
    patch: Partial<Pick<PlayerProfile, 'nickname' | 'avatar' | 'isRandomNickname'>>
  ) {
    let nextNickname = profile.value.nickname;
    let nextIsRandom = profile.value.isRandomNickname;

    if (patch.nickname !== undefined) {
      const trimmed = patch.nickname.trim().slice(0, 16);
      if (!trimmed) {
        nextNickname = randomNickname();
        nextIsRandom = true;
      } else {
        nextNickname = trimmed;
        nextIsRandom = patch.isRandomNickname ?? isSystemRandomNickname(trimmed);
      }
    } else if (patch.isRandomNickname !== undefined) {
      nextIsRandom = patch.isRandomNickname;
    }

    const nextAvatar = patch.avatar !== undefined ? sanitizeAvatar(patch.avatar) : profile.value.avatar;

    profile.value = {
      ...profile.value,
      nickname: nextNickname,
      avatar: nextAvatar,
      isRandomNickname: nextIsRandom,
      updatedAt: Date.now()
    };
    await saveProfile(profile.value);
  }

  async function updateSettings(patch: Partial<AppSettings>) {
    settings.value = { ...settings.value, ...patch };
    applyThemeAndAudio();
    await saveSettings(settings.value);
  }

  async function cycleBgmTrack() {
    const next = soundEngine.getNextBgmTrack(settings.value.bgmTrack);
    await updateSettings({ bgmTrack: next, bgmEnabled: true });
    return next;
  }

  async function getGameRulePref<T extends Record<string, unknown>>(gameId: string): Promise<Partial<T> | null> {
    return loadRulePreferences<T>(gameId);
  }

  async function setGameRulePref<T extends Record<string, unknown>>(gameId: string, prefs: T) {
    await saveRulePreferences(gameId, prefs);
  }

  async function recordMatch(record: MatchRecord, extras?: { isFirstPlace?: boolean; isDoubleWin?: boolean }) {
    await appendMatchRecord(record);
    matchHistory.value = await loadMatchHistory(20);
    const nextStats: LocalStats = {
      totalGames: stats.value.totalGames + 1,
      wins: stats.value.wins + (record.myResult === 'win' ? 1 : 0),
      firstPlaceCount: stats.value.firstPlaceCount + (extras?.isFirstPlace ? 1 : 0),
      doubleWinCount: stats.value.doubleWinCount + (extras?.isDoubleWin ? 1 : 0),
      lastPlayedAt: Date.now()
    };
    stats.value = nextStats;
    await saveStats(nextStats);
  }

  async function refreshRecentRooms() {
    recentRooms.value = await loadRecentRooms();
  }

  return {
    initialized,
    profile,
    settings,
    stats,
    matchHistory,
    recentRooms,
    appVersion,
    platform,
    capabilities,
    isUsingRandomNickname,
    init,
    updateProfile,
    updateSettings,
    cycleBgmTrack,
    getGameRulePref,
    setGameRulePref,
    recordMatch,
    refreshRecentRooms,
    refreshPlatform,
    syncSystemBars
  };
});
