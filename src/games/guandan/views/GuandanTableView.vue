<template>
  <div
    class="fixed inset-0 felt-surface text-white flex flex-col justify-between overflow-hidden safe-area-pad"
  >
    <!-- Compact Top Table HUD -->
    <header class="flex items-center justify-between px-2.5 py-1 bg-black/25 border-b border-white/10 text-[11px] z-40 shrink-0">
      <div class="flex items-center gap-1.5 sm:gap-2.5">
        <button
          type="button"
          class="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 flex items-center gap-1"
          @click="confirmExit"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">退出</span>
        </button>
        <div class="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/30 border border-champagne-300/25">
          <span class="text-champagne-300 font-bold">打 {{ formatRankLabel(view.levelRank) }}</span>
          <span class="text-white/40">|</span>
          <span class="text-amber-300 font-semibold">癞子 ♥{{ formatRankLabel(view.levelRank) }}</span>
        </div>
        <div class="hidden sm:flex items-center gap-2 text-[11px] text-emerald-100/85">
          <span>我方: {{ formatRankLabel(view.teamLevels[mySeat % 2]) }}</span>
          <span>对方: {{ formatRankLabel(view.teamLevels[1 - (mySeat % 2)]) }}</span>
          <span>第{{ view.roundNumber }}局</span>
        </div>
      </div>

      <!-- Center status / Tribute Notice -->
      <div v-if="view.tributeNotice?.reason" class="hidden lg:block text-[11px] text-champagne-200 truncate max-w-xs">
        {{ view.tributeNotice.reason }}
      </div>

      <div class="flex items-center gap-1 sm:gap-1.5">
        <span
          class="px-2 py-0.5 rounded-full text-[10px] font-medium"
          :class="connectionBadgeClass"
        >
          {{ connectionText }}
        </span>
        <button
          type="button"
          class="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20"
          title="上一轮出牌"
          @click="showPrevTrick = !showPrevTrick"
        >
          上轮
        </button>
        <GameChatControl variant="dark-table" compact />
        <BgmControl variant="dark-table" compact />
        <button
          type="button"
          class="p-1 rounded-lg bg-white/10 hover:bg-white/20"
          title="音效开关"
          @click="toggleSfx"
        >
          <Volume2 v-if="appStore.settings.sfxEnabled" class="w-3.5 h-3.5" />
          <VolumeX v-else class="w-3.5 h-3.5 text-slate-400" />
        </button>
        <button
          type="button"
          class="p-1 rounded-lg bg-white/10 hover:bg-white/20"
          title="规则说明"
          @click="showRulesModal = true"
        >
          <Info class="w-3.5 h-3.5" />
        </button>
      </div>
    </header>

    <!-- Main Table Arena (Maximized felt area + 4 separate play zones) -->
    <main
      class="relative flex-1 flex flex-col justify-between px-1.5 sm:px-4 py-1 min-h-0"
      :class="{ 'animate-bomb-shake': tableNotice?.effect }"
    >
      <!-- Top Player (Teammate) + Top Play Zone -->
      <div class="flex flex-col items-center gap-1 shrink-0">
        <div
          data-seat-card="top"
          class="relative flex items-center gap-1.5 px-2.5 py-1 rounded-xl border backdrop-blur-sm transition"
          :class="[
            view.currentTurn === topSeat
              ? 'bg-amber-500/20 border-amber-400 shadow-lg'
              : 'bg-black/30 border-white/10',
            roomStore.activeSeatBubbles[topSeat] ? 'z-30' : ''
          ]"
        >
          <SeatChatBubble :seat-index="topSeat" placement="below" />
          <AvatarBadge :avatar-id="seatInfo(topSeat).avatar" :size="22" />
          <div class="flex items-center gap-1.5 text-[11px] leading-tight">
            <span class="font-semibold max-w-[84px] truncate">{{ seatInfo(topSeat).nickname }}</span>
            <span class="text-[9px] px-1 py-0.5 rounded bg-emerald-500/30 text-emerald-200 leading-none">对家</span>
            <span class="text-champagne-200 font-medium">{{ view.cardCounts[topSeat] }}张</span>
            <span v-if="finishLabel(topSeat)" class="text-[9px] px-1 py-0.5 rounded bg-amber-400 text-slate-950 font-bold leading-none">
              {{ finishLabel(topSeat) }}
            </span>
            <span v-if="!seatInfo(topSeat).online && !seatInfo(topSeat).isAi" class="text-[10px] text-rose-300">· 离线</span>
          </div>
        </div>

        <!-- Top Seat Play Slot -->
        <div class="min-h-[56px] sm:min-h-[62px] flex flex-col items-center justify-center">
          <template v-if="seatPlay(topSeat)?.type === 'PLAY'">
            <div class="flex items-center justify-center animate-pop-in">
              <div
                v-for="(card, idx) in seatPlayCards(topSeat)"
                :key="card.id"
                :style="{ marginLeft: idx === 0 ? '0px' : playOverlap(seatPlayCards(topSeat).length), zIndex: idx + 1 }"
              >
                <PokerCard :card="card" :level-rank="view.levelRank" mini />
              </div>
            </div>
            <span
              class="mt-0.5 px-2 py-0.5 rounded-full text-[10px] leading-none"
              :class="view.lastPlay?.seatIndex === topSeat ? 'bg-amber-400/25 text-amber-200 font-semibold' : 'bg-black/30 text-slate-300'"
            >
              {{ seatPlayLabel(topSeat) }}
            </span>
          </template>
          <span
            v-else-if="seatPlay(topSeat)?.type === 'PASS'"
            class="px-2.5 py-0.5 rounded-full bg-black/35 text-[11px] text-slate-300 border border-white/10"
          >
            不出
          </span>
        </div>
      </div>

      <!-- Middle Row: Left Badge + Left Play Zone + Right Play Zone + Right Badge -->
      <div class="flex-1 flex items-center justify-between gap-1 sm:gap-2 min-h-0 relative my-0.5">
        <!-- Left Player ((mySeat + 3) % 4) -->
        <div
          data-seat-card="left"
          class="relative w-14 sm:w-[70px] shrink-0 flex flex-col items-center p-1.5 rounded-xl border backdrop-blur-sm transition"
          :class="[
            view.currentTurn === leftSeat
              ? 'bg-amber-500/20 border-amber-400 shadow-lg'
              : 'bg-black/30 border-white/10',
            roomStore.activeSeatBubbles[leftSeat] ? 'z-30' : ''
          ]"
        >
          <SeatChatBubble :seat-index="leftSeat" placement="right" />
          <AvatarBadge :avatar-id="seatInfo(leftSeat).avatar" :size="24" />
          <div class="text-[10px] font-semibold mt-0.5 truncate max-w-full">{{ seatInfo(leftSeat).nickname }}</div>
          <div class="text-[10px] text-champagne-200 font-medium">{{ view.cardCounts[leftSeat] }}张</div>
          <span v-if="finishLabel(leftSeat)" class="mt-0.5 text-[9px] px-1 py-0.5 rounded bg-amber-400 text-slate-950 font-bold leading-none">
            {{ finishLabel(leftSeat) }}
          </span>
        </div>

        <!-- Center Dual Play Zones (Left & Right never overwrite each other) -->
        <div class="flex-1 min-w-0 flex items-center justify-between gap-1.5 sm:gap-4 px-0.5 h-full">
          <!-- Left Seat Play Zone -->
          <div class="flex-1 min-w-0 flex flex-col items-start justify-center min-h-[60px]">
            <template v-if="seatPlay(leftSeat)?.type === 'PLAY'">
              <div class="flex items-center animate-pop-in">
                <div
                  v-for="(card, idx) in seatPlayCards(leftSeat)"
                  :key="card.id"
                  :style="{ marginLeft: idx === 0 ? '0px' : playOverlap(seatPlayCards(leftSeat).length), zIndex: idx + 1 }"
                >
                  <PokerCard :card="card" :level-rank="view.levelRank" mini />
                </div>
              </div>
              <span
                class="mt-0.5 px-2 py-0.5 rounded-full text-[10px] leading-none"
                :class="view.lastPlay?.seatIndex === leftSeat ? 'bg-amber-400/25 text-amber-200 font-semibold' : 'bg-black/30 text-slate-300'"
              >
                {{ seatPlayLabel(leftSeat) }}
              </span>
            </template>
            <span
              v-else-if="seatPlay(leftSeat)?.type === 'PASS'"
              class="px-2.5 py-0.5 rounded-full bg-black/35 text-[11px] text-slate-300 border border-white/10"
            >
              不出
            </span>
          </div>

          <!-- Right Seat Play Zone -->
          <div class="flex-1 min-w-0 flex flex-col items-end justify-center min-h-[60px]">
            <template v-if="seatPlay(rightSeat)?.type === 'PLAY'">
              <div class="flex items-center justify-end animate-pop-in">
                <div
                  v-for="(card, idx) in seatPlayCards(rightSeat)"
                  :key="card.id"
                  :style="{ marginLeft: idx === 0 ? '0px' : playOverlap(seatPlayCards(rightSeat).length), zIndex: idx + 1 }"
                >
                  <PokerCard :card="card" :level-rank="view.levelRank" mini />
                </div>
              </div>
              <span
                class="mt-0.5 px-2 py-0.5 rounded-full text-[10px] leading-none"
                :class="view.lastPlay?.seatIndex === rightSeat ? 'bg-amber-400/25 text-amber-200 font-semibold' : 'bg-black/30 text-slate-300'"
              >
                {{ seatPlayLabel(rightSeat) }}
              </span>
            </template>
            <span
              v-else-if="seatPlay(rightSeat)?.type === 'PASS'"
              class="px-2.5 py-0.5 rounded-full bg-black/35 text-[11px] text-slate-300 border border-white/10"
            >
              不出
            </span>
          </div>
        </div>

        <!-- Right Player ((mySeat + 1) % 4) -->
        <div
          data-seat-card="right"
          class="relative w-14 sm:w-[70px] shrink-0 flex flex-col items-center p-1.5 rounded-xl border backdrop-blur-sm transition"
          :class="[
            view.currentTurn === rightSeat
              ? 'bg-amber-500/20 border-amber-400 shadow-lg'
              : 'bg-black/30 border-white/10',
            roomStore.activeSeatBubbles[rightSeat] ? 'z-30' : ''
          ]"
        >
          <SeatChatBubble :seat-index="rightSeat" placement="left" />
          <AvatarBadge :avatar-id="seatInfo(rightSeat).avatar" :size="24" />
          <div class="text-[10px] font-semibold mt-0.5 truncate max-w-full">{{ seatInfo(rightSeat).nickname }}</div>
          <div class="text-[10px] text-champagne-200 font-medium">{{ view.cardCounts[rightSeat] }}张</div>
          <span v-if="finishLabel(rightSeat)" class="mt-0.5 text-[9px] px-1 py-0.5 rounded bg-amber-400 text-slate-950 font-bold leading-none">
            {{ finishLabel(rightSeat) }}
          </span>
        </div>

        <!-- Tribute / Return Tribute Guided Overlay -->
        <div
          v-if="view.phase === 'TRIBUTE' || view.phase === 'RETURN_TRIBUTE'"
          class="absolute inset-0 flex items-center justify-center z-30 px-2"
        >
          <TributeOverlay
            :view="view"
            :seats="seats"
            :config="config"
            @submit-tribute="(cid) => sendGameAction({ type: 'TRIBUTE', cardId: cid })"
            @submit-return="(cid) => sendGameAction({ type: 'RETURN_TRIBUTE', cardId: cid })"
          />
        </div>

      </div>

      <!-- My Play Zone (4th play slot, directly above my action bar) -->
      <div class="min-h-[56px] sm:min-h-[62px] flex flex-col items-center justify-center shrink-0 mb-0.5">
        <template v-if="seatPlay(mySeat)?.type === 'PLAY'">
          <div class="flex items-center justify-center animate-pop-in">
            <div
              v-for="(card, idx) in seatPlayCards(mySeat)"
              :key="card.id"
              :style="{ marginLeft: idx === 0 ? '0px' : playOverlap(seatPlayCards(mySeat).length), zIndex: idx + 1 }"
            >
              <PokerCard :card="card" :level-rank="view.levelRank" mini />
            </div>
          </div>
          <span
            class="mt-0.5 px-2 py-0.5 rounded-full text-[10px] leading-none"
            :class="view.lastPlay?.seatIndex === mySeat ? 'bg-amber-400/25 text-amber-200 font-semibold' : 'bg-black/30 text-slate-300'"
          >
            {{ seatPlayLabel(mySeat) }}
          </span>
        </template>
        <span
          v-else-if="seatPlay(mySeat)?.type === 'PASS'"
          class="px-2.5 py-0.5 rounded-full bg-black/35 text-[11px] text-slate-300 border border-white/10"
        >
          不出
        </span>
        <div
          v-else-if="view.phase === 'PLAYING' && view.lastPlay === null && isMyTurn"
          class="text-[11px] text-emerald-100/80 px-3 py-1 rounded-full bg-black/25 border border-white/10"
        >
          请您出牌（任意合法牌型）
        </div>
      </div>

      <!-- Bottom: My Action Bar + My 27 Hand Cards -->
      <div
        data-seat-card="self"
        class="relative flex flex-col gap-1 shrink-0"
        :class="roomStore.activeSeatBubbles[mySeat] ? 'z-30' : 'z-20'"
      >
        <SeatChatBubble :seat-index="mySeat" placement="above" />
        <!-- Action Controls -->
        <div class="flex flex-wrap items-center justify-between gap-1.5 px-1">
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="px-2 py-1 rounded-xl bg-black/35 hover:bg-black/50 text-[11px] border border-white/10"
              @click="cycleSortMode"
            >
              排序 {{ sortModeLabel }}
            </button>
            <button
              type="button"
              class="px-2 py-1 rounded-xl bg-black/35 hover:bg-black/50 text-[11px] border border-white/10"
              @click="layoutMode = layoutMode === 'columns' ? 'fan' : 'columns'"
            >
              {{ layoutMode === 'columns' ? '分组列' : '平铺' }}
            </button>
            <button
              type="button"
              class="px-2 py-1 rounded-xl text-[11px] border transition"
              :class="
                view.trusteeSeats[mySeat]
                  ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                  : 'bg-black/35 text-white border-white/10'
              "
              @click="toggleTrustee"
            >
              {{ view.trusteeSeats[mySeat] ? '取消托管' : '托管' }}
            </button>
          </div>

          <div v-if="view.phase === 'PLAYING' && view.myHand.length" class="flex items-center gap-1 text-[11px]">
            <button class="rounded-xl bg-black/35 px-2 py-1 disabled:opacity-60"
              :disabled="!flushes.length" @click="nextFlush">
              同花顺 {{ flushIndex < 0 ? flushes.length : (flushIndex + 1) + '/' + flushes.length }}
            </button>
            <button class="rounded-xl bg-teal-600 px-2 py-1 disabled:opacity-50"
              :disabled="!selectedIds.length" @click="groupSelection">理牌</button>
            <button class="rounded-xl bg-black/35 px-2 py-1 disabled:opacity-50"
              :disabled="!selectedIds.some(id => groupedIds.has(id))" @click="releaseSelection">放回</button>
            <button class="rounded-xl bg-black/35 px-2 py-1" @click="resetGroups">重置</button>
          </div>

          <div v-if="view.phase === 'PLAYING' && isMyTurn" class="flex items-center gap-1.5">
            <span
              class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black shadow animate-pulse shrink-0"
            >
              轮到你
            </span>
            <button
              v-if="canPassNow"
              type="button"
              class="px-3.5 py-1.5 rounded-xl bg-slate-700/90 hover:bg-slate-600 text-xs font-semibold shadow"
              @click="handlePass"
            >
              不出
            </button>
            <button
              v-if="config.allowHint"
              type="button"
              class="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold shadow"
              @click="handleHint"
            >
              提示
            </button>
            <button
              v-if="selectedIds.length > 0"
              type="button"
              class="px-2.5 py-1.5 rounded-xl bg-black/40 hover:bg-black/55 text-xs border border-white/15"
              @click="selectedIds = []"
            >
              重选
            </button>
            <button
              type="button"
              :disabled="!matchedSelectedPattern"
              class="px-4 py-1.5 rounded-xl text-xs font-bold shadow-lg transition"
              :class="
                matchedSelectedPattern
                  ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 hover:brightness-105'
                  : 'bg-white/15 text-white/45 cursor-not-allowed'
              "
              @click="handlePlay"
            >
              {{ matchedSelectedPattern ? `出牌 (${matchedSelectedPattern.label})` : '出牌' }}
            </button>
          </div>

          <div v-else-if="view.phase === 'PLAYING'" class="text-[11px] text-champagne-200/80">
            {{ finishLabel(mySeat) ? `您已${finishLabel(mySeat)}，观战中` : `当前回合：${seatInfo(view.currentTurn).nickname}` }}
          </div>
        </div>

        <!-- My Hand Cards -->
        <HandCards
          :cards="view.myHand"
          :groups="groups"
          :selected-ids="selectedIds"
          :level-rank="view.levelRank"
          :sort-mode="sortMode"
          :layout-mode="layoutMode"
          @toggle-card="toggleCard"
          @set-selected="setSelectedCards"
        />
      </div>
    </main>

    <div class="pointer-events-none absolute inset-0 z-[60] grid place-items-center px-4" role="status">
      <div
        v-if="tableNotice"
        :key="tableNotice.id"
        class="max-w-full min-w-0 break-words rounded-2xl border border-white/25 bg-gradient-to-r from-amber-500 via-rose-500 to-amber-500 px-5 py-2 text-center text-lg font-black text-white shadow-2xl animate-pop-in"
      >
        {{ tableNotice.title }}
        <p v-if="tableNotice.detail" class="text-sm font-semibold">{{ tableNotice.detail }}</p>
      </div>
    </div>

    <TurnAlert
      :active="myActionTurn"
      title="轮到你出牌"
      :subtitle="canPassNow ? '请出牌或不出' : '自由出牌'"
      accent="amber"
      :trigger-key="turnAlertKey"
    />

    <!-- Previous Trick Modal -->
    <div
      v-if="showPrevTrick"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      @click.self="showPrevTrick = false"
    >
      <div class="bg-slate-900 border border-white/15 rounded-2xl p-4 max-w-sm w-full text-center">
        <h3 class="text-sm font-bold mb-2">上一轮收尾出牌</h3>
        <div v-if="view.previousTrickSnapshot" class="flex flex-col items-center gap-2">
          <div class="text-xs text-slate-300">
            {{ seatInfo(view.previousTrickSnapshot.seatIndex).nickname }} · {{ view.previousTrickSnapshot.pattern.label }}
          </div>
          <div class="flex justify-center">
            <div
              v-for="(c, i) in view.previousTrickSnapshot.cards"
              :key="c.id"
              :style="{ marginLeft: i === 0 ? '0px' : '-10px' }"
            >
              <PokerCard :card="c" :level-rank="view.levelRank" mini />
            </div>
          </div>
        </div>
        <p v-else class="text-xs text-slate-400 py-4">暂无上一轮出牌记录</p>
        <button
          type="button"
          class="mt-4 w-full py-2 rounded-xl bg-slate-800 text-xs"
          @click="showPrevTrick = false"
        >
          关闭
        </button>
      </div>
    </div>

    <!-- Rules Modal -->
    <div
      v-if="showRulesModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      @click.self="showRulesModal = false"
    >
      <div class="bg-white dark:bg-slate-900 text-slate-900 dark:text-white rounded-3xl p-5 max-w-md w-full max-h-[85vh] overflow-y-auto">
        <div class="flex items-center justify-between mb-3">
          <h3 class="text-base font-bold">当前牌桌掼蛋规则</h3>
          <button type="button" class="text-xs text-slate-400" @click="showRulesModal = false">关闭</button>
        </div>
        <GuandanRulesForm :model-value="config" readonly />
      </div>
    </div>

    <!-- Settlement Modal -->
    <SettlementModal
      v-if="(view.phase === 'ROUND_END' || view.phase === 'MATCH_END') && view.lastRoundSettlement"
      :settlement="view.lastRoundSettlement"
      :seats="seats"
      :my-seat="mySeat"
      :is-host="roomStore.isHost"
      :is-match-end="view.phase === 'MATCH_END'"
      @next-round="sendGameAction({ type: 'NEXT_ROUND' })"
      @exit="confirmExit"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, Info, Volume2, VolumeX } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import BgmControl from '@/components/BgmControl.vue';
