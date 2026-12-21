<template>
  <main v-if="room && state" class="star-room safe-area-pad" :data-room-theme="boardTheme">
    <section class="layout">
      <!-- Header -->
      <header class="top-bar">
        <button type="button" class="icon-btn" aria-label="退出对局" @click="dialog = 'leave'">
          <ChevronLeft class="w-5 h-5" />
        </button>

        <div class="title-wrap">
          <h1 class="title-text">跳棋</h1>
          <span class="rule-pill">
            {{ state.playerCount }}人 · {{ rules.superJump ? '长跳' : '经典' }}
          </span>
        </div>

        <div class="header-tools">
          <GameChatControl variant="light-table" />
          <BgmControl variant="light-table" />
          <button
            type="button"
            class="icon-btn"
            :aria-label="`切换棋盘皮肤（当前：${themeLabel}）`"
            :title="`棋盘皮肤：${themeLabel}`"
            @click="cycleTheme"
          >
            <Palette class="w-4 h-4" />
          </button>
          <button type="button" class="icon-btn" aria-label="玩法说明" @click="dialog = 'rules'">
            <CircleHelp class="w-4 h-4" />
          </button>
        </div>
      </header>

      <!-- Player Progress Chips -->
      <div class="players-grid" :class="`cols-${state.playerCount}`">
        <div
          v-for="(corner, seatIdx) in state.seatCorners"
          :key="seatIdx"
          class="player-chip"
          :class="{
            active: !isGameOver && state.turn === seatIdx,
            winner: isGameOver && state.winner === seatIdx,
            'z-30': Boolean(store.activeSeatBubbles[seatIdx])
          }"
          :style="{ '--chip-color': CORNER_META[corner].color }"
        >
          <SeatChatBubble :seat-index="seatIdx" :placement="seatBubblePlacement(seatIdx)" />
          <span
            class="marble-dot"
            :style="{
              background: `radial-gradient(circle at 35% 30%, #fff, ${CORNER_META[corner].light} 30%, ${CORNER_META[corner].color} 72%, ${CORNER_META[corner].dark})`
            }"
          />
          <span class="chip-name truncate">
            {{ seatIdx === store.mySeat ? `我·${CORNER_META[corner].name}` : room.seats[seatIdx]?.nickname ?? CORNER_META[corner].name }}
          </span>
          <span class="chip-score">{{ goalCount(seatIdx, corner) }}/10</span>
        </div>
      </div>

      <!-- Star Board -->
      <div class="board-stage">
        <CheckersBoard
          :state="state"
          :my-seat="store.mySeat"
          :active="canAct"
          :theme="boardTheme"
          :super-jump="rules.superJump"
          @move="handleMove"
          @busy="busy = $event"
        />
      </div>

      <!-- Controls Dock -->
      <footer class="control-dock" :class="{ 'my-turn': canAct }">
        <div class="status-row">
          <span
            class="status-dot"
            :class="{ pulse: canAct }"
            :style="{ backgroundColor: CORNER_META[state.seatCorners[state.turn]].color }"
          />
          <div class="min-w-0 flex-1">
            <div class="status-title truncate flex items-center gap-1.5">
              <span v-if="canAct" class="my-turn-pill">轮到你</span>
              <span class="truncate">{{ statusHeadline }}</span>
            </div>
            <p class="status-msg truncate" aria-live="polite">{{ state.message }}</p>
          </div>
          <span class="move-counter">第 {{ state.moves.length }} 步</span>
        </div>

        <div v-if="isGameOver && reviewMode" class="review-bar">
          <span class="text-xs font-semibold">正在查看终局星盘</span>
          <div class="flex gap-2">
            <button type="button" class="dock-btn subtle" @click="reviewMode = false">查看结算</button>
            <button
              v-if="store.isHost"
              type="button"
              class="dock-btn primary"
              :disabled="sending"
              @click="restartGame"
            >
              再来一局
            </button>
          </div>
        </div>

        <div v-else class="actions-row">
          <button type="button" class="dock-btn" :disabled="!canUndo" @click="sendAction({ type: 'UNDO' })">
            <Undo2 class="w-4 h-4" />
            <span>悔棋</span>
          </button>
          <button
            type="button"
            class="dock-btn danger"
            :disabled="isGameOver || sending || !isSeatedPlayer"
            @click="dialog = 'resign'"
          >
            <Flag class="w-4 h-4" />
            <span>认输</span>
          </button>
        </div>
      </footer>
    </section>

    <TurnAlert
      :active="canAct"
      title="轮到你走棋"
      :subtitle="`${CORNER_META[state.seatCorners[state.turn]].name}行动`"
      accent="amber"
    />

    <!-- Dialogs -->
    <div v-if="showModal" class="modal-backdrop" role="dialog" aria-modal="true">
      <section class="modal-card animate-pop-in">
        <template v-if="dialog === 'rules'">
          <h2 class="modal-title">跳棋规则与星盘设置</h2>
          <div class="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between px-1">
            <span>当前星盘皮肤</span>
            <button type="button" class="text-rose-600 dark:text-rose-400 font-semibold underline" @click="cycleTheme">
              {{ themeLabel }}（点击切换）
            </button>
          </div>
          <CheckersRulesForm :model-value="rules" readonly />
          <button type="button" class="modal-btn primary" @click="dialog = null">知道了</button>
        </template>

        <template v-else-if="dialog === 'leave'">
          <h2 class="modal-title">{{ store.isHost ? '退出并关闭房间？' : '退出当前对局？' }}</h2>
          <p class="modal-desc">退出后将返回随聚游戏大厅。</p>
          <div class="modal-actions">
            <button type="button" class="modal-btn primary" @click="dialog = null">继续游戏</button>
            <button type="button" class="modal-btn secondary" @click="leaveGame">确认退出</button>
          </div>
        </template>

        <template v-else-if="dialog === 'resign'">
          <h2 class="modal-title">确认认输？</h2>
          <p class="modal-desc">认输后本局将立即结算名次。</p>
          <div class="modal-actions">
            <button type="button" class="modal-btn primary" @click="dialog = null">继续游戏</button>
            <button type="button" class="modal-btn danger" @click="confirmResign">确认认输</button>
          </div>
        </template>

        <template v-else-if="isGameOver && !busy && !reviewMode">
          <div class="trophy-seal">
            <Trophy class="w-9 h-9 text-amber-500" />
          </div>
          <h2 class="modal-title">{{ store.settlement?.summary || state.message }}</h2>
          <div class="settlement-list">
            <div
              v-for="row in store.settlement?.rankings ?? []"
              :key="row.seatIndex"
              class="settlement-row"
              :class="{ highlight: row.seatIndex === store.mySeat }"
            >
              <span class="rank-badge">{{ row.rank }}</span>
              <span class="flex-1 font-semibold truncate">
                {{ room.seats[row.seatIndex]?.nickname ?? CORNER_META[state.seatCorners[row.seatIndex]].name }}
              </span>
              <span class="text-xs opacity-80">{{ row.label }}</span>
            </div>
          </div>
          <div class="modal-actions">
            <button type="button" class="modal-btn secondary" @click="reviewMode = true">查看棋盘</button>
            <button
              v-if="store.isHost"
              type="button"
              class="modal-btn primary"
              :disabled="sending"
              @click="restartGame"
            >
              再来一局
            </button>
            <button v-else type="button" class="modal-btn primary" @click="leaveGame">返回大厅</button>
          </div>
          <button v-if="store.isHost" type="button" class="modal-btn ghost" @click="leaveGame">
            返回大厅
          </button>
          <p v-else class="text-center text-xs text-slate-400">等待房主开启下一局</p>
        </template>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ChevronLeft, CircleHelp, Flag, Palette, Trophy, Undo2 } from 'lucide-vue-next';
