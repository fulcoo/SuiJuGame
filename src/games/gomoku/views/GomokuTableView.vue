<template>
  <main v-if="room && state" class="zen-room safe-area-pad" :data-room-theme="boardTheme">
    <!-- Ambient Ink-Wash Mountain & Bamboo Backdrop (100% offline SVG) -->
    <div class="ambient-layer" aria-hidden="true">
      <svg viewBox="0 0 1200 600" preserveAspectRatio="xMidYMax slice" class="ink-hills">
        <path
          d="M0 600 L0 430 Q180 330 380 410 T790 380 T1200 420 L1200 600 Z"
          fill="currentColor"
          opacity="0.045"
        />
        <path
          d="M0 600 L0 490 Q260 420 520 485 T980 460 T1200 500 L1200 600 Z"
          fill="currentColor"
          opacity="0.06"
        />
      </svg>
    </div>

    <section class="layout">
      <!-- Header Bar -->
      <header class="top-bar">
        <button
          type="button"
          class="icon-btn"
          aria-label="退出对局"
          @click="dialog = 'leave'"
        >
          <ChevronLeft class="w-5 h-5" />
        </button>

        <div class="title-wrap">
          <h1 class="title-text">五子棋</h1>
          <span class="rule-pill">
            {{ state.boardSize }}路 · {{ rules.forbiddenMoves ? '禁手' : '自由' }}
          </span>
        </div>

        <div class="header-tools">
          <GameChatControl variant="light-table" />
          <BgmControl variant="light-table" />
          <button
            type="button"
            class="icon-btn"
            :class="{ active: showNumbers }"
            :aria-pressed="showNumbers"
            aria-label="切换手数显示"
            title="显示/隐藏手数"
            @click="showNumbers = !showNumbers"
          >
            <Hash class="w-4 h-4" />
          </button>
          <button
            type="button"
            class="icon-btn"
            :aria-label="`切换棋盘皮肤（当前：${themeLabel}）`"
            :title="`棋盘皮肤：${themeLabel}`"
            @click="cycleTheme"
          >
            <Palette class="w-4 h-4" />
          </button>
          <button
            type="button"
            class="icon-btn"
            aria-label="玩法说明"
            title="玩法说明"
            @click="dialog = 'rules'"
          >
            <CircleHelp class="w-4 h-4" />
          </button>
        </div>
      </header>

      <!-- Player Cards -->
      <div class="players-grid">
        <div
          v-for="seatIdx in [0, 1]"
          :key="seatIdx"
          class="player-card"
          :class="{
            active: !isGameOver && state.turn === seatIdx,
            winner: isGameOver && state.winner === seatIdx,
            'z-30': Boolean(store.activeSeatBubbles[seatIdx])
          }"
        >
          <SeatChatBubble :seat-index="seatIdx" :placement="seatIdx === 0 ? 'below-start' : 'below-end'" />
          <div class="stone-badge" :class="seatIdx === 0 ? 'stone-black' : 'stone-white'" aria-hidden="true" />
          <div class="player-meta">
            <div class="player-name truncate">
              {{ seatIdx === store.mySeat ? `我 · ${SEAT_LABELS[seatIdx]}` : room.seats[seatIdx]?.nickname ?? SEAT_LABELS[seatIdx] }}
            </div>
            <div class="player-sub">
              <span>{{ stoneCount(seatIdx) }} 子</span>
              <span v-if="!isGameOver && state.turn === seatIdx" class="turn-tag">
                {{ seatIdx === store.mySeat ? '轮到你' : '思考中' }}
              </span>
              <span v-else-if="isGameOver && state.winner === seatIdx" class="win-tag">胜</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Main Board -->
      <div class="board-stage">
        <GomokuBoard
          :state="state"
          :active="canAct"
          :theme="boardTheme"
          :show-numbers="showNumbers"
          :confirm-mode="confirmMode"
          :pending-point="pendingPoint"
          @place="placeStone"
          @select-pending="selectPending"
          @forbidden-click="onForbiddenClick"
        />
      </div>

      <!-- Status & Controls Footer -->
      <footer class="control-dock" :class="{ 'my-turn': canAct }">
        <div class="status-row">
          <span class="status-dot" :class="{ pulse: canAct }" />
          <div class="min-w-0 flex-1">
            <div class="status-title truncate flex items-center gap-1.5">
              <span v-if="canAct" class="my-turn-pill">轮到你</span>
              <span class="truncate">{{ statusHeadline }}</span>
            </div>
            <p class="status-msg truncate" aria-live="polite">{{ localNotice || state.message }}</p>
          </div>
          <span class="move-counter">第 {{ state.moves.length }} 手</span>
        </div>

        <!-- Pending confirmation bar when confirmMode is enabled -->
        <div v-if="confirmMode && pendingPoint && canAct" class="confirm-bar">
          <span class="text-xs font-semibold">
            预选坐标：{{ formatCoord(pendingPoint.row, pendingPoint.col, state.boardSize) }}
          </span>
          <div class="flex gap-2">
            <button type="button" class="dock-btn subtle" @click="pendingPoint = null">重选</button>
            <button type="button" class="dock-btn primary" @click="confirmPendingPlace">确认落子</button>
          </div>
        </div>

        <!-- Review banner when game over modal is minimized -->
        <div v-if="isGameOver && reviewMode" class="confirm-bar">
          <span class="text-xs font-semibold">正在复盘终局棋面</span>
          <div class="flex gap-2">
            <button type="button" class="dock-btn subtle" @click="reviewMode = false">查看结算</button>
            <button v-if="store.isHost" type="button" class="dock-btn primary" :disabled="sending" @click="restartGame">
              再来一局
            </button>
          </div>
        </div>

        <!-- Action Buttons -->
        <div v-else class="actions-row">
          <button
            type="button"
            class="dock-btn"
            :disabled="!canUndo"
            @click="sendAction({ type: 'UNDO' })"
          >
            <Undo2 class="w-4 h-4" />
            <span>悔棋</span>
          </button>

          <button
            type="button"
            class="dock-btn"
            :class="{ toggled: confirmMode }"
            :aria-pressed="confirmMode"
            @click="toggleConfirmMode"
          >
            <Crosshair class="w-4 h-4" />
            <span>{{ confirmMode ? '二次确认:开' : '落子确认' }}</span>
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
      title="轮到你落子"
      :subtitle="store.mySeat === 0 ? '请下黑棋' : '请下白棋'"
      accent="amber"
    />

    <!-- Modals: Rules / Leave / Resign / Settlement -->
    <div v-if="showModal" class="modal-backdrop" role="dialog" aria-modal="true">
      <section class="modal-card animate-pop-in">
        <template v-if="dialog === 'rules'">
          <h2 class="modal-title">对局规则与棋盘设置</h2>
          <div class="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between px-1">
            <span>当前棋盘皮肤</span>
            <button type="button" class="text-amber-700 dark:text-amber-400 font-semibold underline" @click="cycleTheme">
              {{ themeLabel }}（点击切换）
            </button>
          </div>
          <GomokuRulesForm :model-value="rules" readonly />
          <button type="button" class="modal-btn primary" @click="dialog = null">知道了</button>
        </template>

        <template v-else-if="dialog === 'leave'">
          <h2 class="modal-title">{{ store.isHost ? '退出并关闭房间？' : '退出当前对局？' }}</h2>
          <p class="modal-desc">退出后将返回随聚游戏大厅。</p>
          <div class="modal-actions">
            <button type="button" class="modal-btn primary" @click="dialog = null">继续对弈</button>
            <button type="button" class="modal-btn secondary" @click="leaveGame">确认退出</button>
          </div>
        </template>

        <template v-else-if="dialog === 'resign'">
          <h2 class="modal-title">确认认输？</h2>
          <p class="modal-desc">认输后本局将立即判定对手获胜。</p>
          <div class="modal-actions">
            <button type="button" class="modal-btn primary" @click="dialog = null">继续对弈</button>
            <button type="button" class="modal-btn danger" @click="confirmResign">确认认输</button>
          </div>
        </template>

        <template v-else-if="isGameOver && !reviewMode">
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
                {{ room.seats[row.seatIndex]?.nickname ?? SEAT_LABELS[row.seatIndex] }}
              </span>
              <span class="text-xs opacity-80">{{ row.label }}</span>
            </div>
            <div class="settlement-meta">
              <span>总手数：{{ state.moves.length }} 手</span>
              <span>棋盘：{{ state.boardSize }} × {{ state.boardSize }}</span>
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
import { ChevronLeft, CircleHelp, Crosshair, Flag, Hash, Palette, Trophy, Undo2 } from 'lucide-vue-next';
import BgmControl from '@/components/BgmControl.vue';
import GameChatControl from '@/components/GameChatControl.vue';
import SeatChatBubble from '@/components/SeatChatBubble.vue';
import TurnAlert from '@/components/TurnAlert.vue';
import { useAppStore } from '@/stores/app';
import { useRoomStore } from '@/stores/room';
import { soundEngine } from '@/utils/sound';
import GomokuBoard from '../components/GomokuBoard.vue';
import GomokuRulesForm from '../components/GomokuRulesForm.vue';
import { formatCoord, normalizeGomokuConfig, SEAT_LABELS } from '../rules/config';
import type { BoardTheme, GomokuAction, GomokuState, Point } from '../types';

