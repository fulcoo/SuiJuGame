import { createPinia, setActivePinia } from 'pinia';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHAT_EMOJIS, getQuickPhrasesForGame } from '@/core/chat/presets';
import { useRoomStore } from '@/stores/room';
import {
  clampCropOffsets,
  computeCoverBaseScale,
  getEffectiveDimensions
} from '@/utils/avatarCrop';
import {
  isCustomAvatar,
  isSystemRandomNickname,
  MAX_CUSTOM_AVATAR_LENGTH,
  randomNickname,
  sanitizeAvatar
} from '@/utils/id';

describe('Nickname & Avatar Utilities', () => {
  it('accurately detects system-generated random nicknames', () => {
    for (let i = 0; i < 30; i++) {
      expect(isSystemRandomNickname(randomNickname())).toBe(true);
    }
    expect(isSystemRandomNickname('快乐牌友42')).toBe(true);
    expect(isSystemRandomNickname('  淡定锦鲤99  ')).toBe(true);
    expect(isSystemRandomNickname('小明')).toBe(false);
    expect(isSystemRandomNickname('快乐牌友')).toBe(false);
    expect(isSystemRandomNickname('快乐牌友123')).toBe(false);
    expect(isSystemRandomNickname('超级高手88')).toBe(false);
  });

  it('validates and sanitizes preset and custom avatars safely', () => {
    const validJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';
    const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
    const validWebp = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAv';

    expect(isCustomAvatar(validJpeg)).toBe(true);
    expect(isCustomAvatar(validPng)).toBe(true);
    expect(isCustomAvatar(validWebp)).toBe(true);
    expect(sanitizeAvatar(validJpeg)).toBe(validJpeg);
    expect(sanitizeAvatar('av5')).toBe('av5');

    // Reject SVG (XSS risk), HTTP URLs, malformed data URLs, and oversized payloads
    expect(isCustomAvatar('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(sanitizeAvatar('data:image/svg+xml;base64,PHN2Zz4=')).toBe('av1');
    expect(sanitizeAvatar('https://evil.example/a.png')).toBe('av1');
    expect(sanitizeAvatar('data:image/jpeg;base64,<script>')).toBe('av1');
    expect(sanitizeAvatar('unknown_preset')).toBe('av1');
    expect(sanitizeAvatar(null)).toBe('av1');

    const oversized = 'data:image/jpeg;base64,' + 'A'.repeat(MAX_CUSTOM_AVATAR_LENGTH);
    expect(isCustomAvatar(oversized)).toBe(false);
    expect(sanitizeAvatar(oversized)).toBe('av1');
  });
});

describe('Avatar Crop Geometry', () => {
  it('computes effective dimensions and cover scale across all rotations', () => {
    expect(getEffectiveDimensions(800, 400, 0)).toEqual({ width: 800, height: 400 });
    expect(getEffectiveDimensions(800, 400, 180)).toEqual({ width: 800, height: 400 });
    expect(getEffectiveDimensions(800, 400, 90)).toEqual({ width: 400, height: 800 });
    expect(getEffectiveDimensions(800, 400, 270)).toEqual({ width: 400, height: 800 });

    // For 800x400 image and 200px crop circle, cover scale is always 200 / 400 = 0.5
    expect(computeCoverBaseScale(800, 400, 200, 0)).toBeCloseTo(0.5);
    expect(computeCoverBaseScale(800, 400, 200, 90)).toBeCloseTo(0.5);
  });

  it('clamps pan offsets so the image always covers the crop circle', () => {
    // Landscape 800x400, cropDiameter=200, rotation=0 -> drawn 400x200 at zoom=1 -> maxX=100, maxY=0
    expect(clampCropOffsets(800, 400, 200, { zoom: 1, offsetX: 180, offsetY: 50, rotation: 0 })).toEqual({
      offsetX: 100,
      offsetY: 0
    });

    // Rotated 90deg -> drawn 200x400 at zoom=1 -> maxX=0, maxY=100
    expect(clampCropOffsets(800, 400, 200, { zoom: 1, offsetX: -40, offsetY: -150, rotation: 90 })).toEqual({
      offsetX: 0,
      offsetY: -100
    });

    // Zoom=2, rotation=0 -> drawn 800x400 -> maxX=300, maxY=100
    expect(clampCropOffsets(800, 400, 200, { zoom: 2, offsetX: -500, offsetY: 200, rotation: 0 })).toEqual({
      offsetX: -300,
      offsetY: 100
    });
  });
});

describe('Chat Presets', () => {
  it('provides 12 emoji reactions and contextual phrases for all 6 games', () => {
    expect(CHAT_EMOJIS).toHaveLength(12);
    const ids = new Set(CHAT_EMOJIS.map((e) => e.id));
    expect(ids.size).toBe(12);

    const gameTags: Record<string, string> = {
      guandan: '掼蛋',
      mahjong: '麻将',
      uno: 'UNO',
      gomoku: '五子棋',
      checkers: '跳棋',
      flight: '飞行棋'
    };

    for (const [gameId, tag] of Object.entries(gameTags)) {
      const list = getQuickPhrasesForGame(gameId);
      expect(list.some((p) => p.tag === tag)).toBe(true);
      expect(list.length).toBeGreaterThanOrEqual(10);
    }

    const fallback = getQuickPhrasesForGame(undefined);
    expect(fallback.every((p) => !p.tag)).toBe(true);
    expect(fallback).toHaveLength(8);
  });
});

describe('Seat-Anchored Chat Bubbles in RoomStore', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('tracks active bubbles per seat, replaces consecutive messages, auto-expires by TTL, and clears on leave', async () => {
    vi.useFakeTimers();
    setActivePinia(createPinia());
    const roomStore = useRoomStore();

    await roomStore.createRoom({ gameId: 'guandan', mode: 'solo' });
    const mySeat = roomStore.mySeat!;
    expect(mySeat).toBe(0);

    // Send emoji -> appears on my seat
    await roomStore.sendChatMessage({ kind: 'emoji', content: '😄', emojiId: 'laugh' });
    await vi.advanceTimersByTimeAsync(10);
    expect(roomStore.activeSeatBubbles[mySeat]).toMatchObject({
      kind: 'emoji',
      content: '😄',
      seatIndex: mySeat
    });

    // Replace with quick phrase before TTL expires -> resets TTL to 4500ms
    await vi.advanceTimersByTimeAsync(2000);
    await roomStore.sendChatMessage({ kind: 'quick', content: '这手炸弹漂亮！', phraseId: 'gd_1' });
    await vi.advanceTimersByTimeAsync(10);
    const secondId = roomStore.activeSeatBubbles[mySeat]?.id;
    expect(roomStore.activeSeatBubbles[mySeat]).toMatchObject({
      kind: 'quick',
      content: '这手炸弹漂亮！'
    });

    // Advance past old emoji TTL (2000 + 2000 = 4000ms) -> new quick phrase bubble must still be visible
    await vi.advanceTimersByTimeAsync(2000);
    expect(roomStore.activeSeatBubbles[mySeat]?.id).toBe(secondId);

    // Advance past quick phrase TTL -> auto-clears
    await vi.advanceTimersByTimeAsync(3000);
    expect(roomStore.activeSeatBubbles[mySeat]).toBeUndefined();

    // Clears immediately on leaveRoomCleanup
    await roomStore.sendChatMessage({ kind: 'text', content: '再见啦' });
    await vi.advanceTimersByTimeAsync(10);
    expect(roomStore.activeSeatBubbles[mySeat]?.content).toBe('再见啦');
    await roomStore.leaveRoomCleanup(false);
    expect(Object.keys(roomStore.activeSeatBubbles)).toHaveLength(0);
    expect(roomStore.activeFallbackBubbles).toHaveLength(0);
  });
});