import { useAppStore } from '@/stores/app';
import { useRoomStore } from '@/stores/room';
import BgmControl from '@/components/BgmControl.vue';
import GameChatControl from '@/components/GameChatControl.vue';
import SeatChatBubble from '@/components/SeatChatBubble.vue';
import TurnAlert from '@/components/TurnAlert.vue';
import { soundEngine } from '@/utils/sound';
import CheckersBoard from '../components/CheckersBoard.vue';
import CheckersRulesForm from '../components/CheckersRulesForm.vue';
import { countInGoal } from '../engine/board';
import { CORNER_META, normalizeCheckersConfig } from '../rules/config';
import type { CheckersAction, CheckersState, CheckersTheme } from '../types';

const router = useRouter();
const appStore = useAppStore();
const store = useRoomStore();

const room = computed(() => store.room);
const state = shallowRef(store.gameView as CheckersState);
const rules = computed(() => normalizeCheckersConfig(room.value?.config));

const THEME_ORDER: CheckersTheme[] = ['rosewood', 'midnight', 'jade'];
const THEME_NAMES: Record<CheckersTheme, string> = {
  rosewood: '花梨星盘',
  midnight: '星河暗夜',
  jade: '白玉青岚'
};

const boardTheme = ref<CheckersTheme>('rosewood');
const dialog = ref<'rules' | 'leave' | 'resign' | null>(null);
const busy = ref(false);
const sending = ref(false);
const reviewMode = ref(false);
const recordedSerial = ref<number | null>(null);
const matchStartedAt = ref(Date.now());

