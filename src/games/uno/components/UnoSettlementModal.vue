<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3"
    role="dialog"
    aria-modal="true"
    aria-label="UNO 对局结算"
  >
    <section
      class="w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl bg-slate-900/95 border border-white/15 text-white p-4 sm:p-5 shadow-2xl space-y-3.5 animate-pop-in"
    >
      <!-- Winner Header -->
      <div class="text-center space-y-1.5">
        <div
          class="mx-auto w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg"
          :class="isMyWin ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950' : 'bg-white/10 text-amber-300'"
        >
          <Trophy class="w-6 h-6" />
        </div>
        <h2 class="text-base sm:text-lg font-black tracking-wide">
          {{ isMyWin ? '恭喜获胜！UNO 清空手牌' : `${winnerName} 获胜！` }}
        </h2>
        <div class="flex items-center justify-center gap-2 text-xs text-slate-300">
          <span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold">
            +{{ settlement.winnerPoints }} 分
          </span>
          <span>共 {{ settlement.turnCount }} 手</span>
        </div>
      </div>

      <!-- Rankings -->
      <div class="space-y-1.5">
        <div
          v-for="row in settlement.rankings"
          :key="row.seatIndex"
          class="flex items-center gap-2.5 p-2.5 rounded-2xl border transition"
          :class="
            row.seatIndex === mySeat
              ? 'bg-amber-500/15 border-amber-400/50'
              : 'bg-white/5 border-white/10'
          "
        >
          <span
            class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0"
            :class="
              row.rank === 1
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/10 text-slate-300'
            "
          >
            {{ row.rank }}
          </span>
          <AvatarBadge :avatar-id="seatAvatar(row.seatIndex)" :size="28" />
          <div class="min-w-0 flex-1">
            <div class="text-xs font-bold truncate">
              {{ seatName(row.seatIndex) }}
              <span v-if="row.seatIndex === mySeat" class="text-[10px] text-amber-300 ml-1">(我)</span>
            </div>
          </div>
          <span class="text-xs font-semibold shrink-0" :class="row.rank === 1 ? 'text-amber-300' : 'text-slate-300'">
            {{ row.label }}
          </span>
        </div>
      </div>

      <!-- Actions -->
      <div class="flex gap-2.5 pt-1">
        <button
          type="button"
          class="flex-1 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-semibold transition"
          @click="$emit('leave')"
        >
          返回大厅
        </button>
        <button
          v-if="isHost"
          type="button"
          :disabled="restarting"
          class="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-105 disabled:opacity-50 text-slate-950 text-xs font-black shadow-lg transition"
          @click="$emit('restart')"
        >
          {{ restarting ? '开启中...' : '再来一局' }}
        </button>
      </div>
      <p v-if="!isHost" class="text-center text-[11px] text-slate-400">等待房主开启下一局</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Trophy } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import type { RoomSeat } from '@/core/room/types';
import type { UnoSettlement } from '../types';

const props = defineProps<{
  settlement: UnoSettlement;
  seats: RoomSeat[];
  mySeat: number;
  isHost: boolean;
  restarting: boolean;
}>();

defineEmits<{
  (e: 'restart'): void;
  (e: 'leave'): void;
}>();

const isMyWin = computed(() => props.settlement.winnerSeat === props.mySeat);

function seatName(seatIndex: number): string {
  return props.seats[seatIndex]?.nickname ?? `${seatIndex + 1} 号位`;
}

function seatAvatar(seatIndex: number): string {
  return props.seats[seatIndex]?.avatar ?? 'av1';
}

const winnerName = computed(() => seatName(props.settlement.winnerSeat));
</script>