import GameChatControl from '@/components/GameChatControl.vue';
import SeatChatBubble from '@/components/SeatChatBubble.vue';
import TurnAlert from '@/components/TurnAlert.vue';
import type { RoomSeat } from '@/core/room/types';
import { useAppStore } from '@/stores/app';
import { useRoomStore } from '@/stores/room';
import { soundEngine } from '@/utils/sound';
import { resolvePlayablePattern } from '../engine/comparator';
import { formatRankLabel } from '../engine/deck';
import { getPlayHints } from '../engine/hints';
import { findStraightFlushes } from '../engine/hints';
import type { SortMode } from '../engine/sorter';
import { DEFAULT_GUANDAN_CONFIG } from '../rules/config';
import type { Card, GuandanAction, GuandanConfig, GuandanPlayerView, SeatPlaySlot } from '../types';
import GuandanRulesForm from '../components/GuandanRulesForm.vue';
import HandCards from '../components/HandCards.vue';
import PokerCard from '../components/PokerCard.vue';
import SettlementModal from '../components/SettlementModal.vue';
import TributeOverlay from '../components/TributeOverlay.vue';

const router = useRouter();
const appStore = useAppStore();
const roomStore = useRoomStore();

const view = computed(() => roomStore.gameView as GuandanPlayerView);
const seats = computed<RoomSeat[]>(() => roomStore.room?.seats ?? []);
const config = computed<GuandanConfig>(() => ({
  ...DEFAULT_GUANDAN_CONFIG,
  ...((roomStore.room?.config ?? {}) as Partial<GuandanConfig>)
}));
const mySeat = computed(() => view.value?.mySeat ?? roomStore.mySeat ?? 0);