const themeLabel = computed(() => THEME_NAMES[boardTheme.value]);
const isGameOver = computed(() => state.value.winner !== null || store.isGameOver);
const isSeatedPlayer = computed(
  () => store.mySeat !== null && store.mySeat >= 0 && store.mySeat < state.value.playerCount
);
const myTurn = computed(() => isSeatedPlayer.value && state.value.turn === store.mySeat);
const canAct = computed(() => myTurn.value && !busy.value && !sending.value && !isGameOver.value);

const canUndo = computed(() => {
  if (!rules.value.allowUndo || isGameOver.value || busy.value || sending.value || !isSeatedPlayer.value) {
    return false;
  }
  const seat = store.mySeat!;
  const moves = state.value.moves;
  if (moves.length === 0) return false;
  if (moves[moves.length - 1].seat === seat) return true;
  return state.value.turn === seat && moves.some((m) => m.seat === seat);
});

const statusHeadline = computed(() => {
  if (isGameOver.value) return store.settlement?.summary || state.value.message;
  if (busy.value) return '弹珠飞跃中…';
  const sideName = CORNER_META[state.value.seatCorners[state.value.turn]].name;
  if (!isSeatedPlayer.value) return `${sideName}回合`;
  return myTurn.value ? `轮到你 · ${sideName}行动` : `等待${sideName}思考…`;
});

const showModal = computed(() => Boolean(dialog.value) || (isGameOver.value && !busy.value && !reviewMode.value));

// Keep animation visible before applying subsequent AI snapshots
watch(
  [() => store.gameView, busy],
  ([snapshot, animating]) => {
    if (!animating && snapshot) {
      const prev = state.value;
      const next = snapshot as CheckersState;
      state.value = next;

      if (next.serial !== prev.serial) {
        if (next.moves.length === 0) {
          reviewMode.value = false;
          recordedSerial.value = null;
          matchStartedAt.value = Date.now();
        } else if (next.moves.length < prev.moves.length) {
          soundEngine.playUndo();
        }
        if (next.winner !== null && recordedSerial.value !== next.serial) {
          recordedSerial.value = next.serial;
          reviewMode.value = false;
          soundEngine.playWin();
          void recordMatchToLocal(next);
        }
      }
    }
  },
  { immediate: true }
);

function seatBubblePlacement(seatIdx: number) {
  if (state.value.playerCount === 2) return seatIdx === 0 ? 'below-start' : 'below-end';
  const col = seatIdx % 3;
  if (col === 0) return 'below-start';
  if (col === 2) return 'below-end';
  return 'below';
}

function goalCount(seat: number, corner: number): number {
  return countInGoal(state.value.board, seat, corner);
}

function cycleTheme() {
  const idx = THEME_ORDER.indexOf(boardTheme.value);
  boardTheme.value = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
}

async function handleMove(payload: { from: number; to: number }) {
  await sendAction({ type: 'MOVE', from: payload.from, to: payload.to });
}

async function sendAction(action: CheckersAction) {
  if (sending.value) return;
  sending.value = true;
  try {
    await store.client?.sendRequest('GAME_ACTION', action);
  } catch (err) {
    soundEngine.playError();
    store.errorMessage = err instanceof Error ? err.message : '操作失败';
  } finally {
    sending.value = false;
  }
}

async function confirmResign() {
  dialog.value = null;
  await sendAction({ type: 'RESIGN' });
}

async function restartGame() {
  sending.value = true;
  try {
    reviewMode.value = false;
    await store.client?.sendRequest('START_GAME', { autoFillAi: true });
  } catch (err) {
    store.errorMessage = err instanceof Error ? err.message : '无法重新开局';
  } finally {
    sending.value = false;
  }
}

async function leaveGame() {
  const shouldRelease = store.isHost && store.localServicesStarted;
  await store.leaveRoomCleanup(shouldRelease);
  await router.replace('/');
}

