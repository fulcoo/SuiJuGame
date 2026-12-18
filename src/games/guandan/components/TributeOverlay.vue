<template>
  <div class="rounded-2xl bg-black/65 backdrop-blur-md border border-champagne-300/30 p-4 text-white max-w-md w-full mx-auto shadow-2xl animate-pop-in">
    <div class="text-center mb-3">
      <div class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 text-xs font-semibold mb-1.5">
        {{ view.phase === 'TRIBUTE' ? '进贡阶段' : '还贡阶段' }}
      </div>
      <h3 class="text-base font-bold">{{ headline }}</h3>
      <p class="text-xs text-slate-300 mt-1">{{ subline }}</p>
    </div>

    <!-- Valid candidate cards when it is my turn to tribute / return tribute -->
    <div v-if="eligibleCards.length > 0" class="flex flex-wrap justify-center gap-2 my-3">
      <button
        v-for="card in eligibleCards"
        :key="card.id"
        type="button"
        class="transition hover:scale-105"
        @click="pickedId = card.id"
      >
        <PokerCard :card="card" :level-rank="view.levelRank" :selected="pickedId === card.id" compact />
      </button>
    </div>

    <button
      v-if="eligibleCards.length > 0"
      type="button"
      :disabled="!pickedId"
      class="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-slate-950 font-bold text-sm"
      @click="submit"
    >
      {{ view.phase === 'TRIBUTE' ? '确认进贡' : '确认还贡' }}
    </button>

    <div v-else class="text-center text-xs text-slate-300 py-2">
      正在等待对应玩家完成操作...
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { RoomSeat } from '@/core/room/types';
import { formatRankLabel } from '../engine/deck';
import { getValidReturnTributeCards, getValidTributeCards } from '../engine/stateMachine';
import type { GuandanConfig, GuandanPlayerView } from '../types';
import PokerCard from './PokerCard.vue';

const props = defineProps<{
  view: GuandanPlayerView;
  seats: RoomSeat[];
  config: GuandanConfig;
}>();

const emit = defineEmits<{
  (e: 'submit-tribute', cardId: string): void;
  (e: 'submit-return', cardId: string): void;
}>();

const pickedId = ref('');

const myTributeTask = computed(() =>
  props.view.phase === 'TRIBUTE'
    ? props.view.tributeTasks.find((t) => t.fromSeat === props.view.mySeat && !t.hasTributed)
    : undefined
);

const myReturnTask = computed(() =>
  props.view.phase === 'RETURN_TRIBUTE'
    ? props.view.tributeTasks.find((t) => t.toSeat === props.view.mySeat && !t.hasReturned)
    : undefined
);

const eligibleCards = computed(() => {
  if (myTributeTask.value) {
    return getValidTributeCards(props.view.myHand, props.view.levelRank);
  }
  if (myReturnTask.value) {
    return getValidReturnTributeCards(props.view.myHand, props.config);
  }
  return [];
});

watch(eligibleCards, (list) => {
  if (list.length > 0 && !list.some((c) => c.id === pickedId.value)) {
    pickedId.value = list[0].id;
  }
}, { immediate: true });

const headline = computed(() => {
  if (myTributeTask.value) {
    const targetName = props.seats[myTributeTask.value.toSeat]?.nickname ?? `座位${myTributeTask.value.toSeat + 1}`;
    return `请向 ${targetName} 进贡`;
  }
  if (myReturnTask.value) {
    const targetName = props.seats[myReturnTask.value.fromSeat]?.nickname ?? `座位${myReturnTask.value.fromSeat + 1}`;
    return `请向 ${targetName} 还贡`;
  }
  return props.view.phase === 'TRIBUTE' ? '等待下家进贡' : '等待赢家还贡';
});

const subline = computed(() => {
  if (myTributeTask.value) {
    return '规则要求：必须进贡除红桃级牌（癞子）之外最大的单牌';
  }
  if (myReturnTask.value) {
    const maxLabel =
      props.config.returnTributeMaxRank >= 14 ? '任意非王牌' : `不大于 ${formatRankLabel(props.config.returnTributeMaxRank)} 的非王牌`;
    return `请选择一张 ${maxLabel} 还给进贡者`;
  }
  return '进贡还贡完成后将自动开始出牌';
});

function submit() {
  if (!pickedId.value) return;
  if (myTributeTask.value) {
    emit('submit-tribute', pickedId.value);
  } else if (myReturnTask.value) {
    emit('submit-return', pickedId.value);
  }
}
</script>
