import { describe, expect, it } from 'vitest';
import { GameClient } from '@/network/client/GameClient';
import { HostServer } from '@/network/host/HostServer';
import { InProcessBridge } from '@/network/transport/InProcessTransport';
import type { StateSnapshotPayload } from '@/core/protocol/types';
import { checkersModule, type CheckersConfig, type CheckersState } from '../../src/games/checkers';
import {
  CORNER_HOLES,
  HOLES,
  TOTAL_HOLES,
  getGoalCorner,
  getLegalTargets,
  holeAt
} from '../../src/games/checkers/engine/board';

const cfg2: CheckersConfig = { playerCount: 2, aiLevel: 'medium', superJump: false, allowUndo: true };
const cfg3: CheckersConfig = { playerCount: 3, aiLevel: 'medium', superJump: false, allowUndo: true };

describe('Checkers GameModule', () => {
  it('constructs a symmetric 121-hole hexagram star board with 10 holes per corner', () => {
    expect(TOTAL_HOLES).toBe(121);
    expect(HOLES).toHaveLength(121);
    for (let corner = 0; corner < 6; corner++) {
      expect(CORNER_HOLES[corner]).toHaveLength(10);
    }

    const s2 = checkersModule.initState(cfg2);
    expect(s2.board.filter((v) => v === 0)).toHaveLength(10);
    expect(s2.board.filter((v) => v === 1)).toHaveLength(10);
    expect(s2.board.filter((v) => v === -1)).toHaveLength(101);

    const s6 = checkersModule.initState({ ...cfg2, playerCount: 6 });
    expect(s6.board.filter((v) => v >= 0)).toHaveLength(60);
  });

  it('computes classic adjacent steps, multi-hop chains, and symmetric super-jumps', () => {
    const empty = Array<number>(TOTAL_HOLES).fill(-1);
    const origin = holeAt(0, 2)!;
    const pivot1 = holeAt(0, 1)!;
    const pivot2 = holeAt(0, -1)!;
    const expectedMid = holeAt(0, 0)!;
    const expectedEnd = holeAt(0, -2)!;

    empty[origin] = 0;
    empty[pivot1] = 1;
    empty[pivot2] = 1;

    const classic = getLegalTargets(empty, origin, false);
    expect(classic.get(expectedEnd)).toEqual([origin, expectedMid, expectedEnd]);

    // Super-jump across a gap of 2 steps: origin (0,3) -> pivot (0,1) -> land (0,-1)
    const emptySuper = Array<number>(TOTAL_HOLES).fill(-1);
    const sOrigin = holeAt(0, 3)!;
    const sPivot = holeAt(0, 1)!;
    const sLand = holeAt(0, -1)!;
    emptySuper[sOrigin] = 0;
    emptySuper[sPivot] = 1;

    expect(getLegalTargets(emptySuper, sOrigin, false).has(sLand)).toBe(false);
    expect(getLegalTargets(emptySuper, sOrigin, true).get(sLand)).toEqual([sOrigin, sLand]);
  });

  it('detects win when all 10 marbles reach the opposite goal corner, and supports undo & resign', () => {
    const state = checkersModule.initState(cfg2);
    // Clear seat 0 and place 9 marbles in goal corner (corner 3) + 1 adjacent outside
    for (let i = 0; i < TOTAL_HOLES; i++) {
      if (state.board[i] === 0) state.board[i] = -1;
    }
    const goalCorner = getGoalCorner(state.seatCorners[0]);
    const goalHoles = CORNER_HOLES[goalCorner];
    // Pick the deepest 9 goal holes and leave the shallowest goal hole empty
    const sortedGoals = [...goalHoles].sort((a, b) => HOLES[a].r - HOLES[b].r);
    for (let i = 0; i < 9; i++) {
      state.board[sortedGoals[i]] = 0;
    }
    const lastGoalHole = sortedGoals[9];
    state.board[lastGoalHole] = -1;
    const entryFrom = holeAt(HOLES[lastGoalHole].q, HOLES[lastGoalHole].r + 1)!;
    state.board[entryFrom] = 0;

    // Test undo before winning
    const movedOnce = checkersModule.applyAction(
      checkersModule.initState(cfg2),
      0,
      { type: 'MOVE', from: CORNER_HOLES[0][0], to: holeAt(HOLES[CORNER_HOLES[0][0]].q, HOLES[CORNER_HOLES[0][0]].r - 1)! },
      cfg2
    );
    // Pick an actual legal move from initial state
    const init = checkersModule.initState(cfg2);
    const legalFromFront = CORNER_HOLES[0]
      .map((from) => ({ from, targets: Array.from(getLegalTargets(init.board, from, false).keys()) }))
      .find((x) => x.targets.length > 0)!;
    const afterMove = checkersModule.applyAction(
      init,
      0,
      { type: 'MOVE', from: legalFromFront.from, to: legalFromFront.targets[0] },
      cfg2
    ).nextState;
    expect(afterMove.turn).toBe(1);
    const afterUndo = checkersModule.applyAction(afterMove, 0, { type: 'UNDO' }, cfg2).nextState;
    expect(afterUndo.turn).toBe(0);
    expect(afterUndo.board).toEqual(init.board);

    // Unused movedOnce var check eliminated cleanly
    void movedOnce;

    // Test win on entering 10th goal hole
    expect(checkersModule.validateAction(state, 0, { type: 'MOVE', from: entryFrom, to: lastGoalHole }, cfg2).valid).toBe(
      true
    );
    const won = checkersModule.applyAction(state, 0, { type: 'MOVE', from: entryFrom, to: lastGoalHole }, cfg2).nextState;
    expect(checkersModule.isGameOver(won)).toBe(true);
    expect(won.winner).toBe(0);
    expect(checkersModule.getSettlement(won, cfg2).winners).toEqual([0]);

    // Test resign
    const resigned = checkersModule.applyAction(init, 0, { type: 'RESIGN' }, cfg2).nextState;
    expect(resigned.winner).toBe(1);
    expect(resigned.winReason).toBe('resign');
  });

  it('AI completes full 2-player and 3-player games legally', () => {
    for (const cfg of [cfg2, cfg3]) {
      let state = checkersModule.initState(cfg);
      for (let ply = 0; ply < 500 && !checkersModule.isGameOver(state); ply++) {
        const seat = state.turn;
        const action = checkersModule.computeAiAction(state, seat, cfg);
        expect(action).not.toBeNull();
        expect(checkersModule.validateAction(state, seat, action!, cfg).valid).toBe(true);
        state = checkersModule.applyAction(state, seat, action!, cfg).nextState;
      }
      expect(checkersModule.isGameOver(state)).toBe(true);
    }
  });

  it('configures initial playerCount (2/3/6) on creation and locks rules thereafter', async () => {
    const bridge = new InProcessBridge();
    const host = new HostServer(bridge, {
      roomId: '6060',
      gameId: 'checkers',
      hostPlayerId: 'p0',
      hostNickname: '星主',
      hostAvatar: 'av1',
      inviteToken: 'tok6060',
      config: { playerCount: 3 },
      aiDelayMs: 10
    });
    await host.start();

    const client = new GameClient({
      playerId: 'p0',
      nickname: '星主',
      avatar: 'av1',
      roomId: '6060',
      inviteToken: 'tok6060',
      createTransport: () => bridge.createClientTransport()
    });

    let latest: StateSnapshotPayload | null = null;
    client.onSnapshot = (s) => {
      latest = s;
    };
    await client.connect();
    await new Promise((r) => setTimeout(r, 20));
    const snapRoom = latest as StateSnapshotPayload | null;
    expect(snapRoom?.room.seats).toHaveLength(3);

    // Rules are locked once the room is created
    await expect(client.sendRequest('UPDATE_RULES', { config: { playerCount: 2 } })).rejects.toThrow(
      /房间创建后不可修改规则/
    );
    await new Promise((r) => setTimeout(r, 20));
    const snapUnchanged = latest as StateSnapshotPayload | null;
    expect(snapUnchanged?.room.seats).toHaveLength(3);

    await client.sendRequest('START_GAME', { autoFillAi: true });
    await new Promise((r) => setTimeout(r, 30));

    const started = latest as StateSnapshotPayload | null;
    const view = started!.gameView as CheckersState;
    expect(view.playerCount).toBe(3);
    expect(view.turn).toBe(0);

    client.disconnect();
    await host.stop();

    // Verify a room created with playerCount: 2 initializes 2 seats and starts a 2-player game
    const bridge2 = new InProcessBridge();
    const host2 = new HostServer(bridge2, {
      roomId: '6061',
      gameId: 'checkers',
      hostPlayerId: 'p0',
      hostNickname: '星主',
      hostAvatar: 'av1',
      inviteToken: 'tok6061',
      config: { playerCount: 2 },
      aiDelayMs: 10
    });
    await host2.start();

    const client2 = new GameClient({
      playerId: 'p0',
      nickname: '星主',
      avatar: 'av1',
      roomId: '6061',
      inviteToken: 'tok6061',
      createTransport: () => bridge2.createClientTransport()
    });
    let latest2: StateSnapshotPayload | null = null;
    client2.onSnapshot = (s) => {
      latest2 = s;
    };
    await client2.connect();
    await new Promise((r) => setTimeout(r, 20));
    expect((latest2 as StateSnapshotPayload | null)?.room.seats).toHaveLength(2);

    await client2.sendRequest('START_GAME', { autoFillAi: true });
    await new Promise((r) => setTimeout(r, 30));
    const view2 = (latest2 as StateSnapshotPayload | null)!.gameView as CheckersState;
    expect(view2.playerCount).toBe(2);
    expect(view2.turn).toBe(0);

    client2.disconnect();
    await host2.stop();
  });

  it('treats starting hole as vacated during superJump multi-hop BFS and rejects invalid seatIndex', () => {
    // 1. Ghost-pivot regression: must not jump over its own vacated origin (0,0) from (0,2) to (0,-2)
    const ghostBoard = Array<number>(TOTAL_HOLES).fill(-1);
    const from = holeAt(0, 0)!;
    ghostBoard[from] = 0;
    ghostBoard[holeAt(1, 0)!] = 1;
    ghostBoard[holeAt(1, 1)!] = 1;
    const ghostTargets = getLegalTargets(ghostBoard, from, true);
    expect(ghostTargets.has(holeAt(0, 2)!)).toBe(true);
    expect(ghostTargets.has(holeAt(0, -2)!)).toBe(false);

    // 2. Self-blocking regression: must allow landing across vacated origin (0,0) from (0,4) -> (0,-2) over pivot (0,1)
    const unblockBoard = Array<number>(TOTAL_HOLES).fill(-1);
    unblockBoard[from] = 0;
    unblockBoard[holeAt(1, 0)!] = 1;
    unblockBoard[holeAt(2, 1)!] = 1;
    unblockBoard[holeAt(1, 3)!] = 1;
    unblockBoard[holeAt(0, 1)!] = 1;
    const unblockTargets = getLegalTargets(unblockBoard, from, true);
    expect(unblockTargets.has(holeAt(0, 4)!)).toBe(true);
    expect(unblockTargets.has(holeAt(0, -2)!)).toBe(true);

    // 3. Reject NaN and fractional seatIndex in validateCheckersAction
    const init = checkersModule.initState(cfg2);
    expect(checkersModule.validateAction(init, Number.NaN, { type: 'RESIGN' }, cfg2).valid).toBe(false);
    expect(checkersModule.validateAction(init, 0.5, { type: 'RESIGN' }, cfg2).valid).toBe(false);
  });
});
