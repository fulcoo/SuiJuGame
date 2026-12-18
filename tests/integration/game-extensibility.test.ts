import { describe, expect, it } from 'vitest';
import type { GameModule, GameSettlement } from '@/core/game/types';
import { gameRegistry } from '@/games/registry';
import { InProcessBridge } from '@/network/transport/InProcessTransport';
import { HostServer } from '@/network/host/HostServer';
import { GameClient } from '@/network/client/GameClient';
import type { StateSnapshotPayload } from '@/core/protocol/types';

interface DuelState {
  cards: [number, number];
  submitted: [number | null, number | null];
}

interface DuelView {
  myCard: number;
  mySubmitted: number | null;
  opponentSubmitted: boolean;
}

/**
 * Minimal 2-player test game module to prove lobby/network/protocol extensibility
 * without changing a single line in HostServer or protocol.
 */
const highCardDuelModule: GameModule<
  DuelState,
  Record<string, unknown>,
  { type: 'PLAY'; value: number },
  DuelView,
  GameSettlement
> = {
  id: 'test-high-card-duel',
  name: '测试比大小',
  subtitle: '架构扩展验证模块',
  description: '仅用于集成测试验证游戏模块注册机制',
  minPlayers: 2,
  maxPlayers: 2,
  supportsAiFill: true,
  coverGradient: 'from-slate-700 to-slate-900',
  badgeText: '测试',
  defaultConfig: {},
  configSchema: [],
  initState: () => ({ cards: [9, 12], submitted: [null, null] }),
  validateAction: (state, seat, action) => {
    if (action.type !== 'PLAY') return { valid: false, reason: '无效操作' };
    if (state.submitted[seat] !== null) return { valid: false, reason: '已出牌' };
    if (state.cards[seat] !== action.value) return { valid: false, reason: '不是你的牌' };
    return { valid: true };
  },
  applyAction: (state, seat, action) => {
    const submitted: [number | null, number | null] = [...state.submitted] as [number | null, number | null];
    submitted[seat] = action.value;
    return { nextState: { ...state, submitted } };
  },
  getPlayerView: (state, seat) => ({
    myCard: state.cards[seat],
    mySubmitted: state.submitted[seat],
    opponentSubmitted: state.submitted[1 - seat] !== null
  }),
  isGameOver: (state) => state.submitted[0] !== null && state.submitted[1] !== null,
  getSettlement: (state) => {
    const winner = (state.submitted[0] ?? 0) > (state.submitted[1] ?? 0) ? 0 : 1;
    return {
      summary: `座位 ${winner + 1} 获胜`,
      winners: [winner],
      rankings: [
        { seatIndex: winner, rank: 1, label: '胜者' },
        { seatIndex: 1 - winner, rank: 2, label: '败者' }
      ]
    };
  },
  computeAiAction: (view) => (view.mySubmitted === null ? { type: 'PLAY', value: view.myCard } : null)
};

describe('GameModule Registry Extensibility', () => {
  it('registers and runs a new game module end-to-end without modifying HostServer or protocol', async () => {
    gameRegistry.register(highCardDuelModule);
    try {
      const bridge = new InProcessBridge();
      const host = new HostServer(bridge, {
        roomId: '9999',
        gameId: highCardDuelModule.id,
        hostPlayerId: 'p0',
        hostNickname: '测试房主',
        hostAvatar: 'av1',
        inviteToken: 't1',
        aiDelayMs: 10
      });
      await host.start();

      const client = new GameClient({
        playerId: 'p0',
        nickname: '测试房主',
        avatar: 'av1',
        roomId: '9999',
        inviteToken: 't1',
        createTransport: () => bridge.createClientTransport()
      });

      let latest: StateSnapshotPayload | null = null;
      client.onSnapshot = (s) => (latest = s);
      await client.connect();
      await client.sendRequest('START_GAME', { autoFillAi: true });
      await new Promise((r) => setTimeout(r, 40));

      const view = latest!.gameView as DuelView;
      await client.sendRequest('GAME_ACTION', { type: 'PLAY', value: view.myCard });
      await new Promise((r) => setTimeout(r, 40));

      expect(latest!.isGameOver).toBe(true);
      expect(latest!.settlement?.winners).toEqual([1]);

      client.disconnect();
      await host.stop();
    } finally {
      gameRegistry.unregister(highCardDuelModule.id);
    }
  });
});
