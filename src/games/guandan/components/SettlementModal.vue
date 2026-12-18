<template>
  <div class="settlement-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm">
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settlement-title"
      class="settlement-dialog flex max-h-full w-full max-w-md flex-col gap-2 rounded-2xl border border-champagne-400/30 bg-gradient-to-b from-slate-800 to-slate-900 px-3 py-2.5 text-white shadow-2xl animate-pop-in"
    >
      <div class="grid min-h-0 gap-1.5 overflow-y-auto">
        <header class="pb-1 text-center">
          <div class="flex flex-wrap items-center justify-center gap-x-2 text-xs">
            <span id="settlement-title" class="inline-flex items-center gap-1 font-semibold text-champagne-200">
              <Trophy class="w-3.5 h-3.5" />
              {{ isMatchEnd ? '整场决胜结算' : `第 ${settlement.roundNumber} 局结算` }}
            </span>
            <span class="text-slate-400">本局耗时 {{ formatDuration(settlement.durationMs) }}</span>
          </div>
          <h2 class="mt-0.5 text-base leading-snug font-bold text-champagne-100">{{ settlement.summary }}</h2>
        </header>

        <!-- Team Levels -->
        <div class="grid grid-cols-2 gap-2">
          <div
            v-for="(team, index) in ['南北队', '东西队']"
            :key="team"
            class="rounded-lg border px-2.5 py-1"
            :class="myTeam === index ? 'border-emerald-500/50 bg-emerald-950/50' : 'border-white/10 bg-slate-950/35'"
          >
            <div class="flex flex-wrap items-center gap-x-1.5">
              <span class="text-xs font-semibold text-slate-200">{{ team }}</span>
              <span v-if="myTeam === index" class="text-[10px] font-medium text-emerald-300">我方</span>
              <span class="ml-auto shrink-0 text-sm font-bold text-champagne-200 min-[480px]:order-1">
                打 {{ formatRankLabel(settlement.teamLevels[index]) }}
              </span>
              <span
                v-if="settlement.teamLevels[index] === 14"
                class="basis-full text-[11px] text-amber-300 min-[480px]:basis-auto"
              >
                打 A 尝试第 {{ settlement.teamATries[index] }} 次
              </span>
            </div>
          </div>
        </div>

        <!-- Rankings -->
        <div class="settlement-rankings grid gap-x-2 gap-y-1">
          <div
            v-for="item in settlement.rankings"
            :key="item.seatIndex"
            class="flex min-w-0 items-center gap-1.5 rounded-lg bg-white/5 px-2 py-1"
          >
            <span
              class="shrink-0 px-1.5 py-0.5 rounded text-xs font-bold"
              :class="item.rank <= 2 ? 'bg-amber-400 text-slate-950' : 'bg-slate-700 text-slate-200'"
            >
              {{ item.label }}
            </span>
            <AvatarBadge :avatar-id="seats[item.seatIndex]?.avatar || 'av1'" :size="22" />
            <span class="min-w-0 flex-1 truncate text-sm font-medium" :title="seats[item.seatIndex]?.nickname">
              {{ seats[item.seatIndex]?.nickname || `座位${item.seatIndex + 1}` }}
            </span>
            <span class="shrink-0 text-[11px] text-slate-400">{{ item.seatIndex % 2 === 0 ? '南北队' : '东西队' }}</span>
          </div>
        </div>

        <!-- Next round tribute preview -->
        <div class="border-t border-white/10 pt-0.5 text-center text-xs text-slate-300">
          {{ settlement.nextRoundPreview }}
        </div>
      </div>

      <div class="flex shrink-0 gap-2">
        <button
          type="button"
          class="min-h-[44px] flex-1 rounded-xl border border-slate-700 text-sm font-medium text-slate-200 hover:bg-slate-800"
          @click="$emit('exit')"
        >
          返回大厅
        </button>
        <button
          v-if="!isMatchEnd && isHost"
          type="button"
          class="min-h-[44px] flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold"
          @click="$emit('next-round')"
        >
          继续下一局
        </button>
        <div
          v-else-if="!isMatchEnd && !isHost"
          class="min-h-[44px] flex-1 rounded-xl bg-slate-800 text-slate-400 text-xs flex items-center justify-center"
        >
          等待房主开启下一局...
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Trophy } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import type { RoomSeat } from '@/core/room/types';
import { formatRankLabel } from '../engine/deck';
import type { GuandanSettlement } from '../types';

const props = defineProps<{
  settlement: GuandanSettlement;
  seats: RoomSeat[];
  mySeat: number;
  isHost: boolean;
  isMatchEnd: boolean;
}>();

defineEmits<{
  (e: 'next-round'): void;
  (e: 'exit'): void;
}>();

const myTeam = computed(() => props.mySeat % 2);

function formatDuration(ms: number): string {
  const sec = Math.max(1, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}分${s}秒` : `${s}秒`;
}
</script>

<style scoped>
.settlement-overlay {
  padding: max(8px, var(--safe-top)) max(8px, var(--safe-right))
    max(8px, var(--safe-bottom)) max(8px, var(--safe-left));
}

@media (min-width: 480px) {
  .settlement-dialog {
    max-width: 34rem;
  }

  .settlement-rankings {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