const topSeat = computed(() => (mySeat.value + 2) % 4);
const rightSeat = computed(() => (mySeat.value + 1) % 4);
const leftSeat = computed(() => (mySeat.value + 3) % 4);

const selectedIds = ref<string[]>([]);
const sortMode = ref<SortMode>('smart');
const layoutMode = ref<'columns' | 'fan'>('columns');
const hintCursor = ref(0);
const showPrevTrick = ref(false);
const showRulesModal = ref(false);
const tableNotice = ref<{ id: number; title: string; detail?: string; effect: boolean } | null>(null);
let noticeId = 0;
let noticeTimer: ReturnType<typeof setTimeout> | undefined;

function clearTableNotice() {
  clearTimeout(noticeTimer);
  tableNotice.value = null;
}

function showTableNotice(title: string, detail?: string, effect = false) {
  clearTimeout(noticeTimer);
  tableNotice.value = { id: ++noticeId, title, detail, effect };
  noticeTimer = setTimeout(clearTableNotice, 1400);
}

onMounted(async () => {
  void appStore.syncSystemBars(true);
  await appStore.platform.setOrientation('landscape').catch(() => {});
});

onBeforeUnmount(async () => {
  clearTableNotice();
  void appStore.syncSystemBars();
  await appStore.platform.setOrientation('portrait').catch(() => {});
});

