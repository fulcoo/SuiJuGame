import { describe, expect, it } from 'vitest';
import { BGM_TRACKS, DEFAULT_BGM_TRACK, isValidBgmTrack, soundEngine } from '@/utils/sound';

describe('SoundEngine BGM & Turn Alert', () => {
  it('exposes 5 unique offline BGM tracks with valid metadata', () => {
    expect(BGM_TRACKS).toHaveLength(5);
    const ids = new Set(BGM_TRACKS.map((t) => t.id));
    expect(ids.size).toBe(5);
    expect(isValidBgmTrack(DEFAULT_BGM_TRACK)).toBe(true);
    expect(isValidBgmTrack('unknown-track')).toBe(false);
    expect(isValidBgmTrack(null)).toBe(false);
  });

  it('cycles through all BGM tracks cleanly and wraps around', () => {
    const start = BGM_TRACKS[0].id;
    let current = start;
    const visited = [current];
    for (let i = 0; i < BGM_TRACKS.length - 1; i++) {
      current = soundEngine.getNextBgmTrack(current);
      visited.push(current);
    }
    expect(new Set(visited).size).toBe(BGM_TRACKS.length);
    expect(soundEngine.getNextBgmTrack(current)).toBe(start);
  });

  it('configures tracks and triggers playYourTurn safely without Web Audio', () => {
    expect(() => {
      soundEngine.configure({ bgmEnabled: true, bgmTrack: 'lounge-jazz', sfxEnabled: true });
      expect(soundEngine.getBgmTrack()).toBe('lounge-jazz');
      soundEngine.playYourTurn();
      soundEngine.configure({ bgmTrack: 'rainy-zen' });
      expect(soundEngine.getBgmTrack()).toBe('rainy-zen');
      soundEngine.configure({ bgmEnabled: false });
      soundEngine.stopBgm();
    }).not.toThrow();
  });
});