const router = useRouter();
const appStore = useAppStore();
const roomStore = useRoomStore();

const store = roomStore;
const room = computed(() => store.room);
const state = shallowRef(store.gameView as GomokuState);
const rules = computed(() => normalizeGomokuConfig(room.value?.config));

const THEME_ORDER: BoardTheme[] = ['kaya', 'walnut', 'celadon'];
const THEME_NAMES: Record<BoardTheme, string> = {
  kaya: '榧木雅韵',
  walnut: '沉香胡桃',
  celadon: '青瓷玉盘'
};

const boardTheme = ref<BoardTheme>('kaya');
const showNumbers = ref(false);
const confirmMode = ref(false);
const pendingPoint = ref<Point | null>(null);
const dialog = ref<'rules' | 'leave' | 'resign' | null>(null);
const reviewMode = ref(false);
const sending = ref(false);
const localNotice = ref('');
const recordedSerial = ref<number | null>(null);
const matchStartedAt = ref(Date.now());

const themeLabel = computed(() => THEME_NAMES[boardTheme.value]);
const isGameOver = computed(() => state.value.winner !== null || state.value.isDraw || store.isGameOver);
const isSeatedPlayer = computed(() => store.mySeat === 0 || store.mySeat === 1);
const myTurn = computed(() => isSeatedPlayer.value && state.value.turn === store.mySeat);
const canAct = computed(() => myTurn.value && !sending.value && !isGameOver.value);