const isMyTurn = computed(() => view.value?.currentTurn === mySeat.value);
const myActionTurn = computed(
  () => view.value?.phase === 'PLAYING' && isMyTurn.value && !view.value?.trusteeSeats[mySeat.value]
);
const canPassNow = computed(() => Boolean(view.value?.lastPlay && view.value.lastPlay.seatIndex !== mySeat.value));
const turnAlertKey = computed(
  () => `${view.value?.roundNumber}-${view.value?.lastPlay?.seatIndex ?? 'free'}-${view.value?.myHand.length}`
);

const selectedCards = computed(() => {
  const idSet = new Set(selectedIds.value);
  return (view.value?.myHand ?? []).filter((c) => idSet.has(c.id));
});

const matchedSelectedPattern = computed(() => {
  if (!view.value || selectedCards.value.length === 0) return null;
  const target =
    view.value.lastPlay && view.value.lastPlay.seatIndex !== mySeat.value
      ? view.value.lastPlay.pattern
      : null;
  return resolvePlayablePattern(selectedCards.value, target, view.value.levelRank, config.value);
});

const sortModeLabel = computed(() => {
  switch (sortMode.value) {
    case 'smart':
      return '智能';
    case 'rank':
      return '点数';
    case 'suit':
      return '花色';
    case 'pattern':
      return '牌型';
  }
});