async function recordMatchToLocal(finalState: CheckersState) {
  if (!room.value || !isSeatedPlayer.value) return;
  const myResult = finalState.winner === store.mySeat ? 'win' : 'lose';
  try {
    await appStore.recordMatch(
      {
        id: `checkers_${room.value.roomId}_${Date.now()}`,
        gameId: 'checkers',
        gameName: '跳棋',
        roomId: room.value.roomId,
        timestamp: Date.now(),
        durationMs: Math.max(1000, Date.now() - matchStartedAt.value),
        players: room.value.seats.slice(0, finalState.playerCount).map((s, idx) => ({
          playerId: s.playerId ?? `seat_${idx}`,
          nickname: s.nickname,
          seat: idx,
          isAi: s.isAi,
          rank: finalState.winner === idx ? 1 : 2
        })),
        winnerSummary: store.settlement?.summary || finalState.message,
        myResult
      },
      { isFirstPlace: myResult === 'win' }
    );
  } catch {
    // ignore storage errors
  }
}
</script>

<style scoped>
.star-room {
  min-height: 100dvh;
  position: relative;
  overflow: hidden;
  display: grid;
  place-items: center;
  color: #362012;
  background: radial-gradient(circle at 24% 18%, #fdf5e8 0%, #f1dec0 52%, #dfc399 100%);
  transition: background 0.35s ease, color 0.35s ease;
}

.star-room[data-room-theme='midnight'] {
  color: #eef2ff;
  background: radial-gradient(circle at 24% 18%, #202348 0%, #131530 55%, #090b1a 100%);
}

.star-room[data-room-theme='jade'] {
  color: #1c382f;
  background: radial-gradient(circle at 24% 18%, #f1f8f4 0%, #dbece3 55%, #c2dcd0 100%);
}

.layout {
  position: relative;
  width: min(98vw, calc(100dvh - 190px - var(--safe-top) - var(--safe-bottom)), 690px);
  min-width: min(96vw, 330px);
  display: grid;
  gap: 8px;
  padding: 6px 0 10px;
  grid-template-areas:
    'header'
    'players'
    'board'
    'footer';
}

.top-bar {
  grid-area: header;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
}

.title-text {
  font-size: 21px;
  font-weight: 900;
  letter-spacing: 3px;
}

.rule-pill {
  font-size: 11px;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 999px;
  background: rgba(190, 24, 93, 0.12);
  border: 1px solid rgba(190, 24, 93, 0.25);
}

.star-room[data-room-theme='midnight'] .rule-pill {
  background: rgba(129, 140, 248, 0.18);
  border-color: rgba(165, 180, 252, 0.3);
  color: #c7d2fe;
}

.header-tools {
  display: flex;
  align-items: center;
  gap: 6px;
}

.icon-btn {
  width: 36px;
  height: 36px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.68);
  border: 1px solid rgba(100, 60, 30, 0.15);
  backdrop-filter: blur(8px);
}

.star-room[data-room-theme='midnight'] .icon-btn {
  background: rgba(255, 255, 255, 0.1);
  border-color: rgba(255, 255, 255, 0.16);
  color: #eef2ff;
}

.players-grid {
  grid-area: players;
  position: relative;
  z-index: 25;
  display: grid;
  gap: 6px;
}

.players-grid.cols-2 {
  grid-template-columns: repeat(2, 1fr);
}

.players-grid.cols-3,
.players-grid.cols-6 {
  grid-template-columns: repeat(3, 1fr);
}

.player-chip {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.72);
  border: 1.5px solid transparent;
  font-size: 11px;
  min-width: 0;
  transition: border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}

.star-room[data-room-theme='midnight'] .player-chip {
  background: rgba(30, 33, 66, 0.8);
}

.player-chip.active {
  border-color: var(--chip-color);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);
  transform: translateY(-1px);
}

.player-chip.winner {
  border-color: #f59e0b;
}

.marble-dot {
  width: 15px;
  height: 15px;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
}

.chip-name {
  font-weight: 700;
  flex: 1;
}

.chip-score {
  font-weight: 800;
  opacity: 0.78;
  flex-shrink: 0;
}

.board-stage {
  grid-area: board;
}