const canUndo = computed(() => {
  if (!rules.value.allowUndo || isGameOver.value || sending.value || !isSeatedPlayer.value) return false;
  const seat = store.mySeat;
  const moves = state.value.moves;
  if (moves.length === 0) return false;
  const last = moves[moves.length - 1];
  if (last.seat === seat) return true;
  return state.value.turn === seat && moves.some((m) => m.seat === seat);
});

const statusHeadline = computed(() => {
  if (isGameOver.value) {
    return store.settlement?.summary || state.value.message;
  }
  if (!isSeatedPlayer.value) {
    return `${SEAT_LABELS[state.value.turn]}回合`;
  }
  if (myTurn.value) {
    return confirmMode.value ? '请落子（二次确认）' : `轮到你落子 · 执${store.mySeat === 0 ? '黑' : '白'}`;
  }
  return `等待${SEAT_LABELS[state.value.turn]}落子…`;
});

const showModal = computed(() => Boolean(dialog.value) || (isGameOver.value && !reviewMode.value));

watch(
  () => store.gameView,
  (snap) => {
    if (!snap) return;
    const prev = state.value;
    const next = snap as GomokuState;
    state.value = next;

    if (next.serial !== prev.serial) {
      pendingPoint.value = null;
      localNotice.value = '';
      if (next.moves.length === 0) {
        reviewMode.value = false;
        recordedSerial.value = null;
        matchStartedAt.value = Date.now();
      } else if (next.moves.length > prev.moves.length && next.lastMove) {
        soundEngine.playStonePlace(next.lastMove.stone === 1);
      } else if (next.moves.length < prev.moves.length) {
        soundEngine.playUndo();
      }

      if ((next.winner !== null || next.isDraw) && recordedSerial.value !== next.serial) {
        recordedSerial.value = next.serial;
        reviewMode.value = false;
        soundEngine.playWin();
        void recordMatchToLocal(next);
      }
    }
  },
  { immediate: true }
);

