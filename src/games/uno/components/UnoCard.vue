<template>
  <button
    v-if="interactive"
    type="button"
    :disabled="disabled"
    :data-card-id="card?.id"
    :data-playable="playable ? 'true' : 'false'"
    class="uno-card-shell relative select-none text-left transition-all duration-200 focus:outline-none"
    :class="[
      sizeClass,
      playable && !disabled
        ? 'uno-card-playable cursor-pointer hover:-translate-y-3 active:scale-95'
        : dimmed
          ? 'uno-card-dimmed cursor-default'
          : 'cursor-default',
      highlighted ? 'uno-card-highlighted' : ''
    ]"
    @click="$emit('click')"
  >
    <svg viewBox="0 0 120 176" class="w-full h-full drop-shadow-card overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient :id="`grad-${uid}`" x1="12%" y1="0%" x2="88%" y2="100%">
          <stop offset="0%" :stop-color="palette.top" />
          <stop offset="52%" :stop-color="palette.mid" />
          <stop offset="100%" :stop-color="palette.bot" />
        </linearGradient>
        <linearGradient :id="`gloss-${uid}`" x1="0%" y1="0%" x2="100%" y2="80%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34" />
          <stop offset="42%" stop-color="#ffffff" stop-opacity="0.06" />
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
        </linearGradient>
        <linearGradient :id="`back-${uid}`" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#27272a" />
          <stop offset="55%" stop-color="#111827" />
          <stop offset="100%" stop-color="#09090b" />
        </linearGradient>
      </defs>

      <!-- Outer crisp white card rim -->
      <rect x="2" y="2" width="116" height="172" rx="14" fill="#ffffff" />
      <rect x="2" y="2" width="116" height="172" rx="14" fill="none" stroke="rgba(15,23,42,0.18)" stroke-width="1.5" />

      <template v-if="faceDown || !card">
        <rect x="8" y="8" width="104" height="160" rx="10" :fill="`url(#back-${uid})`" />
        <rect x="12" y="12" width="96" height="152" rx="8" fill="none" stroke="rgba(251,191,36,0.32)" stroke-width="1.2" />
        <g transform="translate(60 88) rotate(-24)">
          <ellipse cx="0" cy="0" rx="44" ry="28" fill="#dc2626" stroke="#fde047" stroke-width="2.5" />
          <text
            x="0"
            y="9"
            text-anchor="middle"
            font-size="25"
            font-weight="900"
            font-style="italic"
            letter-spacing="1.5"
            fill="#fef08a"
            stroke="#7f1d1d"
            stroke-width="2.5"
            paint-order="stroke"
          >
            UNO
          </text>
        </g>
        <path d="M8 18 Q60 40 112 18 L112 8 L8 8 Z" :fill="`url(#gloss-${uid})`" />
      </template>

      <template v-else>
        <!-- Colored inner field -->
        <rect x="8" y="8" width="104" height="160" rx="10" :fill="`url(#grad-${uid})`" />
        <rect x="11" y="11" width="98" height="154" rx="8" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1" />

        <!-- Signature tilted white oval -->
        <g transform="translate(60 88) rotate(-24)">
          <ellipse
            cx="0"
            cy="0"
            rx="44"
            ry="60"
            :fill="card.color === 'wild' ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.22)'"
            stroke="rgba(255,255,255,0.88)"
            stroke-width="2.6"
          />
        </g>

        <!-- Top-left corner index -->
        <text
          x="16"
          y="30"
          font-size="18"
          font-weight="900"
          font-style="italic"
          fill="#ffffff"
          :stroke="palette.stroke"
          stroke-width="2.4"
          paint-order="stroke"
        >
          {{ cornerText }}
        </text>

        <!-- Bottom-right corner index -->
        <g transform="translate(104 146) rotate(180)">
          <text
            x="0"
            y="0"
            font-size="18"
            font-weight="900"
            font-style="italic"
            fill="#ffffff"
            :stroke="palette.stroke"
            stroke-width="2.4"
            paint-order="stroke"
          >
            {{ cornerText }}
          </text>
        </g>

        <!-- Center Artwork -->
        <g v-if="isNumber" transform="translate(60 107)">
          <text
            x="0"
            y="0"
            text-anchor="middle"
            font-size="60"
            font-weight="900"
            font-style="italic"
            fill="#ffffff"
            :stroke="palette.stroke"
            stroke-width="5.5"
            paint-order="stroke"
          >
            {{ card.value }}
          </text>
          <line
            v-if="card.value === '6' || card.value === '9'"
            x1="-15"
            y1="8"
            x2="13"
            y2="8"
            stroke="#ffffff"
            stroke-width="4"
            stroke-linecap="round"
          />
        </g>

        <!-- Skip symbol -->
        <g v-else-if="card.value === 'skip'" transform="translate(60 88)">
          <circle cx="0" cy="0" r="24" fill="none" stroke="#ffffff" stroke-width="7" />
          <line x1="-17" y1="-17" x2="17" y2="17" stroke="#ffffff" stroke-width="7" stroke-linecap="round" />
        </g>

        <!-- Reverse symbol -->
        <g v-else-if="card.value === 'reverse'" transform="translate(60 88) rotate(-25)">
          <path
            d="M-22 -8 H8 V-18 L28 -3 L8 12 V2 H-22 Z"
            fill="#ffffff"
            :stroke="palette.stroke"
            stroke-width="2"
            stroke-linejoin="round"
          />
          <path
            d="M22 8 H-8 V18 L-28 3 L-8 -12 V-2 H22 Z"
            fill="#ffffff"
            :stroke="palette.stroke"
            stroke-width="2"
            stroke-linejoin="round"
          />
        </g>

        <!-- Draw Two (+2) dual cards -->
        <g v-else-if="card.value === 'draw2'" transform="translate(60 88)">
          <rect
            x="-22"
            y="-14"
            width="28"
            height="40"
            rx="5"
            fill="#ffffff"
            :stroke="palette.stroke"
            stroke-width="2.2"
            transform="rotate(-10)"
          />
          <rect
            x="-4"
            y="-26"
            width="28"
            height="40"
            rx="5"
            fill="#ffffff"
            :stroke="palette.stroke"
            stroke-width="2.2"
            transform="rotate(8)"
          />
        </g>

        <!-- Wild 4-color oval -->
        <g v-else-if="card.value === 'wild'" transform="translate(60 88) rotate(-22)">
          <path d="M0,0 L0,-34 A26,34 0 0,1 26,0 Z" fill="#ef4444" />
          <path d="M0,0 L26,0 A26,34 0 0,1 0,34 Z" fill="#3b82f6" />
          <path d="M0,0 L0,34 A26,34 0 0,1 -26,0 Z" fill="#facc15" />
          <path d="M0,0 L-26,0 A26,34 0 0,1 0,-34 Z" fill="#10b981" />
          <ellipse cx="0" cy="0" rx="26" ry="34" fill="none" stroke="#ffffff" stroke-width="2.8" />
        </g>

        <!-- Wild Draw 4 (+4) 4 fanned mini cards -->
        <g v-else-if="card.value === 'wild4'" transform="translate(60 88)">
          <rect x="-28" y="-10" width="22" height="32" rx="4" fill="#ef4444" stroke="#ffffff" stroke-width="2" transform="rotate(-18)" />
          <rect x="-14" y="-22" width="22" height="32" rx="4" fill="#3b82f6" stroke="#ffffff" stroke-width="2" transform="rotate(-4)" />
          <rect x="0" y="-18" width="22" height="32" rx="4" fill="#facc15" stroke="#ffffff" stroke-width="2" transform="rotate(8)" />
          <rect x="10" y="-4" width="22" height="32" rx="4" fill="#10b981" stroke="#ffffff" stroke-width="2" transform="rotate(20)" />
        </g>

        <!-- Specular top gloss -->
        <path d="M8 28 Q60 54 112 24 L112 8 L8 8 Z" :fill="`url(#gloss-${uid})`" />
      </template>
    </svg>
  </button>

  <div
    v-else
    :data-card-id="card?.id"
    class="uno-card-shell relative select-none"
    :class="sizeClass"
  >
    <svg viewBox="0 0 120 176" class="w-full h-full drop-shadow-card overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient :id="`grad-${uid}`" x1="12%" y1="0%" x2="88%" y2="100%">
          <stop offset="0%" :stop-color="palette.top" />
          <stop offset="52%" :stop-color="palette.mid" />
          <stop offset="100%" :stop-color="palette.bot" />
        </linearGradient>
        <linearGradient :id="`gloss-${uid}`" x1="0%" y1="0%" x2="100%" y2="80%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34" />
          <stop offset="42%" stop-color="#ffffff" stop-opacity="0.06" />
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
        </linearGradient>
        <linearGradient :id="`back-${uid}`" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#27272a" />
          <stop offset="55%" stop-color="#111827" />
          <stop offset="100%" stop-color="#09090b" />
        </linearGradient>
      </defs>

      <rect x="2" y="2" width="116" height="172" rx="14" fill="#ffffff" />
      <rect x="2" y="2" width="116" height="172" rx="14" fill="none" stroke="rgba(15,23,42,0.18)" stroke-width="1.5" />

      <template v-if="faceDown || !card">
        <rect x="8" y="8" width="104" height="160" rx="10" :fill="`url(#back-${uid})`" />
        <rect x="12" y="12" width="96" height="152" rx="8" fill="none" stroke="rgba(251,191,36,0.32)" stroke-width="1.2" />
        <g transform="translate(60 88) rotate(-24)">
          <ellipse cx="0" cy="0" rx="44" ry="28" fill="#dc2626" stroke="#fde047" stroke-width="2.5" />
          <text
            x="0"
            y="9"
            text-anchor="middle"
            font-size="25"
            font-weight="900"
            font-style="italic"
            letter-spacing="1.5"
            fill="#fef08a"
            stroke="#7f1d1d"
            stroke-width="2.5"
            paint-order="stroke"
          >
            UNO
          </text>
        </g>
        <path d="M8 18 Q60 40 112 18 L112 8 L8 8 Z" :fill="`url(#gloss-${uid})`" />
      </template>

      <template v-else>
        <rect x="8" y="8" width="104" height="160" rx="10" :fill="`url(#grad-${uid})`" />
        <rect x="11" y="11" width="98" height="154" rx="8" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1" />
        <g transform="translate(60 88) rotate(-24)">
          <ellipse
            cx="0"
            cy="0"
            rx="44"
            ry="60"
            :fill="card.color === 'wild' ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.22)'"
            stroke="rgba(255,255,255,0.88)"
            stroke-width="2.6"
          />
        </g>
        <text
          x="16"
          y="30"
          font-size="18"
          font-weight="900"
          font-style="italic"
          fill="#ffffff"
          :stroke="palette.stroke"
          stroke-width="2.4"
          paint-order="stroke"
        >
          {{ cornerText }}
        </text>
        <g transform="translate(104 146) rotate(180)">
          <text
            x="0"
            y="0"
            font-size="18"
            font-weight="900"
            font-style="italic"
            fill="#ffffff"
            :stroke="palette.stroke"
            stroke-width="2.4"
            paint-order="stroke"
          >
            {{ cornerText }}
          </text>
        </g>
        <g v-if="isNumber" transform="translate(60 107)">
          <text
            x="0"
            y="0"
            text-anchor="middle"
            font-size="60"
            font-weight="900"
            font-style="italic"
            fill="#ffffff"
            :stroke="palette.stroke"
            stroke-width="5.5"
            paint-order="stroke"
          >
            {{ card.value }}
          </text>
          <line
            v-if="card.value === '6' || card.value === '9'"
            x1="-15"
            y1="8"
            x2="13"
            y2="8"
            stroke="#ffffff"
            stroke-width="4"
            stroke-linecap="round"
          />
        </g>
        <g v-else-if="card.value === 'skip'" transform="translate(60 88)">
          <circle cx="0" cy="0" r="24" fill="none" stroke="#ffffff" stroke-width="7" />
          <line x1="-17" y1="-17" x2="17" y2="17" stroke="#ffffff" stroke-width="7" stroke-linecap="round" />
        </g>
        <g v-else-if="card.value === 'reverse'" transform="translate(60 88) rotate(-25)">
          <path d="M-22 -8 H8 V-18 L28 -3 L8 12 V2 H-22 Z" fill="#ffffff" :stroke="palette.stroke" stroke-width="2" stroke-linejoin="round" />
          <path d="M22 8 H-8 V18 L-28 3 L-8 -12 V-2 H22 Z" fill="#ffffff" :stroke="palette.stroke" stroke-width="2" stroke-linejoin="round" />
        </g>
        <g v-else-if="card.value === 'draw2'" transform="translate(60 88)">
          <rect x="-22" y="-14" width="28" height="40" rx="5" fill="#ffffff" :stroke="palette.stroke" stroke-width="2.2" transform="rotate(-10)" />
          <rect x="-4" y="-26" width="28" height="40" rx="5" fill="#ffffff" :stroke="palette.stroke" stroke-width="2.2" transform="rotate(8)" />
        </g>
        <g v-else-if="card.value === 'wild'" transform="translate(60 88) rotate(-22)">
          <path d="M0,0 L0,-34 A26,34 0 0,1 26,0 Z" fill="#ef4444" />
          <path d="M0,0 L26,0 A26,34 0 0,1 0,34 Z" fill="#3b82f6" />
          <path d="M0,0 L0,34 A26,34 0 0,1 -26,0 Z" fill="#facc15" />
          <path d="M0,0 L-26,0 A26,34 0 0,1 0,-34 Z" fill="#10b981" />
          <ellipse cx="0" cy="0" rx="26" ry="34" fill="none" stroke="#ffffff" stroke-width="2.8" />
        </g>
        <g v-else-if="card.value === 'wild4'" transform="translate(60 88)">
          <rect x="-28" y="-10" width="22" height="32" rx="4" fill="#ef4444" stroke="#ffffff" stroke-width="2" transform="rotate(-18)" />
          <rect x="-14" y="-22" width="22" height="32" rx="4" fill="#3b82f6" stroke="#ffffff" stroke-width="2" transform="rotate(-4)" />
          <rect x="0" y="-18" width="22" height="32" rx="4" fill="#facc15" stroke="#ffffff" stroke-width="2" transform="rotate(8)" />
          <rect x="10" y="-4" width="22" height="32" rx="4" fill="#10b981" stroke="#ffffff" stroke-width="2" transform="rotate(20)" />
        </g>
        <path d="M8 28 Q60 54 112 24 L112 8 L8 8 Z" :fill="`url(#gloss-${uid})`" />
      </template>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue';
