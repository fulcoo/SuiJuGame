<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4">
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mahjong-settlement-title"
      class="w-full max-w-3xl max-h-[94%] flex flex-col rounded-2xl sm:rounded-3xl border border-amber-400/35 bg-gradient-to-b from-slate-900 via-emerald-950/95 to-slate-950 text-white shadow-2xl overflow-hidden animate-pop-in"
    >
      <!-- Header -->
      <header class="px-3.5 py-2 border-b border-white/10 flex items-center justify-between gap-2 shrink-0 bg-black/25">
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Trophy class="w-4 h-4 text-amber-300" />
          </div>
          <div class="min-w-0">
            <h2 id="mahjong-settlement-title" class="text-sm sm:text-base font-bold text-amber-100 truncate">
              {{ isMatchEnd ? '红中麻将 · 整场战绩总结算' : `第 ${settlement.roundNumber} / ${settlement.totalRounds} 局结算` }}
            </h2>
            <p class="text-[11px] text-emerald-200/80 truncate">{{ settlement.summary }}</p>
          </div>
        </div>

        <!-- Tabs on Match End -->
        <div v-if="isMatchEnd" class="flex items-center gap-1 bg-black/35 p-1 rounded-xl shrink-0">
          <button
            type="button"
            class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition"
            :class="activeTab === 'match' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'"
            @click="activeTab = 'match'"
          >
            整场战绩
          </button>
          <button
            type="button"
            class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition"
            :class="activeTab === 'round' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'"
            @click="activeTab = 'round'"
          >
            末局详情
          </button>
        </div>
      </header>

      <!-- Scrollable Body -->
      <div class="flex-1 overflow-y-auto p-2.5 sm:p-3.5 space-y-2.5">
        <!-- ROUND DETAIL VIEW -->
        <template v-if="!isMatchEnd || activeTab === 'round'">
          <!-- Winner Hands & Melds -->
          <div
            v-for="detail in settlement.winDetails"
            :key="detail.seatIndex"
            class="rounded-2xl border border-amber-400/25 bg-black/30 p-3 space-y-2"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <AvatarBadge :avatar-id="seatAvatar(detail.seatIndex)" :size="26" />
                <span class="text-xs font-bold text-white">
                  {{ seatName(detail.seatIndex) }}
                  <span v-if="detail.seatIndex === settlement.dealer" class="ml-1 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px]">庄</span>
                </span>
                <span class="px-2 py-0.5 rounded-full bg-rose-500/80 text-white text-[10px] font-bold">
                  {{ detail.evaluation.winType === 'zimo' ? '自摸胡' : '抢杠胡' }}
                </span>
              </div>

              <div class="flex flex-wrap items-center gap-1">
                <span
                  v-for="tag in detail.evaluation.tags"
                  :key="tag"
                  class="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35 text-amber-200 text-[10px] font-semibold"
                >
                  {{ tag }}
                </span>
                <span class="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 text-xs font-black">
                  ×{{ detail.evaluation.finalMultiplier }}倍{{ detail.evaluation.capped ? '(封顶)' : '' }}
                </span>
              </div>
            </div>

            <!-- Melds + Hand Tiles -->
            <div class="flex flex-wrap items-center gap-2 pt-1">
              <div
                v-for="(meld, mIdx) in detail.melds"
                :key="mIdx"
                class="flex items-center gap-0.5 px-1.5 py-1 rounded-xl bg-white/5 border border-white/10"
              >
                <MahjongTile
                  v-for="t in meld.tiles"
                  :key="t.id"
                  :tile="t"
                  size="xs"
                />
              </div>

              <div class="flex flex-wrap items-center gap-0.5">
                <MahjongTile
                  v-for="t in detail.handTiles"
                  :key="t.id"
                  :tile="t"
                  variant="hand"
                  size="sm"
                  :highlighted="t.id === detail.winningTile.id"
                  :win-badge="t.id === detail.winningTile.id"
                />
              </div>
            </div>
          </div>

          <!-- Bird Reveal Tray -->
          <div
            v-if="settlement.birdResult && settlement.birdResult.revealedTiles.length > 0"
            class="rounded-2xl border border-emerald-500/25 bg-emerald-950/50 p-3 flex flex-wrap items-center justify-between gap-2.5"
          >
            <div>
              <div class="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                <span>抓鸟结果</span>
                <span class="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                  中 {{ settlement.birdResult.effectiveHitCount }} 鸟
                </span>
                <span
                  v-if="settlement.birdResult.goldenBirdTriggered"
                  class="px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-400 to-rose-500 text-white text-[10px] font-bold"
                >
                  金鸟全中
                </span>
              </div>
              <div class="text-[10px] text-emerald-200/75 mt-0.5">一五九万筒条与红中为中鸟牌</div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <div
                v-for="(item, idx) in settlement.birdResult.revealedTiles"
                :key="idx"
                class="relative"
                :class="item.isHit || settlement.birdResult.goldenBirdTriggered ? 'scale-105' : 'opacity-65'"
              >
                <MahjongTile
                  :tile="item.tile"
                  size="sm"
                  :highlighted="item.isHit || settlement.birdResult.goldenBirdTriggered"
                />
                <span
                  v-if="item.isHit || settlement.birdResult.goldenBirdTriggered"
                  class="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1 rounded bg-amber-400 text-slate-950 text-[9px] font-black leading-tight shadow"
                >
                  中
                </span>
              </div>
            </div>
          </div>

          <!-- 4-Player Round Score Ledger -->
          <div class="rounded-2xl border border-white/10 bg-black/30 overflow-hidden">
            <div class="grid grid-cols-6 gap-1 px-3 py-2 text-[10px] font-semibold text-slate-400 border-b border-white/10 bg-white/5">
              <span class="col-span-2">玩家</span>
              <span class="text-right">胡牌分</span>
              <span class="text-right">抓鸟分</span>
              <span class="text-right">杠牌分</span>
              <span class="text-right">本局/总分</span>
            </div>
            <div
              v-for="seatIdx in [0, 1, 2, 3]"
              :key="seatIdx"
              class="grid grid-cols-6 gap-1 px-3 py-2 items-center text-xs border-b last:border-b-0 border-white/5"
              :class="seatIdx === mySeat ? 'bg-emerald-500/10' : ''"
            >
              <div class="col-span-2 flex items-center gap-1.5 min-w-0">
                <AvatarBadge :avatar-id="seatAvatar(seatIdx)" :size="22" />
                <div class="min-w-0">
                  <div class="font-semibold truncate flex items-center gap-1">
                    <span class="truncate">{{ seatName(seatIdx) }}</span>
                    <span v-if="seatIdx === settlement.dealer" class="text-[9px] px-1 rounded bg-amber-400/25 text-amber-200 shrink-0">庄</span>
                    <span
                      v-if="seatIdx === settlement.dealer && settlement.dealerDoubleApplied && !settlement.isDraw"
                      class="text-[9px] px-1 rounded font-bold shrink-0"
                      :class="settlement.winners.includes(seatIdx) ? 'bg-amber-400 text-slate-950' : 'bg-rose-500/80 text-white'"
                    >
                      {{ settlement.winners.includes(seatIdx) ? '庄赢×2' : '庄付×2' }}
                    </span>
                  </div>
                </div>
              </div>
              <span class="text-right font-mono" :class="deltaColor(settlement.huDeltas[seatIdx])">
                {{ fmtDelta(settlement.huDeltas[seatIdx]) }}
              </span>
              <span class="text-right font-mono" :class="deltaColor(settlement.birdDeltas[seatIdx])">
                {{ fmtDelta(settlement.birdDeltas[seatIdx]) }}
              </span>
              <span class="text-right font-mono" :class="deltaColor(settlement.gangDeltas[seatIdx])">
                {{ fmtDelta(settlement.gangDeltas[seatIdx]) }}
              </span>
              <div class="text-right font-mono leading-tight">
                <div class="font-bold" :class="deltaColor(settlement.roundDeltas[seatIdx])">
                  {{ fmtDelta(settlement.roundDeltas[seatIdx]) }}
                </div>
                <div class="text-[10px] text-slate-400">总 {{ settlement.cumulativeScores[seatIdx] }}</div>
              </div>
            </div>
          </div>

          <div class="text-center text-[11px] text-slate-400">
            下局庄家：{{ seatName(settlement.nextDealer) }}
            <span v-if="settlement.isDraw && settlement.nextDealer === settlement.dealer">（流局连庄）</span>
          </div>
        </template>

        <!-- FULL MATCH SUMMARY VIEW -->
        <template v-else>
          <!-- Rankings -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div
              v-for="r in settlement.rankings"
              :key="r.seatIndex"
              class="rounded-2xl border p-2.5 flex flex-col justify-between gap-1.5"
              :class="
                r.rank === 1
                  ? 'border-amber-400/60 bg-gradient-to-br from-amber-500/20 to-rose-500/10'
                  : 'border-white/10 bg-white/5'
              "
            >
              <div class="flex items-center justify-between">
                <span
                  class="px-1.5 py-0.5 rounded text-[10px] font-black"
                  :class="r.rank === 1 ? 'bg-amber-400 text-slate-950' : 'bg-slate-700 text-slate-200'"
                >
                  {{ r.rank === 1 ? '冠军' : r.label }}
                </span>
                <span
                  class="text-sm font-black font-mono"
                  :class="deltaColor(settlement.cumulativeScores[r.seatIndex])"
                >
                  {{ fmtDelta(settlement.cumulativeScores[r.seatIndex]) }}
                </span>
              </div>
              <div class="flex items-center gap-1.5 min-w-0">
                <AvatarBadge :avatar-id="seatAvatar(r.seatIndex)" :size="24" />
                <span class="text-xs font-semibold truncate">{{ seatName(r.seatIndex) }}</span>
              </div>
            </div>
          </div>

          <!-- 15-item Stats Matrix -->
          <div class="rounded-2xl border border-white/10 bg-black/30 overflow-x-auto">
            <table class="w-full text-[11px] text-left">
              <thead>
                <tr class="border-b border-white/10 bg-white/5 text-slate-400">
                  <th class="px-2.5 py-2 font-semibold">统计项目</th>
                  <th v-for="s in [0, 1, 2, 3]" :key="s" class="px-2 py-2 text-right font-semibold truncate max-w-[76px]">
                    {{ seatName(s) }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-white/5">
                <tr v-for="row in statRows" :key="row.label">
                  <td class="px-2.5 py-1.5 text-slate-300 whitespace-nowrap">{{ row.label }}</td>
                  <td
                    v-for="s in [0, 1, 2, 3]"
                    :key="s"
                    class="px-2 py-1.5 text-right font-mono"
                    :class="row.highlight ? 'font-bold text-amber-300' : 'text-slate-200'"
                  >
                    {{ row.getValue(settlement.matchStats[s]) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Pattern Breakdown per Player -->
          <div class="rounded-2xl border border-white/10 bg-black/25 p-3 space-y-2">
            <div class="text-xs font-bold text-amber-200">特殊牌型胡牌统计</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div
                v-for="st in settlement.matchStats"
                :key="st.seatIndex"
                class="rounded-xl bg-white/5 px-2.5 py-2 text-[11px] space-y-1"
              >
                <div class="font-semibold text-white">{{ seatName(st.seatIndex) }}</div>
                <div class="flex flex-wrap gap-1 text-[10px]">
                  <template v-for="p in activePatternBadges(st)" :key="p.label">
                    <span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-500/30">
                      {{ p.label }} ×{{ p.count }}
                    </span>
                  </template>
                  <span v-if="activePatternBadges(st).length === 0" class="text-slate-400">暂无胡牌记录</span>
                </div>
              </div>
            </div>
          </div>

          <!-- Round History -->
          <div class="rounded-2xl border border-white/10 bg-black/25 p-3 space-y-2">
            <div class="text-xs font-bold text-amber-200">每局详细积分记录</div>
            <div class="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              <div
                v-for="entry in settlement.roundHistory"
                :key="entry.roundNumber"
                class="rounded-xl bg-white/5 px-2.5 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-2"
              >
                <div class="font-semibold text-slate-200">
                  第{{ entry.roundNumber }}局 ·
                  {{
                    entry.resultType === 'draw'
                      ? '流局'
                      : entry.resultType === 'qiang_gang'
                        ? `抢杠胡(${entry.winners.map((w) => seatName(w)).join('、')})`
                        : `自摸(${seatName(entry.winners[0])})`
                  }}
                </div>
                <div class="flex items-center gap-2 font-mono text-[10px]">
                  <span
                    v-for="s in [0, 1, 2, 3]"
                    :key="s"
                    :class="deltaColor(entry.roundDeltas[s])"
                  >
                    {{ seatShortName(s) }}:{{ fmtDelta(entry.roundDeltas[s]) }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </template>
      </div>

      <!-- Footer -->
      <footer class="px-3.5 py-2 border-t border-white/10 bg-black/30 flex gap-2.5 shrink-0">
        <button
          type="button"
          class="flex-1 min-h-[38px] rounded-xl border border-slate-700 text-xs sm:text-sm font-semibold text-slate-200 hover:bg-slate-800 transition"
          @click="$emit('exit')"
        >
          返回大厅
        </button>
        <button
          v-if="!isMatchEnd && isHost"
          type="button"
          class="flex-1 min-h-[38px] rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-black shadow-lg hover:brightness-105 transition"
          @click="$emit('next-round')"
        >
          开启第 {{ settlement.roundNumber + 1 }} 局
        </button>
        <div
          v-else-if="!isMatchEnd && !isHost"
          class="flex-1 min-h-[38px] rounded-xl bg-slate-800 text-slate-400 text-xs flex items-center justify-center"
        >
          等待房主开启下一局...
        </div>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import { Trophy } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import type { RoomSeat } from '@/core/room/types';
import type { MahjongSettlement, PatternStatKey, PlayerMatchStats } from '../types';
import MahjongTile from './MahjongTile.vue';

const props = defineProps<{
  settlement: MahjongSettlement;
  seats: RoomSeat[];
  mySeat: number;
  isHost: boolean;
  isMatchEnd: boolean;
}>();

defineEmits<{
  (e: 'next-round'): void;
  (e: 'exit'): void;
}>();

const activeTab = ref<'match' | 'round'>(props.isMatchEnd ? 'match' : 'round');
watch(
  () => props.isMatchEnd,
  (ended) => {
    activeTab.value = ended ? 'match' : 'round';
  }
);

function seatName(idx: number): string {
  return props.seats[idx]?.nickname || `座位${idx + 1}`;
}

function seatShortName(idx: number): string {
  return seatName(idx).slice(0, 3);
}

function seatAvatar(idx: number): string {
  return props.seats[idx]?.avatar || 'av1';
}

function fmtDelta(n: number): string {
  return n > 0 ? `+${n}` : `${n}`;
}

function deltaColor(n: number): string {
  if (n > 0) return 'text-amber-300';
  if (n < 0) return 'text-rose-300';
  return 'text-slate-400';
}

const statRows: Array<{
  label: string;
  highlight?: boolean;
  getValue: (st: PlayerMatchStats) => string | number;
}> = [
  { label: '累计积分', highlight: true, getValue: (st) => fmtDelta(st.totalScore) },
  { label: '胡牌 / 自摸 / 抢杠', getValue: (st) => `${st.winCount} / ${st.zimoCount} / ${st.qiangGangHuCount}` },
  { label: '四红中 / 无红中胡', getValue: (st) => `${st.fourHongzhongWinCount} / ${st.noHongzhongWinCount}` },
  { label: '明杠 / 暗杠 / 补杠', getValue: (st) => `${st.mingGangCount} / ${st.anGangCount} / ${st.buGangCount}` },
  { label: '总中鸟数量', getValue: (st) => `${st.totalBirdHits} 鸟` },
  { label: '单局最高得分', getValue: (st) => st.maxRoundScore },
  { label: '单局最高倍率', getValue: (st) => `${st.maxRoundMultiplier}×` }
];

const PATTERN_STAT_LABELS: Array<{ key: PatternStatKey; label: string }> = [
  { key: 'ping_hu', label: '平胡' },
  { key: 'peng_peng_hu', label: '碰碰胡' },
  { key: 'qi_dui', label: '七对' },
  { key: 'haohua_qi_dui', label: '豪华七对' },
  { key: 'shuang_haohua_qi_dui', label: '双豪华七对' },
  { key: 'san_haohua_qi_dui', label: '三豪华七对' },
  { key: 'qing_yi_se', label: '清一色' },
  { key: 'no_hongzhong', label: '无红中' },
  { key: 'gang_shang_kai_hua', label: '杠上开花' },
  { key: 'four_hongzhong', label: '四红中' },
  { key: 'tian_hu', label: '天胡' },
  { key: 'di_hu', label: '地胡' }
];

function activePatternBadges(st: PlayerMatchStats) {
  return PATTERN_STAT_LABELS.filter((item) => st.patternWinCounts[item.key] > 0).map((item) => ({
    label: item.label,
    count: st.patternWinCounts[item.key]
  }));
}
</script>
