<template>
  <div
    class="pointer-events-none absolute z-[38]"
    :class="wrapperPositionClass"
  >
    <Transition name="seat-bubble" mode="out-in">
      <div
        v-if="bubble"
        :key="bubble.id"
        data-chat-bubble
        :data-chat-bubble-seat="seatIndex"
        aria-live="polite"
        class="relative w-max max-w-[180px] sm:max-w-[220px] rounded-2xl bg-slate-900/92 text-white backdrop-blur-md border px-3 py-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.45)]"
        :class="isSelf ? 'border-emerald-400/75' : 'border-white/22'"
      >
        <!-- Directional speech tail pointing toward the seat card -->
        <span
          aria-hidden="true"
          class="absolute w-2.5 h-2.5 rotate-45 bg-slate-900/92"
          :class="[tailClass, isSelf ? 'border-emerald-400/75' : 'border-white/22']"
        />

        <!-- Bubble Content -->
        <div v-if="bubble.kind === 'emoji'" class="relative z-10 flex items-center gap-1.5">
          <span class="text-2xl sm:text-3xl leading-none animate-emoji-pop">{{ bubble.content }}</span>
          <span
            v-if="emojiLabel(bubble.emojiId)"
            class="text-[11px] font-semibold text-white/90 px-1.5 py-0.5 rounded-md bg-white/10 whitespace-nowrap"
          >
            {{ emojiLabel(bubble.emojiId) }}
          </span>
        </div>

        <div
          v-else-if="bubble.kind === 'quick'"
          class="relative z-10 flex items-center gap-1 text-xs font-semibold text-white leading-snug"
        >
          <Sparkles class="w-3 h-3 text-amber-300 shrink-0" />
          <span class="break-words">{{ bubble.content }}</span>
        </div>

        <div
          v-else
          class="relative z-10 text-xs text-white/95 leading-snug break-words"
        >
          {{ bubble.content }}
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { Sparkles } from 'lucide-vue-next';
import { CHAT_EMOJIS } from '@/core/chat/presets';
import { useAppStore } from '@/stores/app';
import { useRoomStore } from '@/stores/room';

export type SeatBubblePlacement =
  | 'above'
  | 'above-start'
  | 'above-end'
  | 'below'
  | 'below-start'
  | 'below-end'
  | 'left'
  | 'right';

const props = withDefaults(
  defineProps<{
    seatIndex: number;
    placement?: SeatBubblePlacement;
  }>(),
  {
    placement: 'below'
  }
);

const appStore = useAppStore();
const roomStore = useRoomStore();

const bubble = computed(() => roomStore.activeSeatBubbles[props.seatIndex] ?? null);
const isSelf = computed(() => bubble.value?.playerId === appStore.profile.playerId);

function emojiLabel(id?: string): string {
  if (!id) return '';
  return CHAT_EMOJIS.find((e) => e.id === id)?.label ?? '';
}

const wrapperPositionClass = computed(() => {
  switch (props.placement) {
    case 'below-start':
      return 'top-full mt-2 left-0';
    case 'below-end':
      return 'top-full mt-2 right-0';
    case 'above':
      return 'bottom-full mb-2 left-1/2 -translate-x-1/2';
    case 'above-start':
      return 'bottom-full mb-2 left-0';
    case 'above-end':
      return 'bottom-full mb-2 right-0';
    case 'right':
      return 'left-full ml-2 top-1/2 -translate-y-1/2';
    case 'left':
      return 'right-full mr-2 top-1/2 -translate-y-1/2';
    case 'below':
    default:
      return 'top-full mt-2 left-1/2 -translate-x-1/2';
  }
});

const tailClass = computed(() => {
  switch (props.placement) {
    case 'below-start':
      return '-top-[5px] left-4 border-t border-l';
    case 'below-end':
      return '-top-[5px] right-4 border-t border-l';
    case 'above':
      return '-bottom-[5px] left-1/2 -translate-x-1/2 border-b border-r';
    case 'above-start':
      return '-bottom-[5px] left-4 border-b border-r';
    case 'above-end':
      return '-bottom-[5px] right-4 border-b border-r';
    case 'right':
      return '-left-[5px] top-1/2 -translate-y-1/2 border-b border-l';
    case 'left':
      return '-right-[5px] top-1/2 -translate-y-1/2 border-t border-r';
    case 'below':
    default:
      return '-top-[5px] left-1/2 -translate-x-1/2 border-t border-l';
  }
});
</script>