import type { UnoCard, UnoCardColor } from '../types';

const props = withDefaults(
  defineProps<{
    card?: UnoCard | null;
    faceDown?: boolean;
    size?: 'xs' | 'sm' | 'md' | 'lg';
    playable?: boolean;
    dimmed?: boolean;
    highlighted?: boolean;
    interactive?: boolean;
    disabled?: boolean;
  }>(),
  {
    card: null,
    faceDown: false,
    size: 'md',
    playable: false,
    dimmed: false,
    highlighted: false,
    interactive: false,
    disabled: false
  }
);

defineEmits<{
  (e: 'click'): void;
}>();

const uid = useId();

const PALETTES: Record<UnoCardColor, { top: string; mid: string; bot: string; stroke: string }> = {
  red: { top: '#fb7185', mid: '#ef4444', bot: '#991b1b', stroke: '#7f1d1d' },
  yellow: { top: '#fde047', mid: '#f59e0b', bot: '#b45309', stroke: '#78350f' },
  green: { top: '#34d399', mid: '#10b981', bot: '#065f46', stroke: '#064e3b' },
  blue: { top: '#60a5fa', mid: '#2563eb', bot: '#1e3a8a', stroke: '#172554' },
  wild: { top: '#334155', mid: '#0f172a', bot: '#020617', stroke: '#020617' }
};