const connectionText = computed(() => {
  if (roomStore.isHost && roomStore.hostNetworkMode === 'solo') return '单机离线';
  switch (roomStore.connectionState) {
    case 'connected':
      return '局域网在线';
    case 'reconnecting':
      return '重连中...';
    default:
      return '已断开';
  }
});

const connectionBadgeClass = computed(() => {
  if (roomStore.isHost && roomStore.hostNetworkMode === 'solo') return 'bg-emerald-500/25 text-emerald-200';
  return roomStore.connectionState === 'connected'
    ? 'bg-emerald-500/25 text-emerald-200'
    : 'bg-rose-500/35 text-rose-100';
});

function seatInfo(idx: number): RoomSeat {
  return (
    seats.value[idx] ?? {
      seatIndex: idx,
      playerId: null,
      nickname: `座位${idx + 1}`,
      avatar: 'av1',
      isAi: false,
      isHost: false,
      ready: false,
      online: false,
      isTrustee: false
    }
  );
}

function seatPlay(idx: number): SeatPlaySlot {
  return view.value?.seatPlays?.[idx] ?? null;
}

function seatPlayCards(idx: number): Card[] {
  const slot = seatPlay(idx);
  return slot?.type === 'PLAY' ? slot.cards : [];
}

function seatPlayLabel(idx: number): string {
  const slot = seatPlay(idx);
  return slot?.type === 'PLAY' ? slot.pattern.label : '';
}