.control-dock {
  grid-area: footer;
  border-radius: 22px;
  padding: 12px 14px;
  background: rgba(255, 255, 255, 0.82);
  border: 1.5px solid rgba(100, 60, 30, 0.14);
  backdrop-filter: blur(12px);
  box-shadow: 0 10px 26px rgba(25, 15, 10, 0.12);
  display: grid;
  gap: 10px;
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.control-dock.my-turn {
  border-color: #f59e0b;
  box-shadow: 0 0 0 2px rgba(245, 158, 11, 0.25), 0 10px 26px rgba(245, 158, 11, 0.18);
}

.my-turn-pill {
  padding: 1px 7px;
  border-radius: 999px;
  background: linear-gradient(135deg, #fbbf24, #f59e0b);
  color: #0f172a;
  font-size: 10px;
  font-weight: 900;
  flex-shrink: 0;
  animation: pulse 1.6s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}

.star-room[data-room-theme='midnight'] .control-dock {
  background: rgba(24, 27, 56, 0.88);
  border-color: rgba(255, 255, 255, 0.12);
}

.status-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.status-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.status-dot.pulse {
  box-shadow: 0 0 0 4px rgba(245, 158, 11, 0.25);
}

.status-title {
  font-size: 14px;
  font-weight: 800;
}

.status-msg {
  font-size: 12px;
  opacity: 0.75;
}

.move-counter {
  font-size: 11px;
  font-weight: 700;
  padding: 4px 9px;
  border-radius: 10px;
  background: rgba(100, 60, 30, 0.08);
  flex-shrink: 0;
}

.star-room[data-room-theme='midnight'] .move-counter {
  background: rgba(255, 255, 255, 0.1);
}

.review-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 14px;
  background: rgba(245, 158, 11, 0.14);
}

.actions-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.dock-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 12px;
  border-radius: 14px;
  font-size: 12px;
  font-weight: 700;
  background: rgba(100, 60, 30, 0.09);
}

.star-room[data-room-theme='midnight'] .dock-btn {
  background: rgba(255, 255, 255, 0.1);
  color: #eef2ff;
}

.dock-btn.primary {
  background: linear-gradient(135deg, #e11d48, #be123c);
  color: #ffffff;
}

.dock-btn.subtle {
  background: rgba(255, 255, 255, 0.75);
  color: #362012;
}

.dock-btn.danger {
  color: #be123c;
  background: rgba(225, 29, 72, 0.12);
}

.star-room[data-room-theme='midnight'] .dock-btn.danger {
  color: #fda4af;
  background: rgba(244, 63, 94, 0.18);
}

.dock-btn:disabled {
  opacity: 0.42;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(10, 10, 18, 0.55);
  backdrop-filter: blur(6px);
  display: grid;
  place-items: center;
  padding: 16px;
}

.modal-card {
  width: min(92vw, 390px);
  max-height: 90dvh;
  overflow-y: auto;
  border-radius: 26px;
  padding: 22px;
  background: #fffdf9;
  color: #1e293b;
  box-shadow: 0 24px 48px rgba(0, 0, 0, 0.35);
  display: grid;
  gap: 14px;
}

:global(html.dark) .modal-card {
  background: #0f172a;
  color: #f1f5f9;
  border: 1px solid #1e293b;
}

.modal-title {
  text-align: center;
  font-size: 19px;
  font-weight: 900;
}

.modal-desc {
  text-align: center;
  font-size: 13px;
  opacity: 0.72;
}

.trophy-seal {
  margin: 0 auto;
  width: 64px;
  height: 64px;
  border-radius: 20px;
  display: grid;
  place-items: center;
  background: rgba(245, 158, 11, 0.14);
}

.settlement-list {
  display: grid;
  gap: 7px;
}

.settlement-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 14px;
  background: rgba(148, 163, 184, 0.12);
  font-size: 13px;
}

.settlement-row.highlight {
  background: rgba(225, 29, 72, 0.12);
  border: 1px solid rgba(225, 29, 72, 0.28);
}

.rank-badge {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #e11d48;
  color: #ffffff;
  font-size: 12px;
  font-weight: 800;
}

.modal-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.modal-btn {
  padding: 11px 14px;
  border-radius: 14px;
  font-size: 13px;
  font-weight: 800;
  text-align: center;
}

.modal-btn.primary {
  background: linear-gradient(135deg, #e11d48, #be123c);
  color: #ffffff;
}

.modal-btn.secondary {
  background: #e2e8f0;
  color: #334155;
}

:global(html.dark) .modal-btn.secondary {
  background: #1e293b;
  color: #e2e8f0;
}

.modal-btn.danger {
  background: #e11d48;
  color: #ffffff;
}

.modal-btn.ghost {
  background: transparent;
  color: #64748b;
  padding: 6px;
}

@media (orientation: landscape) and (min-width: 560px) {
  .layout {
    width: auto;
    grid-template-columns: min(62vw, 94dvh, 760px) clamp(230px, 28vw, 310px);
    grid-template-areas:
      'board header'
      'board players'
      'board footer';
    align-items: center;
    gap: clamp(10px, 2vw, 24px);
  }

  .players-grid.cols-2,
  .players-grid.cols-3,
  .players-grid.cols-6 {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-height: 460px) and (orientation: landscape) {
  .layout {
    gap: 7px;
    padding: 4px 0;
  }

  .player-chip {
    padding: 4px 7px;
  }

  .control-dock {
    padding: 8px 10px;
    gap: 6px;
  }
}
</style>
