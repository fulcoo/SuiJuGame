<template>
  <component
    :is="clickable ? 'button' : 'div'"
    :type="clickable ? 'button' : undefined"
    class="mahjong-tile relative select-none transition-transform duration-150 focus:outline-none shrink-0"
    :class="[sizeClasses, stateClasses]"
    :aria-label="tileLabel"
    :aria-pressed="clickable ? selected : undefined"
    @click="clickable && $emit('click')"
  >
    <div
      class="tile-shell w-full h-full relative"
      :class="[
        faceDown ? 'is-back' : isHongzhong ? 'is-front is-wild' : 'is-front',
        `variant-${variant}`
      ]"
    >
      <div v-if="faceDown" class="tile-back-pattern w-full h-full">
        <div class="tile-back-inner" />
      </div>

      <template v-else>
        <!-- Soft top specular bevel -->
        <span class="tile-gloss" />
        <!-- Inner carved groove -->
        <span class="tile-groove" />

        <!-- Wild Hongzhong stamp -->
        <span v-if="isHongzhong && showWildBadge" class="wild-badge">赖</span>
        <!-- Win badge in settlement -->
        <span v-if="winBadge" class="win-badge">胡</span>
        <!-- Ting hint indicator -->
        <span v-if="tingHint" class="ting-dot" title="打出此牌后可听牌" />
        <!-- Same-tile highlight ring -->
        <span v-if="sameHighlight" class="same-ring" />
        <!-- Latest discard / target highlight -->
        <span v-else-if="highlighted" class="highlight-ring" />
        <!-- Newly drawn shimmer -->
        <span v-if="isNew" class="new-glow" />

        <svg viewBox="0 0 60 84" class="w-full h-full block relative z-[1]">
          <!-- WAN -->
          <g v-if="tileSuit === 'wan'">
            <text
              x="30"
              y="36.5"
              text-anchor="middle"
              font-size="26"
              font-weight="900"
              fill="#0f172a"
              stroke="#0f172a"
              stroke-width="0.4"
              font-family="'STKaiti', 'KaiTi', 'BiauKai', 'Noto Serif SC', serif"
            >
              {{ rankCn }}
            </text>
            <text
              x="30"
              y="69"
              text-anchor="middle"
              font-size="23.5"
              font-weight="900"
              fill="#b91c1c"
              stroke="#991b1b"
              stroke-width="0.35"
              font-family="'STKaiti', 'KaiTi', 'BiauKai', 'Noto Serif SC', serif"
            >
              萬
            </text>
          </g>

          <!-- HONGZHONG -->
          <g v-else-if="tileSuit === 'zhong'">
            <!-- Ornate corner fretwork -->
            <g stroke="#d97706" stroke-opacity="0.42" stroke-width="1.3" fill="none">
              <path d="M9 17 V10 H16" />
              <path d="M44 10 H51 V17" />
              <path d="M9 67 V74 H16" />
              <path d="M44 74 H51 V67" />
            </g>
            <rect
              x="12"
              y="13"
              width="36"
              height="58"
              rx="4"
              fill="none"
              stroke="#dc2626"
              stroke-opacity="0.16"
              stroke-width="1.1"
            />
            <text
              x="30"
              y="55.5"
              text-anchor="middle"
              font-size="38"
              font-weight="900"
              fill="#dc2626"
              stroke="#991b1b"
              stroke-width="0.55"
              font-family="'STKaiti', 'KaiTi', 'BiauKai', 'Noto Serif SC', serif"
            >
              中
            </text>
          </g>

          <!-- TONG -->
          <g v-else-if="tileSuit === 'tong'">
            <!-- 1 Tong ornate 8-petal wheel -->
            <g v-if="tileRank === 1" transform="translate(30 42)">
              <circle r="21" fill="#047857" fill-opacity="0.09" stroke="#047857" stroke-width="2.2" />
              <circle r="17.5" fill="none" stroke="#047857" stroke-width="1.4" stroke-dasharray="2.2 2.4" />
              <g v-for="ang in [0, 45, 90, 135, 180, 225, 270, 315]" :key="ang" :transform="`rotate(${ang})`">
                <path d="M0 -7 Q3 -12 0 -15.5 Q-3 -12 0 -7 Z" fill="#b91c1c" fill-opacity="0.85" />
              </g>
              <circle r="8.2" fill="#fffdf7" stroke="#1d4ed8" stroke-width="2" />
              <circle r="4.5" fill="#d97706" />
              <circle r="2" fill="#b91c1c" />
            </g>

            <!-- 2..9 Tong carved concentric discs -->
            <g v-else>
              <g v-for="(dot, i) in tongDots" :key="i" :transform="`translate(${dot.x} ${dot.y})`">
                <circle :r="dot.r" :fill="dot.color" />
                <circle :r="dot.r * 0.72" fill="#fffef8" />
                <circle :r="dot.r * 0.56" :fill="dot.color" />
                <path
                  :d="`M0 ${-dot.r * 0.42} L${dot.r * 0.14} ${-dot.r * 0.14} L${dot.r * 0.42} 0 L${dot.r * 0.14} ${dot.r * 0.14} L0 ${dot.r * 0.42} L${-dot.r * 0.14} ${dot.r * 0.14} L${-dot.r * 0.42} 0 L${-dot.r * 0.14} ${-dot.r * 0.14} Z`"
                  fill="#fffef8"
                />
                <circle :r="dot.r * 0.16" :fill="dot.color" />
              </g>
            </g>
          </g>

          <!-- TIAO -->
          <g v-else-if="tileSuit === 'tiao'">
            <!-- 1 Tiao Ornate Sparrow -->
            <g v-if="tileRank === 1" transform="translate(30 43)">
              <!-- Branch -->
              <path d="M-18 22 Q-2 15 17 21" stroke="#065f46" stroke-width="2.6" stroke-linecap="round" fill="none" />
              <path d="M7 18 L13 12" stroke="#047857" stroke-width="1.8" stroke-linecap="round" />
              <!-- Tail feathers -->
              <path d="M-9 8 L-20 19 L-12 18 L-5 11 Z" fill="#b91c1c" />
              <path d="M-7 10 L-16 22 L-9 19 L-3 12 Z" fill="#d97706" />
              <!-- Body -->
              <path d="M-10 9 Q-8 -10 8 -13 Q15 -13 14 -5 Q11 4 -1 10 Z" fill="#047857" />
              <!-- Golden breast -->
              <path d="M3 -5 Q12 -6 11 2 Q5 8 -2 8 Z" fill="#f59e0b" fill-opacity="0.9" />
              <!-- Wing -->
              <path d="M-6 2 Q2 -9 9 -6 Q5 2 -3 5 Z" fill="#10b981" />
              <path d="M-4 1 L4 -4" stroke="#ecfdf5" stroke-width="1.1" stroke-linecap="round" />
              <!-- Crest & beak & eye -->
              <path d="M4 -13 Q7 -20 12 -18 Q10 -14 8 -12 Z" fill="#b91c1c" />
              <path d="M13 -10 L20 -8 L13.5 -6 Z" fill="#d97706" />
              <circle cx="10" cy="-9.5" r="1.7" fill="#fffef8" />
              <circle cx="10.3" cy="-9.5" r="0.85" fill="#0f172a" />
            </g>

            <!-- 2..9 Tiao bamboo joints (including classic 8-tiao M/W slanted bamboo) -->
            <g v-else>
              <g
                v-for="(stick, i) in tiaoSticks"
                :key="i"
                :transform="`translate(${stick.x} ${stick.y}) rotate(${stick.rot ?? 0})`"
              >
                <!-- Bamboo body with flared ends -->
                <path
                  :d="`M ${-stick.w * 0.62} ${-stick.h / 2}
                      L ${stick.w * 0.62} ${-stick.h / 2}
                      Q ${stick.w * 0.42} 0 ${stick.w * 0.62} ${stick.h / 2}
                      L ${-stick.w * 0.62} ${stick.h / 2}
                      Q ${-stick.w * 0.42} 0 ${-stick.w * 0.62} ${-stick.h / 2} Z`"
                  :fill="stick.color"
                />
                <!-- Vertical sheen -->
                <line
                  x1="-0.8"
                  :y1="-stick.h / 2 + 2.5"
                  x2="-0.8"
                  :y2="stick.h / 2 - 2.5"
                  stroke="#fffef8"
                  stroke-width="1.1"
                  stroke-opacity="0.65"
                />
                <!-- Center & end joint rings -->
                <rect
                  :x="-stick.w * 0.66"
                  y="-1.3"
                  :width="stick.w * 1.32"
                  height="2.6"
                  rx="1"
                  fill="#fffef8"
                />
                <rect
                  :x="-stick.w * 0.56"
                  y="-0.65"
                  :width="stick.w * 1.12"
                  height="1.3"
                  rx="0.6"
                  :fill="stick.color"
                />
              </g>
            </g>
          </g>
        </svg>
      </template>
    </div>
  </component>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { getRankFromCode, getSuitFromCode, getTileName, HONGZHONG_CODE } from '../engine/deck';
import type { Tile, TileCode } from '../types';

const props = withDefaults(
  defineProps<{
    tile?: Tile;
    code?: TileCode;
    size?: 'xxs' | 'xs' | 'sm' | 'md' | 'lg';
    variant?: 'hand' | 'river' | 'meld';
    faceDown?: boolean;
    selected?: boolean;
    highlighted?: boolean;
    sameHighlight?: boolean;
    winBadge?: boolean;
    isNew?: boolean;
    clickable?: boolean;
    showWildBadge?: boolean;
    tingHint?: boolean;
  }>(),
  {
    tile: undefined,
    code: undefined,
    size: 'md',
    variant: 'hand',
    faceDown: false,
    selected: false,
    highlighted: false,
    sameHighlight: false,
    winBadge: false,
    isNew: false,
    clickable: false,
    showWildBadge: true,
    tingHint: false
  }
);

defineEmits<{
  (e: 'click'): void;
}>();

const resolvedCode = computed(() => props.tile?.code ?? props.code ?? 0);
const tileSuit = computed(() => getSuitFromCode(resolvedCode.value));
const tileRank = computed(() => getRankFromCode(resolvedCode.value));
const isHongzhong = computed(() => resolvedCode.value === HONGZHONG_CODE);

const RANK_CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const rankCn = computed(() => RANK_CN[tileRank.value] ?? '');
const tileLabel = computed(() =>
  props.faceDown ? '牌背' : getTileName(resolvedCode.value)
);

const sizeClasses = computed(() => {
  switch (props.size) {
    case 'xxs':
      return 'w-[18px] h-[25px] rounded-[3px]';
    case 'xs':
      return 'w-[22px] h-[31px] sm:w-[25px] sm:h-[35px] rounded-[4px]';
    case 'sm':
      return 'w-[27px] h-[38px] sm:w-[33px] sm:h-[46px] rounded-[5px]';
    case 'lg':
      return 'w-[40px] h-[56px] sm:w-[48px] sm:h-[68px] rounded-[7px]';
    case 'md':
    default:
      return 'w-[32px] h-[45px] sm:w-[38px] sm:h-[54px] lg:w-[44px] lg:h-[62px] rounded-[6px]';
  }
});

const stateClasses = computed(() => {
  const arr: string[] = [];
  if (props.selected) {
    arr.push('-translate-y-2.5 sm:-translate-y-3 ring-2 ring-amber-400 shadow-[0_10px_18px_rgba(251,191,36,0.4)] z-10');
  } else if (props.clickable) {
    arr.push('hover:-translate-y-1 active:scale-95 cursor-pointer');
  }
  return arr.join(' ');
});

const GREEN = '#047857';
const RED = '#b91c1c';
const BLUE = '#1d4ed8';

const tongDots = computed(() => {
  const r = tileRank.value;
  switch (r) {
    case 2:
      return [
        { x: 30, y: 24, r: 10.5, color: GREEN },
        { x: 30, y: 60, r: 10.5, color: BLUE }
      ];
    case 3:
      return [
        { x: 18, y: 20, r: 8.5, color: BLUE },
        { x: 30, y: 42, r: 8.5, color: RED },
        { x: 42, y: 64, r: 8.5, color: GREEN }
      ];
    case 4:
      return [
        { x: 19, y: 24, r: 9, color: BLUE },
        { x: 41, y: 24, r: 9, color: GREEN },
        { x: 19, y: 60, r: 9, color: GREEN },
        { x: 41, y: 60, r: 9, color: BLUE }
      ];
    case 5:
      return [
        { x: 18, y: 22, r: 8, color: BLUE },
        { x: 42, y: 22, r: 8, color: GREEN },
        { x: 30, y: 42, r: 8.5, color: RED },
        { x: 18, y: 62, r: 8, color: GREEN },
        { x: 42, y: 62, r: 8, color: BLUE }
      ];
    case 6:
      return [
        { x: 19, y: 20, r: 7.5, color: GREEN },
        { x: 41, y: 20, r: 7.5, color: GREEN },
        { x: 19, y: 42, r: 7.5, color: RED },
        { x: 41, y: 42, r: 7.5, color: RED },
        { x: 19, y: 64, r: 7.5, color: RED },
        { x: 41, y: 64, r: 7.5, color: RED }
      ];
    case 7:
      return [
        { x: 17, y: 17, r: 6.5, color: GREEN },
        { x: 30, y: 22, r: 6.5, color: GREEN },
        { x: 43, y: 27, r: 6.5, color: GREEN },
        { x: 19, y: 46, r: 7, color: RED },
        { x: 41, y: 46, r: 7, color: RED },
        { x: 19, y: 65, r: 7, color: RED },
        { x: 41, y: 65, r: 7, color: RED }
      ];
    case 8:
      return [
        { x: 19, y: 16, r: 6.5, color: BLUE },
        { x: 41, y: 16, r: 6.5, color: BLUE },
        { x: 19, y: 33, r: 6.5, color: BLUE },
        { x: 41, y: 33, r: 6.5, color: BLUE },
        { x: 19, y: 50, r: 6.5, color: BLUE },
        { x: 41, y: 50, r: 6.5, color: BLUE },
        { x: 19, y: 67, r: 6.5, color: BLUE },
        { x: 41, y: 67, r: 6.5, color: BLUE }
      ];
    case 9:
    default:
      return [
        { x: 15, y: 18, r: 6.3, color: GREEN },
        { x: 30, y: 18, r: 6.3, color: GREEN },
        { x: 45, y: 18, r: 6.3, color: GREEN },
        { x: 15, y: 42, r: 6.3, color: RED },
        { x: 30, y: 42, r: 6.3, color: RED },
        { x: 45, y: 42, r: 6.3, color: RED },
        { x: 15, y: 66, r: 6.3, color: BLUE },
        { x: 30, y: 66, r: 6.3, color: BLUE },
        { x: 45, y: 66, r: 6.3, color: BLUE }
      ];
  }
});

interface BambooStick {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  rot?: number;
}

const tiaoSticks = computed<BambooStick[]>(() => {
  const r = tileRank.value;
  switch (r) {
    case 2:
      return [
        { x: 30, y: 24, w: 6.5, h: 24, color: GREEN },
        { x: 30, y: 60, w: 6.5, h: 24, color: GREEN }
      ];
    case 3:
      return [
        { x: 30, y: 23, w: 6, h: 22, color: GREEN },
        { x: 19, y: 60, w: 6, h: 22, color: GREEN },
        { x: 41, y: 60, w: 6, h: 22, color: GREEN }
      ];
    case 4:
      return [
        { x: 20, y: 24, w: 6, h: 24, color: GREEN },
        { x: 40, y: 24, w: 6, h: 24, color: GREEN },
        { x: 20, y: 60, w: 6, h: 24, color: GREEN },
        { x: 40, y: 60, w: 6, h: 24, color: GREEN }
      ];
    case 5:
      return [
        { x: 17, y: 24, w: 5.5, h: 23, color: GREEN },
        { x: 43, y: 24, w: 5.5, h: 23, color: BLUE },
        { x: 30, y: 42, w: 5.5, h: 22, color: RED },
        { x: 17, y: 60, w: 5.5, h: 23, color: BLUE },
        { x: 43, y: 60, w: 5.5, h: 23, color: GREEN }
      ];
    case 6:
      return [
        { x: 17, y: 24, w: 5.5, h: 23, color: GREEN },
        { x: 30, y: 24, w: 5.5, h: 23, color: GREEN },
        { x: 43, y: 24, w: 5.5, h: 23, color: GREEN },
        { x: 17, y: 60, w: 5.5, h: 23, color: GREEN },
        { x: 30, y: 60, w: 5.5, h: 23, color: GREEN },
        { x: 43, y: 60, w: 5.5, h: 23, color: GREEN }
      ];
    case 7:
      return [
        { x: 30, y: 18, w: 5.2, h: 17, color: RED },
        { x: 17, y: 41, w: 5.2, h: 18, color: GREEN },
        { x: 30, y: 41, w: 5.2, h: 18, color: BLUE },
        { x: 43, y: 41, w: 5.2, h: 18, color: GREEN },
        { x: 17, y: 65, w: 5.2, h: 18, color: GREEN },
        { x: 30, y: 65, w: 5.2, h: 18, color: BLUE },
        { x: 43, y: 65, w: 5.2, h: 18, color: GREEN }
      ];
    case 8:
      // Classic M / W slanted bamboo formation
      return [
        { x: 15, y: 24, w: 4.8, h: 21, color: GREEN },
        { x: 24, y: 22, w: 4.8, h: 20, color: GREEN, rot: -26 },
        { x: 36, y: 22, w: 4.8, h: 20, color: GREEN, rot: 26 },
        { x: 45, y: 24, w: 4.8, h: 21, color: GREEN },
        { x: 15, y: 60, w: 4.8, h: 21, color: BLUE },
        { x: 24, y: 62, w: 4.8, h: 20, color: GREEN, rot: 26 },
        { x: 36, y: 62, w: 4.8, h: 20, color: GREEN, rot: -26 },
        { x: 45, y: 60, w: 4.8, h: 21, color: BLUE }
      ];
    case 9:
    default:
      return [
        { x: 17, y: 18, w: 5, h: 17, color: GREEN },
        { x: 30, y: 18, w: 5, h: 17, color: RED },
        { x: 43, y: 18, w: 5, h: 17, color: BLUE },
        { x: 17, y: 42, w: 5, h: 17, color: GREEN },
        { x: 30, y: 42, w: 5, h: 17, color: RED },
        { x: 43, y: 42, w: 5, h: 17, color: BLUE },
        { x: 17, y: 66, w: 5, h: 17, color: GREEN },
        { x: 30, y: 66, w: 5, h: 17, color: RED },
        { x: 43, y: 66, w: 5, h: 17, color: BLUE }
      ];
  }
});
</script>

<style scoped>
.tile-shell {
  border-radius: inherit;
  overflow: hidden;
  transition: box-shadow 0.15s ease;
}

.tile-shell.is-front {
  background: linear-gradient(172deg, #fffef9 0%, #f7f0df 78%, #eadec2 100%);
  border: 1px solid rgba(182, 152, 98, 0.7);
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.9),
    0 3px 6px rgba(0, 0, 0, 0.36);
}

.tile-shell.is-front.is-wild {
  background: linear-gradient(172deg, #fffdf4 0%, #fef3d6 80%, #f7dfad 100%);
  border-color: rgba(217, 119, 6, 0.55);
}

.tile-shell.is-front.variant-hand {
  border-bottom: 4px solid #047857;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.92),
    0 2px 0 #dfd2b5,
    0 5px 8px rgba(0, 0, 0, 0.42);
}

.tile-shell.is-front.variant-river,
.tile-shell.is-front.variant-meld {
  border-bottom: 2.5px solid #047857;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.85),
    0 2px 4px rgba(0, 0, 0, 0.32);
}

.tile-shell.is-back {
  background: linear-gradient(160deg, #10b981 0%, #059669 32%, #047857 78%, #065f46 100%);
  border: 1px solid rgba(167, 243, 208, 0.42);
  border-bottom: 3.5px solid #022c22;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.35),
    0 2px 5px rgba(0, 0, 0, 0.38);
}

.tile-back-pattern {
  padding: 2px;
  background-image:
    radial-gradient(circle at 50% 50%, rgba(253, 230, 138, 0.28) 1.1px, transparent 1.1px),
    linear-gradient(135deg, rgba(255, 255, 255, 0.1) 25%, transparent 25%);
  background-size: 7px 7px;
}

.tile-back-inner {
  width: 100%;
  height: 100%;
  border-radius: 2px;
  border: 1px solid rgba(253, 230, 138, 0.24);
}

.tile-gloss {
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.45) 0%, transparent 45%);
  pointer-events: none;
}

.tile-groove {
  position: absolute;
  inset: 2px;
  border-radius: 3px;
  border: 1px solid rgba(180, 150, 95, 0.16);
  pointer-events: none;
}

.wild-badge {
  position: absolute;
  top: 1px;
  right: 1px;
  z-index: 3;
  padding: 0 3px;
  border-radius: 4px;
  background: linear-gradient(135deg, #f59e0b, #dc2626);
  color: #fff;
  font-size: 8px;
  line-height: 12px;
  font-weight: 800;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
  pointer-events: none;
}

.win-badge {
  position: absolute;
  top: 1px;
  left: 1px;
  z-index: 3;
  padding: 0 3px;
  border-radius: 4px;
  background: linear-gradient(135deg, #e11d48, #9f1239);
  color: #fff;
  font-size: 8px;
  line-height: 12px;
  font-weight: 900;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.35);
  pointer-events: none;
}

.ting-dot {
  position: absolute;
  top: 1px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3;
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background: #fbbf24;
  border: 1px solid #78350f;
  box-shadow: 0 0 6px #fbbf24;
  pointer-events: none;
}

.highlight-ring {
  position: absolute;
  inset: 0;
  z-index: 2;
  border-radius: inherit;
  box-shadow: inset 0 0 0 2px #f59e0b, 0 0 8px rgba(245, 158, 11, 0.55);
  pointer-events: none;
}

.same-ring {
  position: absolute;
  inset: 0;
  z-index: 2;
  border-radius: inherit;
  background: rgba(56, 189, 248, 0.14);
  box-shadow: inset 0 0 0 2px #38bdf8, 0 0 8px rgba(56, 189, 248, 0.45);
  pointer-events: none;
}

.new-glow {
  position: absolute;
  inset: 0;
  z-index: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 8px rgba(251, 191, 36, 0.35);
  pointer-events: none;
}
</style>