function playOverlap(count: number): string {
  if (count >= 6) return '-20px';
  if (count >= 4) return '-16px';
  return '-13px';
}

function finishLabel(idx: number): string {
  const pos = view.value?.finishedOrder.indexOf(idx) ?? -1;
  if (pos === -1) return '';
  return ['头游', '二游', '三游', '末游'][pos] ?? '';
}

// Keep arrangements private to this player. Network snapshots replace card objects.
const groups = ref<string[][]>([]);
const groupedIds = computed(() => new Set(groups.value.flat()));
const looseCards = computed(() => (view.value?.myHand ?? []).filter(c => !groupedIds.value.has(c.id)));
const flushes = computed(() => view.value
  ? findStraightFlushes(looseCards.value, view.value.levelRank, config.value)
  : []);
const flushIndex = computed(() => flushes.value.findIndex(cards =>
  cards.length === selectedIds.value.length && cards.every(c => selectedIds.value.includes(c.id))
));

function nextFlush() {
  const cards = flushes.value[(flushIndex.value + 1) % flushes.value.length];
  if (cards) setSelectedCards(cards.map(c => c.id));
}

function removeFromGroups(ids: Set<string>) {
  groups.value = groups.value.map(group => group.filter(id => !ids.has(id))).filter(group => group.length);
}