const palette = computed(() => PALETTES[props.card?.color ?? 'wild']);
const isNumber = computed(() => Boolean(props.card && props.card.value >= '0' && props.card.value <= '9'));

const cornerText = computed(() => {
  if (!props.card) return '';
  switch (props.card.value) {
    case 'skip':
      return '⊘';
    case 'reverse':
      return '⇄';
    case 'draw2':
      return '+2';
    case 'wild':
      return 'W';
    case 'wild4':
      return '+4';
    default:
      return props.card.value;
  }
});

const sizeClass = computed(() => {
  switch (props.size) {
    case 'xs':
      return 'w-6 h-9';
    case 'sm':
      return 'w-12 h-[70px] sm:w-14 sm:h-[82px]';
    case 'lg':
      return 'w-[74px] h-[108px] sm:w-[88px] sm:h-[128px]';
    default:
      return 'w-[58px] h-[86px] sm:w-[68px] sm:h-[100px]';
  }
});
</script>

<style scoped>
.uno-card-shell {
  display: inline-block;
  flex-shrink: 0;
}

.drop-shadow-card {
  filter: drop-shadow(0 6px 12px rgba(0, 0, 0, 0.36));
}

.uno-card-playable {
  transform: translateY(-7px);
  filter: drop-shadow(0 0 10px rgba(253, 224, 71, 0.45));
}

.uno-card-dimmed {
  opacity: 0.56;
  filter: saturate(0.76) brightness(0.9);
}

.uno-card-highlighted {
  animation: unoGlowPulse 1.4s ease-in-out infinite;
}

@keyframes unoGlowPulse {
  0%, 100% {
    filter: drop-shadow(0 0 8px rgba(250, 204, 21, 0.65));
  }
  50% {
    filter: drop-shadow(0 0 16px rgba(250, 204, 21, 0.95));
  }
}
</style>
