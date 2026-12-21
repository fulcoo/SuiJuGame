import type { BgmTrackId } from '@/utils/sound';

export interface PlayerProfile {
  playerId: string;
  nickname: string;
  avatar: string;
  isRandomNickname?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface AppSettings {
  theme: 'light' | 'dark';
  sfxEnabled: boolean;
  bgmEnabled: boolean;
  bgmTrack: BgmTrackId;
  vibrateEnabled: boolean;
  reducedMotion: boolean;
  preferredNetworkMode: 'hotspot' | 'lan';
  onboardingDone: boolean;
}

export interface MatchRecord {
  id: string;
  gameId: string;
  gameName: string;
  roomId: string;
  timestamp: number;
  durationMs: number;
  players: Array<{
    playerId: string;
    nickname: string;
    seat: number;
    isAi: boolean;
    rank?: number;
  }>;
  winnerSummary: string;
  myResult: 'win' | 'lose' | 'draw';
}

export interface LocalStats {
  totalGames: number;
  wins: number;
  firstPlaceCount: number;
  doubleWinCount: number;
  lastPlayedAt: number;
}