function stoneCount(seatIdx: number): number {
  return state.value.moves.filter((m) => m.seat === seatIdx).length;
}

function cycleTheme() {
  const idx = THEME_ORDER.indexOf(boardTheme.value);
  boardTheme.value = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
}

function toggleConfirmMode() {
  confirmMode.value = !confirmMode.value;
  pendingPoint.value = null;
}

function selectPending(pt: Point) {
  pendingPoint.value = pt;
  soundEngine.playSelect();
}

function onForbiddenClick(pt: Point) {
  soundEngine.playError();
  localNotice.value = `${formatCoord(pt.row, pt.col, state.value.boardSize)} 为黑棋禁手点`;
}

async function placeStone(pt: Point) {
  pendingPoint.value = null;
  await sendAction({ type: 'PLACE', row: pt.row, col: pt.col });
}

async function confirmPendingPlace() {
  if (!pendingPoint.value) return;
  const pt = pendingPoint.value;
  pendingPoint.value = null;
  await sendAction({ type: 'PLACE', row: pt.row, col: pt.col });
}

async function sendAction(action: GomokuAction) {
  if (sending.value) return;
  sending.value = true;
  localNotice.value = '';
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
    store.errorMessage = err instanceof Error ? err.message : '无法开启新对局';
  } finally {
    sending.value = false;
  }
}

async function leaveGame() {
  const shouldRelease = store.isHost && store.localServicesStarted;
  await store.leaveRoomCleanup(shouldRelease);
  await router.replace('/');
}

async function recordMatchToLocal(finalState: GomokuState) {
  if (!room.value || !isSeatedPlayer.value) return;
  const mySeat = store.mySeat!;
  const myResult: 'win' | 'lose' | 'draw' = finalState.isDraw
    ? 'draw'
    : finalState.winner === mySeat
      ? 'win'
      : 'lose';
  try {
    await appStore.recordMatch(
      {
        id: `gomoku_${room.value.roomId}_${Date.now()}`,
        gameId: 'gomoku',
        gameName: '五子棋',
        roomId: room.value.roomId,
        timestamp: Date.now(),
        durationMs: Math.max(1000, Date.now() - matchStartedAt.value),
        players: room.value.seats.slice(0, 2).map((s, idx) => ({
          playerId: s.playerId ?? `seat_${idx}`,
          nickname: s.nickname,
          seat: idx,
          isAi: s.isAi,
          rank: finalState.isDraw ? 1 : finalState.winner === idx ? 1 : 2
        })),
        winnerSummary: store.settlement?.summary || finalState.message,
        myResult
      },
      { isFirstPlace: myResult === 'win' }
    );
  } catch {
    // Non-blocking stats persistence
  }
}
</script>

