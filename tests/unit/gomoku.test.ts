import { describe, expect, it } from 'vitest';
import { GameClient } from '@/network/client/GameClient';
import { HostServer } from '@/network/host/HostServer';
import { InProcessBridge } from '@/network/transport/InProcessTransport';
import type { StateSnapshotPayload } from '@/core/protocol/types';
import { gomokuModule, type GomokuConfig, type GomokuState } from '../../src/games/gomoku';
import { checkBlackForbidden } from '../../src/games/gomoku/engine/forbidden';
import { idxOf } from '../../src/games/gomoku/engine/board';

const baseConfig: GomokuConfig = { ...gomokuModule.defaultConfig };

function playMoves(
  moves: Array<[number, number]>,
  config: GomokuConfig = baseConfig
): GomokuState {
  let state = gomokuModule.initState(config);
  for (const [row, col] of moves) {
    const seat = state.turn;
    const action = { type: 'PLACE' as const, row, col };
    const check = gomokuModule.validateAction(state, seat, action, config);
    expect(check.valid, check.reason).toBe(true);
    state = gomokuModule.applyAction(state, seat, action, config).nextState;
  }
  return state;
}

describe('Gomoku GameModule', () => {
  it('detects 5-in-a-row across all four directions with winningLine', () => {
    // Horizontal win for black on row 7
    const hWin = playMoves([
      [7, 3], [0, 0],
      [7, 4], [0, 1],
      [7, 5], [0, 2],
      [7, 6], [0, 3],
      [7, 7]
    ]);
    expect(gomokuModule.isGameOver(hWin)).toBe(true);
    expect(hWin.winner).toBe(0);
    expect(hWin.winningLine).toHaveLength(5);

    // Vertical win for white on col 9
    const vWin = playMoves([
      [0, 0], [3, 9],
      [0, 1], [4, 9],
      [1, 0], [5, 9],
      [1, 1], [6, 9],
      [2, 2], [7, 9]
    ]);
    expect(gomokuModule.isGameOver(vWin)).toBe(true);
    expect(vWin.winner).toBe(1);
    expect(vWin.winningLine).toHaveLength(5);

    // Main diagonal win for black
    const dWin = playMoves([
      [2, 2], [0, 1],
      [3, 3], [0, 2],
      [4, 4], [0, 3],
      [5, 5], [0, 4],
      [6, 6]
    ]);
    expect(dWin.winner).toBe(0);
    expect(dWin.winningLine).toHaveLength(5);

    // Anti-diagonal win for black
    const adWin = playMoves([
      [2, 10], [0, 1],
      [3, 9], [0, 2],
      [4, 8], [0, 3],
      [5, 7], [0, 4],
      [6, 6]
    ]);
    expect(adWin.winner).toBe(0);
    expect(adWin.winningLine).toHaveLength(5);
  });

  it('handles draw when the board becomes full without five-in-a-row', () => {
    const cfg: GomokuConfig = { ...baseConfig, boardSize: 13 };
    const state = gomokuModule.initState(cfg);
    // Pattern: even rows B B W W ..., odd rows W W B B ... (max horizontal=2, vertical=1, diag=2)
    let blackMoves = 0;
    let whiteMoves = 0;
    for (let r = 0; r < 13; r++) {
      for (let c = 0; c < 13; c++) {
        if (r === 12 && c === 12) continue; // leave last cell for final PLACE action
        const isBlack = ((Math.floor(c / 2) + r) % 2) === 0;
        state.board[idxOf(r, c, 13)] = isBlack ? 1 : 2;
        if (isBlack) blackMoves++;
        else whiteMoves++;
      }
    }
    // Equalize or set turn to black at (12, 12)
    state.turn = 0;
    state.moves = Array.from({ length: blackMoves + whiteMoves }, (_, i) => ({
      row: 0,
      col: 0,
      seat: (i % 2) as 0 | 1,
      stone: ((i % 2) + 1) as 1 | 2,
      moveNumber: i + 1
    }));

    const check = gomokuModule.validateAction(state, 0, { type: 'PLACE', row: 12, col: 12 }, cfg);
    expect(check.valid).toBe(true);
    const next = gomokuModule.applyAction(state, 0, { type: 'PLACE', row: 12, col: 12 }, cfg).nextState;
    expect(next.isDraw).toBe(true);
    expect(next.winner).toBeNull();
    expect(gomokuModule.isGameOver(next)).toBe(true);
    expect(gomokuModule.getSettlement(next, cfg).winners).toEqual([]);
  });

  it('supports undo (1-step and 2-step) and resign', () => {
    let state = playMoves([[7, 7], [7, 8], [8, 8]]);
    // Now turn = 1 (white). Black (seat 0) just moved, so seat 0 undoing pops 1 move.
    expect(gomokuModule.validateAction(state, 0, { type: 'UNDO' }, baseConfig).valid).toBe(true);
    state = gomokuModule.applyAction(state, 0, { type: 'UNDO' }, baseConfig).nextState;
    expect(state.moves).toHaveLength(2);
    expect(state.turn).toBe(0);
    expect(state.board[idxOf(8, 8, 15)]).toBe(0);

    // Black moves again, white moves -> turn = 0. Black undoing pops 2 moves (white + black).
    state = gomokuModule.applyAction(state, 0, { type: 'PLACE', row: 8, col: 8 }, baseConfig).nextState;
    state = gomokuModule.applyAction(state, 1, { type: 'PLACE', row: 9, col: 9 }, baseConfig).nextState;
    expect(state.turn).toBe(0);
    state = gomokuModule.applyAction(state, 0, { type: 'UNDO' }, baseConfig).nextState;
    expect(state.moves).toHaveLength(2);
    expect(state.turn).toBe(0);
    expect(state.board[idxOf(9, 9, 15)]).toBe(0);
    expect(state.board[idxOf(8, 8, 15)]).toBe(0);

    // Undo disallowed when config.allowUndo is false
    const noUndoCfg: GomokuConfig = { ...baseConfig, allowUndo: false };
    expect(gomokuModule.validateAction(state, 1, { type: 'UNDO' }, noUndoCfg).valid).toBe(false);

    // Resign
    const resigned = gomokuModule.applyAction(state, 0, { type: 'RESIGN' }, baseConfig).nextState;
    expect(resigned.winner).toBe(1);
    expect(resigned.winReason).toBe('resign');
    expect(gomokuModule.getSettlement(resigned, baseConfig).winners).toEqual([1]);
  });

  it('enforces black forbidden moves (overline, double-four, double-three) while allowing exact five and white freedom', () => {
    const forbiddenCfg: GomokuConfig = { ...baseConfig, forbiddenMoves: true };

    // Overline: 6 stones at (7, 3..8) with gap at (7, 5)
    const stateOver = gomokuModule.initState(forbiddenCfg);
    for (const c of [3, 4, 6, 7, 8]) {
      stateOver.board[idxOf(7, c, 15)] = 1;
    }
    expect(checkBlackForbidden(stateOver.board.slice(), 15, 7, 5)).toBe('overline');
    const overCheck = gomokuModule.validateAction(stateOver, 0, { type: 'PLACE', row: 7, col: 5 }, forbiddenCfg);
    expect(overCheck.valid).toBe(false);
    expect(overCheck.code).toBe('FORBIDDEN_MOVE');

    // Double-four: horizontal 3 + vertical 3 intersecting at (7, 7)
    const stateD4 = gomokuModule.initState(forbiddenCfg);
    for (const [r, c] of [
      [7, 4], [7, 5], [7, 6],
      [4, 7], [5, 7], [6, 7]
    ]) {
      stateD4.board[idxOf(r, c, 15)] = 1;
    }
    expect(checkBlackForbidden(stateD4.board.slice(), 15, 7, 7)).toBe('double_four');

    // Double-three: two open threes intersecting at (7, 7)
    const stateD3 = gomokuModule.initState(forbiddenCfg);
    for (const [r, c] of [
      [7, 5], [7, 6],
      [5, 7], [6, 7]
    ]) {
      stateD3.board[idxOf(r, c, 15)] = 1;
    }
    expect(checkBlackForbidden(stateD3.board.slice(), 15, 7, 7)).toBe('double_three');

    // Exact five overrides double-four / double-three
    const stateExact5 = gomokuModule.initState(forbiddenCfg);
    for (const [r, c] of [
      [7, 3], [7, 4], [7, 5], [7, 6], // 4 in a row -> (7,7) makes exact 5!
      [5, 7], [6, 7] // plus a three vertically
    ]) {
      stateExact5.board[idxOf(r, c, 15)] = 1;
    }
    expect(checkBlackForbidden(stateExact5.board.slice(), 15, 7, 7)).toBeNull();
    expect(gomokuModule.validateAction(stateExact5, 0, { type: 'PLACE', row: 7, col: 7 }, forbiddenCfg).valid).toBe(true);

    // White can play overline freely and win
    const stateWhite = gomokuModule.initState(forbiddenCfg);
    stateWhite.turn = 1;
    for (const c of [3, 4, 6, 7, 8]) {
      stateWhite.board[idxOf(7, c, 15)] = 2;
    }
    const whiteWin = gomokuModule.applyAction(stateWhite, 1, { type: 'PLACE', row: 7, col: 5 }, forbiddenCfg).nextState;
    expect(whiteWin.winner).toBe(1);
  });

  it('AI plays center first, takes winning move, blocks opponent 4, and completes full AI game', () => {
    const empty = gomokuModule.initState(baseConfig);
    expect(gomokuModule.computeAiAction(empty, 0, baseConfig)).toEqual({ type: 'PLACE', row: 7, col: 7 });

    // AI takes immediate winning move
    const winSetup = playMoves([
      [7, 4], [0, 0],
      [7, 5], [0, 1],
      [7, 6], [0, 2],
      [7, 7], [0, 3]
    ]);
    const aiWin = gomokuModule.computeAiAction(winSetup, 0, baseConfig);
    expect(aiWin?.type).toBe('PLACE');
    if (aiWin?.type === 'PLACE') {
      expect(aiWin.row).toBe(7);
      expect(aiWin.col === 3 || aiWin.col === 8).toBe(true);
    }

    // AI (white) blocks black's open four
    const blockSetup = playMoves([
      [7, 4], [0, 0],
      [7, 5], [0, 1],
      [7, 6], [0, 2],
      [7, 7]
    ]);
    const aiBlock = gomokuModule.computeAiAction(blockSetup, 1, baseConfig);
    expect(aiBlock?.type).toBe('PLACE');
    if (aiBlock?.type === 'PLACE') {
      expect(aiBlock.row).toBe(7);
      expect(aiBlock.col === 3 || aiBlock.col === 8).toBe(true);
    }

    // Full AI vs AI game on 13x13 with forbidden moves enabled
    const simCfg: GomokuConfig = { boardSize: 13, aiLevel: 'medium', allowUndo: true, forbiddenMoves: true };
    let sim = gomokuModule.initState(simCfg);
    for (let step = 0; step < 169 && !gomokuModule.isGameOver(sim); step++) {
      const seat = sim.turn;
      const action = gomokuModule.computeAiAction(sim, seat, simCfg);
      expect(action).not.toBeNull();
      expect(gomokuModule.validateAction(sim, seat, action!, simCfg).valid).toBe(true);
      sim = gomokuModule.applyAction(sim, seat, action!, simCfg).nextState;
    }
    expect(gomokuModule.isGameOver(sim)).toBe(true);
  });

  it('runs end-to-end inside HostServer and GameClient', async () => {
    const bridge = new InProcessBridge();
    const host = new HostServer(bridge, {
      roomId: '8888',
      gameId: 'gomoku',
      hostPlayerId: 'p0',
      hostNickname: '棋手甲',
      hostAvatar: 'av1',
      inviteToken: 'tok8888',
      aiDelayMs: 10
    });
    await host.start();

    const client = new GameClient({
      playerId: 'p0',
      nickname: '棋手甲',
      avatar: 'av1',
      roomId: '8888',
      inviteToken: 'tok8888',
      createTransport: () => bridge.createClientTransport()
    });

    let latest: StateSnapshotPayload | null = null;
    client.onSnapshot = (snap) => {
      latest = snap;
    };
    await client.connect();
    await client.sendRequest('START_GAME', { autoFillAi: true });
    await new Promise((r) => setTimeout(r, 30));

    const snapBefore = latest as StateSnapshotPayload | null;
    expect(snapBefore?.room.seats).toHaveLength(2);
    await client.sendRequest('GAME_ACTION', { type: 'PLACE', row: 7, col: 7 });
    await new Promise((r) => setTimeout(r, 80));

    const snapAfter = latest as StateSnapshotPayload | null;
    const view = snapAfter!.gameView as GomokuState;
    expect(view.moves.length).toBeGreaterThanOrEqual(2);
    expect(view.turn).toBe(0);

    client.disconnect();
    await host.stop();
  });

  it('handles all-forbidden black board without deadlocking AI or engine', () => {
    const forbiddenCfg: GomokuConfig = { ...baseConfig, boardSize: 13, forbiddenMoves: true };
    const state = gomokuModule.initState(forbiddenCfg);
    const size = 13;

    // Fill board with alternating 2-stone stripes so no 5-in-a-row exists anywhere
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const block = Math.floor(c / 2) + r;
        state.board[idxOf(r, c, size)] = block % 2 === 0 ? 1 : 2;
      }
    }
    // Create an overline trap at (0, 5): 3 black stones left + 3 black stones right
    for (const c of [2, 3, 4, 6, 7, 8]) {
      state.board[idxOf(0, c, size)] = 1;
    }
    state.board[idxOf(0, 5, size)] = 0; // only empty cell, overline forbidden for black
    state.moves = [{ row: 1, col: 0, seat: 1, stone: 2, moveNumber: 1 }];
    state.turn = 0;

    expect(checkBlackForbidden(state.board.slice(), size, 0, 5)).toBe('overline');
    const aiAction = gomokuModule.computeAiAction(state, 0, forbiddenCfg);
    expect(aiAction).toEqual({ type: 'RESIGN' });
    expect(gomokuModule.validateAction(state, 0, aiAction!, forbiddenCfg).valid).toBe(true);

    // Also verify engine settles immediately if White leaves Black with only forbidden empty cells
    state.board[idxOf(1, 0, size)] = 0;
    state.turn = 1;
    const afterWhite = gomokuModule.applyAction(state, 1, { type: 'PLACE', row: 1, col: 0 }, forbiddenCfg).nextState;
    expect(gomokuModule.isGameOver(afterWhite)).toBe(true);
    expect(afterWhite.winner).toBe(1);
  });

  it('takes immediate winning move even when an opponent threat cell has higher combined heuristic', () => {
    const hardCfg: GomokuConfig = { ...baseConfig, aiLevel: 'hard', forbiddenMoves: false };
    const state = gomokuModule.initState(hardCfg);
    // Black (seat 0) has 4 in a row at row 7 (cols 4..7), open at col 3 (immediate win!)
    // White (seat 1) has 4 in a row at row 5 (cols 4..7) intersecting Black's own live-3 at col 3
    for (const c of [4, 5, 6, 7]) {
      state.board[idxOf(7, c, 15)] = 1;
      state.board[idxOf(5, c, 15)] = 2;
    }
    state.board[idxOf(7, 8, 15)] = 2; // cap right side so (7,3) is the single win
    state.moves = [{ row: 5, col: 7, seat: 1, stone: 2, moveNumber: 9 }];
    state.turn = 0;

    const action = gomokuModule.computeAiAction(state, 0, hardCfg);
    expect(action).toEqual({ type: 'PLACE', row: 7, col: 3 });
  });
});