function releaseSelection() {
  removeFromGroups(new Set(selectedIds.value));
  selectedIds.value = [];
}

function groupSelection() {
  const ids = selectedIds.value;
  releaseSelection();
  if (ids.length) groups.value.push(ids);
}

function resetGroups() {
  groups.value = [];
  selectedIds.value = [];
  hintCursor.value = 0;
}

watch([() => view.value?.roundNumber, mySeat], resetGroups);
watch(() => view.value?.myHand, hand => {
  const held = new Set(hand?.map(c => c.id));
  const gone = new Set([...groupedIds.value, ...selectedIds.value].filter(id => !held.has(id)));
  if (gone.size) {
    removeFromGroups(gone);
    selectedIds.value = selectedIds.value.filter(id => held.has(id));
  }
});

function toggleCard(cardId: string) {
  soundEngine.playSelect();
  hintCursor.value = 0;
  if (selectedIds.value.includes(cardId)) {
    selectedIds.value = selectedIds.value.filter((id) => id !== cardId);
  } else {
    selectedIds.value = [...selectedIds.value, cardId];
  }
}

function setSelectedCards(cardIds: string[]) {
  soundEngine.playSelect();
  hintCursor.value = 0;
  selectedIds.value = cardIds;
}

function cycleSortMode() {
  const order: SortMode[] = ['smart', 'rank', 'suit', 'pattern'];
  const idx = order.indexOf(sortMode.value);
  sortMode.value = order[(idx + 1) % order.length];
  soundEngine.playDeal();
}