<style scoped>
.zen-room {
  min-height: 100dvh;
  position: relative;
  overflow: hidden;
  display: grid;
  place-items: center;
  color: #2c2014;
  background: radial-gradient(circle at 20% 15%, #fbf6eb 0%, #efe4cf 52%, #e3d2b5 100%);
  transition: background 0.35s ease, color 0.35s ease;
}

.zen-room[data-room-theme='walnut'] {
  color: #f5ebd9;
  background: radial-gradient(circle at 22% 15%, #2b211a 0%, #1d1510 55%, #120d0a 100%);
}

.zen-room[data-room-theme='celadon'] {
  color: #1c332d;
  background: radial-gradient(circle at 20% 15%, #eff6f2 0%, #dceae2 55%, #c7dcd0 100%);
}

.ambient-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.ink-hills {
  position: absolute;
  bottom: 0;
  left: 0;
  width: 100%;
  height: 55%;
}

.layout {
  position: relative;
  z-index: 1;
  width: min(98vw, calc(100dvh - 188px - var(--safe-top) - var(--safe-bottom)), 700px);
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
  background: rgba(180, 120, 45, 0.14);
  border: 1px solid rgba(180, 120, 45, 0.25);
}

.zen-room[data-room-theme='walnut'] .rule-pill {
  background: rgba(251, 191, 36, 0.14);
  border-color: rgba(251, 191, 36, 0.28);
  color: #fde68a;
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
  background: rgba(255, 255, 255, 0.65);
  border: 1px solid rgba(120, 85, 40, 0.16);
  backdrop-filter: blur(8px);
  transition: transform 0.12s ease, background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.zen-room[data-room-theme='walnut'] .icon-btn {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(255, 255, 255, 0.14);
  color: #f5ebd9;
}

.icon-btn.active {
  background: #b45309;
  border-color: #92400e;
  color: #ffffff;
}

.icon-btn:active {
  transform: scale(0.95);
}

.players-grid {
  grid-area: players;
  position: relative;
  z-index: 25;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.player-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 10px;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.72);
  border: 1.5px solid rgba(120, 85, 40, 0.12);
  backdrop-filter: blur(10px);
  transition: border-color 0.22s ease, box-shadow 0.22s ease, transform 0.22s ease;
  min-width: 0;
}

.zen-room[data-room-theme='walnut'] .player-card {
  background: rgba(42, 30, 22, 0.78);
  border-color: rgba(255, 232, 198, 0.12);
}

.player-card.active {
  border-color: #d97706;
  box-shadow: 0 6px 18px rgba(217, 119, 6, 0.18);
  transform: translateY(-1px);
}

.player-card.winner {
  border-color: #f59e0b;
  box-shadow: 0 6px 20px rgba(245, 158, 11, 0.28);
}

.stone-badge {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 2px 5px rgba(0, 0, 0, 0.28);
}

.stone-black {
  background: radial-gradient(circle at 35% 30%, #525965 0%, #1d2026 45%, #07080a 100%);
  border: 1px solid rgba(255, 255, 255, 0.18);
}

.stone-white {
  background: radial-gradient(circle at 35% 30%, #ffffff 0%, #f5efe3 65%, #cfc5b1 100%);
  border: 1px solid rgba(120, 108, 88, 0.45);
}

.player-meta {
  min-width: 0;
  flex: 1;
}

.player-name {
  font-size: 13px;
  font-weight: 800;
}

.player-sub {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  opacity: 0.75;
  margin-top: 1px;
}

.turn-tag {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(217, 119, 6, 0.16);
  color: #b45309;
  font-weight: 700;
}

.zen-room[data-room-theme='walnut'] .turn-tag {
  background: rgba(251, 191, 36, 0.2);
  color: #fcd34d;
}

.win-tag {
  padding: 1px 6px;
  border-radius: 999px;
  background: #f59e0b;
  color: #ffffff;
  font-weight: 800;
}

.board-stage {
  grid-area: board;
  position: relative;
}

.control-dock {
  grid-area: footer;
  border-radius: 20px;
  padding: 10px 12px;
  background: rgba(255, 255, 255, 0.8);
  border: 1.5px solid rgba(120, 85, 40, 0.14);
  backdrop-filter: blur(12px);
  box-shadow: 0 10px 26px rgba(45, 30, 12, 0.12);
  display: grid;
  gap: 8px;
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

.zen-room[data-room-theme='walnut'] .control-dock {
  background: rgba(36, 26, 19, 0.88);
  border-color: rgba(255, 232, 198, 0.12);
}

.status-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.status-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #94a3b8;
  flex-shrink: 0;
}

.status-dot.pulse {
  background: #d97706;
  box-shadow: 0 0 0 4px rgba(217, 119, 6, 0.2);
}

.status-title {
  font-size: 14px;
  font-weight: 800;
}

.status-msg {
  font-size: 12px;
  opacity: 0.72;
}

.move-counter {
  font-size: 11px;
  font-weight: 700;
  padding: 4px 9px;
  border-radius: 10px;
  background: rgba(120, 85, 40, 0.09);
  flex-shrink: 0;
}

.zen-room[data-room-theme='walnut'] .move-counter {
  background: rgba(255, 255, 255, 0.08);
}

.confirm-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 14px;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(217, 119, 6, 0.28);
}

.actions-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.dock-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 10px;
  border-radius: 14px;
  font-size: 12px;
  font-weight: 700;
  background: rgba(120, 85, 40, 0.09);
  transition: transform 0.12s ease, opacity 0.15s ease, background 0.15s ease;
}

.zen-room[data-room-theme='walnut'] .dock-btn {
  background: rgba(255, 255, 255, 0.09);
  color: #f5ebd9;
}

.dock-btn.primary {
  background: linear-gradient(135deg, #d97706, #b45309);
  color: #ffffff;
}

.dock-btn.subtle {
  background: rgba(255, 255, 255, 0.72);
  color: #451a03;
}

.dock-btn.toggled {
  background: #b45309;
  color: #ffffff;
}

.dock-btn.danger {
  color: #be123c;
  background: rgba(225, 29, 72, 0.1);
}

.zen-room[data-room-theme='walnut'] .dock-btn.danger {
  color: #fda4af;
  background: rgba(244, 63, 94, 0.18);
}

.dock-btn:disabled {
  opacity: 0.42;
}

.dock-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  background: rgba(15, 12, 8, 0.55);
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
  background: #fffcf6;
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
  gap: 8px;
}

.settlement-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 14px;
  background: rgba(148, 163, 184, 0.12);
  font-size: 13px;
}

.settlement-row.highlight {
  background: rgba(245, 158, 11, 0.16);
  border: 1px solid rgba(217, 119, 6, 0.32);
}

.rank-badge {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: #b45309;
  color: #ffffff;
  font-size: 12px;
  font-weight: 800;
}

.settlement-meta {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  opacity: 0.7;
  padding: 2px 4px;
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
  background: linear-gradient(135deg, #d97706, #b45309);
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

/* Landscape & Desktop Adaptive Layout */
@media (orientation: landscape) and (min-width: 560px) {
  .layout {
    width: auto;
    grid-template-columns: min(62vw, 94dvh, 760px) clamp(235px, 28vw, 315px);
    grid-template-areas:
      'board header'
      'board players'
      'board footer';
    align-items: center;
    gap: clamp(10px, 2vw, 24px);
  }

  .players-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-height: 460px) and (orientation: landscape) {
  .layout {
    gap: 8px;
    padding: 4px 0;
  }

  .player-card {
    padding: 6px 10px;
  }

  .control-dock {
    padding: 9px 10px;
    gap: 7px;
  }
}
</style>