function handleHint() {
  if (!view.value) return;
  const target =
    view.value.lastPlay && view.value.lastPlay.seatIndex !== mySeat.value
      ? view.value.lastPlay.pattern
      : null;
  const hints = getPlayHints(view.value.myHand, target, view.value.levelRank, config.value);
  if (hints.length === 0) {
    if (canPassNow.value) {
      void handlePass();
    } else {
      soundEngine.playError();
    }
    return;
  }
  const picked = hints[hintCursor.value % hints.length];
  hintCursor.value++;
  selectedIds.value = picked.cards.map((c) => c.id);
  soundEngine.playSelect();
}

async function handlePlay() {
  if (!matchedSelectedPattern.value) return;
  const ids = [...selectedIds.value];
  const patType = matchedSelectedPattern.value.type;
  selectedIds.value = [];
  hintCursor.value = 0;
  soundEngine.playCardSnap();
  await sendGameAction({ type: 'PLAY', cardIds: ids, preferredPatternType: patType });
}

async function handlePass() {
  selectedIds.value = [];
  hintCursor.value = 0;
  soundEngine.playPass();
  await sendGameAction({ type: 'PASS' });
}

async function toggleTrustee() {
  await sendGameAction({ type: 'TOGGLE_TRUSTEE', enabled: !view.value.trusteeSeats[mySeat.value] });
}

async function toggleSfx() {
  await appStore.updateSettings({ sfxEnabled: !appStore.settings.sfxEnabled });
}

async function sendGameAction(action: GuandanAction) {
  try {
    await roomStore.client?.sendRequest('GAME_ACTION', action);
  } catch (err) {
    soundEngine.playError();
    roomStore.errorMessage = err instanceof Error ? err.message : '操作失败';
  }
}

async function confirmExit() {
  await roomStore.leaveRoomCleanup(false);
  await router.push('/');
}

// Watch game events for animations, sounds, and local match history recording
watch(
  () => roomStore.lastEvent,
  (ev) => {
    if (!ev) return;
    if (ev.type === 'BOMB_PLAYED' || ev.type === 'STRAIGHT_FLUSH_PLAYED' || ev.type === 'CARDS_REMAINING') {
      const { seatIndex, label, remainingCount } = ev.payload as {
        seatIndex: number;
        label: string;
        remainingCount?: number;
      };
      const player = seatIndex === mySeat.value ? '你' : seatInfo(seatIndex).nickname;
      const countText = remainingCount !== undefined && remainingCount <= 10
        ? `${player}还剩 ${remainingCount} 张牌`
        : undefined;

      if (ev.type === 'BOMB_PLAYED') {
        soundEngine.playBomb();
        showTableNotice(`💥 ${label ?? '炸弹'}!`, countText, true);
      } else if (ev.type === 'STRAIGHT_FLUSH_PLAYED') {
        soundEngine.playStraightFlush();
        showTableNotice('✨ 同花顺!', countText, true);
      } else if (countText) {
        showTableNotice(countText);
      }
    } else if (ev.type === 'JIEFENG') {
      const { fromSeat, toSeat } = ev.payload as { fromSeat: number; toSeat: number };
      showTableNotice((fromSeat + 2) % 4 === toSeat ? '🌬️ 对家接风!' : '🌬️ 下家接风!');
    } else if (ev.type === 'ROUND_STARTED') {
      clearTableNotice();
    } else if (ev.type === 'ROUND_ENDED') {
      soundEngine.playWin();
      const s = view.value?.lastRoundSettlement;
      if (s && roomStore.room) {
        const myTeam = mySeat.value % 2;
        const win = s.winningTeam === myTeam;
        const myRank = s.rankings.find((r) => r.seatIndex === mySeat.value)?.rank;
        void appStore.recordMatch(
          {
            id: `${roomStore.room.roomId}_${s.roundNumber}_${Date.now()}`,
            gameId: 'guandan',
            gameName: '掼蛋',
            roomId: roomStore.room.roomId,
            timestamp: Date.now(),
            durationMs: s.durationMs,
            players: seats.value.map((st) => ({
              playerId: st.playerId || `seat_${st.seatIndex}`,
              nickname: st.nickname,
              seat: st.seatIndex,
              isAi: st.isAi,
              rank: s.rankings.find((r) => r.seatIndex === st.seatIndex)?.rank
            })),
            winnerSummary: s.summary,
            myResult: win ? 'win' : 'lose'
          },
          { isFirstPlace: myRank === 1, isDoubleWin: win && s.upgradeDelta === 3 }
        );
      }
    }
  }
);
</script>
