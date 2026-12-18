<template>
  <div class="board-frame" :data-theme="theme">
    <svg
      viewBox="0 0 640 640"
      class="board-svg"
      role="img"
      :aria-label="`${state.boardSize} 路五子棋棋盘`"
    >
      <defs>
        <!-- Wood / Ceramic Surface Gradients -->
        <linearGradient id="gomoku-bg-kaya" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#efd093" />
          <stop offset="52%" stop-color="#e3bc73" />
          <stop offset="100%" stop-color="#d4a455" />
        </linearGradient>
        <linearGradient id="gomoku-bg-walnut" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#7c573a" />
          <stop offset="55%" stop-color="#65432a" />
          <stop offset="100%" stop-color="#4e321e" />
        </linearGradient>
        <linearGradient id="gomoku-bg-celadon" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#dbe9e1" />
          <stop offset="55%" stop-color="#c3d8cc" />
          <stop offset="100%" stop-color="#abc4b7" />
        </linearGradient>

        <!-- Procedural Grain Overlay -->
        <pattern id="gomoku-wood-grain" width="160" height="160" patternUnits="userSpaceOnUse">
          <path
            d="M0 16 Q 42 12 80 18 T 160 15 M0 42 Q 36 48 78 40 T 160 44 M0 74 Q 46 68 88 76 T 160 72 M0 108 Q 38 114 84 106 T 160 110 M0 138 Q 48 132 92 140 T 160 136"
            fill="none"
            :stroke="palette.grain"
            stroke-width="1.15"
            stroke-opacity="0.16"
          />
          <path
            d="M0 28 Q 52 24 96 30 T 160 27 M0 90 Q 44 95 92 88 T 160 92 M0 152 Q 50 148 96 154 T 160 150"
            fill="none"
            :stroke="palette.grain"
            stroke-width="0.7"
            stroke-opacity="0.11"
          />
        </pattern>

        <!-- Ambient Satin Sheen -->
        <linearGradient id="gomoku-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22" />
          <stop offset="45%" stop-color="#ffffff" stop-opacity="0.03" />
          <stop offset="100%" stop-color="#000000" stop-opacity="0.08" />
        </linearGradient>

        <!-- Black Stone (Nachi Obsidian) -->
        <radialGradient id="gomoku-black-stone" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#4e5563" />
          <stop offset="28%" stop-color="#262a33" />
          <stop offset="72%" stop-color="#111318" />
          <stop offset="100%" stop-color="#050608" />
        </radialGradient>

        <!-- White Stone (Clamshell Ivory) -->
        <radialGradient id="gomoku-white-stone" cx="36%" cy="30%" r="72%">
          <stop offset="0%" stop-color="#ffffff" />
          <stop offset="52%" stop-color="#f6f2e8" />
          <stop offset="85%" stop-color="#e3dccb" />
          <stop offset="100%" stop-color="#c9bfa9" />
        </radialGradient>

        <!-- Stone Soft Cast Shadow -->
        <radialGradient id="gomoku-stone-shadow" cx="50%" cy="50%" r="50%">
          <stop offset="55%" stop-color="#000000" stop-opacity="0.34" />
          <stop offset="85%" stop-color="#000000" stop-opacity="0.12" />
          <stop offset="100%" stop-color="#000000" stop-opacity="0" />
        </radialGradient>

        <!-- Winning Line Glow -->
        <linearGradient id="gomoku-win-glow" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#f59e0b" />
          <stop offset="50%" stop-color="#fef08a" />
          <stop offset="100%" stop-color="#f59e0b" />
        </linearGradient>
      </defs>

      <!-- Outer Board Bevel & Surface -->
      <rect
        x="2"
        y="2"
        width="636"
        height="636"
        rx="22"
        :fill="palette.frame"
        :stroke="palette.frameBorder"
        stroke-width="2"
      />
      <rect
        x="8"
        y="8"
        width="624"
        height="624"
        rx="18"
        :fill="`url(#gomoku-bg-${theme})`"
      />
      <rect x="8" y="8" width="624" height="624" rx="18" fill="url(#gomoku-wood-grain)" />
      <rect
        x="8"
        y="8"
        width="624"
        height="624"
        rx="18"
        fill="url(#gomoku-sheen)"
        stroke="rgba(255,255,255,0.22)"
        stroke-width="1.2"
      />

      <!-- Coordinate Labels -->
      <g :fill="palette.coord" font-size="9.5" font-weight="700" text-anchor="middle" opacity="0.72">
        <text v-for="c in size" :key="'ct-' + c" :x="coord(c - 1)" y="20">{{ colLabels[c - 1] }}</text>
        <text v-for="c in size" :key="'cb-' + c" :x="coord(c - 1)" y="627">{{ colLabels[c - 1] }}</text>
        <text
          v-for="r in size"
          :key="'cl-' + r"
          x="19"
          :y="coord(r - 1) + 3.5"
        >
          {{ size - (r - 1) }}
        </text>
        <text
          v-for="r in size"
          :key="'cr-' + r"
          x="621"
          :y="coord(r - 1) + 3.5"
        >
          {{ size - (r - 1) }}
        </text>
      </g>

      <!-- Grid Lines -->
      <g :stroke="palette.line" stroke-linecap="square">
        <line
          v-for="i in size"
          :key="'h-' + i"
          :x1="boardPad"
          :y1="coord(i - 1)"
          :x2="640 - boardPad"
          :y2="coord(i - 1)"
          :stroke-width="i === 1 || i === size ? 2 : 1.05"
          :stroke-opacity="i === 1 || i === size ? 0.85 : 0.65"
        />
        <line
          v-for="i in size"
          :key="'v-' + i"
          :x1="coord(i - 1)"
          :y1="boardPad"
          :x2="coord(i - 1)"
          :y2="640 - boardPad"
          :stroke-width="i === 1 || i === size ? 2 : 1.05"
          :stroke-opacity="i === 1 || i === size ? 0.85 : 0.65"
        />
      </g>

      <!-- Star Points (Hoshi) -->
      <g>
        <circle
          v-for="([sr, sc], idx) in starPoints"
          :key="'star-' + idx"
          :cx="coord(sc)"
          :cy="coord(sr)"
          :r="size === 19 ? 3.4 : 4.2"
          :fill="palette.line"
          opacity="0.82"
        />
      </g>

      <!-- Forbidden Move Markers (Black turn when forbiddenMoves is enabled) -->
      <g v-if="state.turn === 0 && !isGameOver && state.forbiddenPoints.length > 0" pointer-events="none">
        <g
          v-for="fp in state.forbiddenPoints"
          :key="`fb-${fp.row}-${fp.col}`"
          :transform="`translate(${coord(fp.col)} ${coord(fp.row)})`"
        >
          <circle r="9" fill="rgba(225, 29, 72, 0.14)" />
          <path
            d="M-4.5 -4.5 L4.5 4.5 M4.5 -4.5 L-4.5 4.5"
            stroke="#e11d48"
            stroke-width="2"
            stroke-linecap="round"
          />
        </g>
      </g>

      <!-- Hover / Pending Confirmation Preview -->
      <g v-if="previewPoint" :transform="`translate(${coord(previewPoint.col)} ${coord(previewPoint.row)})`" pointer-events="none">
        <circle
          :r="stoneR"
          :fill="state.turn === 0 ? 'url(#gomoku-black-stone)' : 'url(#gomoku-white-stone)'"
          :opacity="pendingPoint ? 0.82 : 0.45"
        />
        <!-- Precision Reticle Corners -->
        <path
          :d="reticlePath"
          fill="none"
          :stroke="pendingPoint ? '#e11d48' : palette.reticle"
          stroke-width="2.1"
          stroke-linecap="round"
          opacity="0.92"
        />
      </g>

      <!-- Placed Stones -->
      <g>
        <g
          v-for="item in placedStones"
          :key="`${item.row}-${item.col}-${item.moveNumber}`"
          :transform="`translate(${coord(item.col)} ${coord(item.row)})`"
          :data-stone="item.stone === 1 ? 'black' : 'white'"
        >
          <!-- Expanding Ripple on Latest Move -->
          <circle
            v-if="item.isLast"
            :r="stoneR * 1.1"
            fill="none"
            :stroke="item.stone === 1 ? '#f59e0b' : '#e11d48'"
            stroke-width="2.2"
            class="stone-ripple"
          />

          <g :class="{ 'stone-enter': item.isLast }">
            <!-- Cast Shadow -->
            <circle cx="1.6" cy="2.6" :r="stoneR * 1.09" fill="url(#gomoku-stone-shadow)" />

            <!-- Stone Body -->
            <circle
              :r="stoneR"
              :fill="item.stone === 1 ? 'url(#gomoku-black-stone)' : 'url(#gomoku-white-stone)'"
              :stroke="item.stone === 1 ? 'rgba(255,255,255,0.12)' : 'rgba(120,108,88,0.38)'"
              stroke-width="0.9"
            />

            <!-- Subtle Specular Glint on Black Stone -->
            <ellipse
              v-if="item.stone === 1"
              :cx="-stoneR * 0.28"
              :cy="-stoneR * 0.3"
              :rx="stoneR * 0.26"
              :ry="stoneR * 0.14"
              transform="rotate(-32)"
              fill="rgba(255,255,255,0.22)"
            />

            <!-- Winning Stone Pulse Ring -->
            <circle
              v-if="item.isWinning"
              :r="stoneR + 2.4"
              fill="none"
              stroke="#fbbf24"
              stroke-width="2.4"
              class="win-ring"
            />

            <!-- Move Number OR Last-Move Seal -->
            <text
              v-if="showNumbers"
              :y="numberFontSize * 0.36"
              :font-size="numberFontSize"
              font-weight="700"
              text-anchor="middle"
              :fill="
                item.isLast
                  ? item.stone === 1
                    ? '#fbbf24'
                    : '#e11d48'
                  : item.stone === 1
                    ? 'rgba(241,245,249,0.88)'
                    : 'rgba(30,41,59,0.84)'
              "
            >
              {{ item.moveNumber }}
            </text>
            <g v-else-if="item.isLast">
              <circle
                :r="stoneR * 0.28"
                :fill="item.stone === 1 ? '#f43f5e' : '#e11d48'"
                :stroke="item.stone === 1 ? '#fde68a' : '#ffffff'"
                stroke-width="1.3"
              />
            </g>
          </g>
        </g>
      </g>

      <!-- Winning Five-in-a-Row Golden Beam -->
      <g v-if="winEndpoints" pointer-events="none">
        <line
          :x1="winEndpoints.x1"
          :y1="winEndpoints.y1"
          :x2="winEndpoints.x2"
          :y2="winEndpoints.y2"
          stroke="rgba(245, 158, 11, 0.45)"
          stroke-width="9"
          stroke-linecap="round"
        />
        <line
          :x1="winEndpoints.x1"
          :y1="winEndpoints.y1"
          :x2="winEndpoints.x2"
          :y2="winEndpoints.y2"
          stroke="url(#gomoku-win-glow)"
          stroke-width="3.6"
          stroke-linecap="round"
          class="win-beam"
        />
      </g>

      <!-- Interactive Intersection Hotspots -->
      <g>
        <circle
          v-for="cell in emptyCells"
          :key="`hit-${cell.row}-${cell.col}`"
          :cx="coord(cell.col)"
          :cy="coord(cell.row)"
          :r="hitR"
          fill="transparent"
          :data-cell="`${cell.row}-${cell.col}`"
          :class="canClickCell(cell) ? 'cell-active' : 'cell-idle'"
          :role="canClickCell(cell) ? 'button' : undefined"
          :tabindex="canClickCell(cell) ? 0 : undefined"
          :aria-label="cell.forbidden ? `${cell.label}（禁手）` : `落子 ${cell.label}`"
          @mouseenter="onHover(cell)"
          @mouseleave="hoverPoint = null"
          @click="onCellClick(cell)"
          @keydown.enter.prevent="onCellClick(cell)"
          @keydown.space.prevent="onCellClick(cell)"
        />
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { COLUMN_LABELS, formatCoord, STAR_POINTS } from '../rules/config';
import type { BoardTheme, GomokuBoardSize, GomokuState, Point } from '../types';

const props = defineProps<{
  state: GomokuState;
  active: boolean;
  theme: BoardTheme;
  showNumbers: boolean;
  confirmMode: boolean;
  pendingPoint: Point | null;
}>();

const emit = defineEmits<{
  place: [point: Point];
  selectPending: [point: Point];
  forbiddenClick: [point: Point];
}>();

const hoverPoint = ref<Point | null>(null);

const THEME_PALETTES: Record<
  BoardTheme,
  {
    frame: string;
    frameBorder: string;
    line: string;
    coord: string;
    grain: string;
    reticle: string;
  }
> = {
  kaya: {
    frame: '#8f5d28',
    frameBorder: '#643d16',
    line: '#3a220c',
    coord: '#4a2e14',
    grain: '#784212',
    reticle: '#d97706'
  },
  walnut: {
    frame: '#362113',
    frameBorder: '#24140a',
    line: '#ebd6b0',
    coord: '#ead4af',
    grain: '#1e1008',
    reticle: '#fbbf24'
  },
  celadon: {
    frame: '#567268',
    frameBorder: '#3b524a',
    line: '#1d362f',
    coord: '#27443c',
    grain: '#3c5a50',
    reticle: '#0f766e'
  }
};

const size = computed(() => props.state.boardSize);
const colLabels = COLUMN_LABELS;
const boardPad = 46;
const gridSpan = 640 - boardPad * 2;
const cellStep = computed(() => gridSpan / (size.value - 1));
const stoneR = computed(() => Math.min(22, cellStep.value * 0.478));
const hitR = computed(() => cellStep.value * 0.5);
const numberFontSize = computed(() => (size.value === 19 ? 10.8 : size.value === 15 ? 13 : 14.5));
const reticlePath = computed(() => {
  const o = Number((stoneR.value + 2.5).toFixed(1));
  const l = Math.max(5, Math.round(stoneR.value * 0.36));
  const i = Number((o - l).toFixed(1));
  return `M-${o} -${i} V-${o} H-${i} M${i} -${o} H${o} V-${i} M-${o} ${i} V${o} H-${i} M${i} ${o} H${o} V${i}`;
});

const palette = computed(() => THEME_PALETTES[props.theme] ?? THEME_PALETTES.kaya);
const isGameOver = computed(() => props.state.winner !== null || props.state.isDraw);

const starPoints = computed(() => {
  const s = size.value as GomokuBoardSize;
  return STAR_POINTS[s] ?? STAR_POINTS[15];
});

function coord(index: number): number {
  return boardPad + index * cellStep.value;
}

const forbiddenSet = computed(() => {
  const set = new Set<number>();
  for (const fp of props.state.forbiddenPoints) {
    set.add(fp.row * size.value + fp.col);
  }
  return set;
});

const winningSet = computed(() => {
  const set = new Set<number>();
  for (const pt of props.state.winningLine) {
    set.add(pt.row * size.value + pt.col);
  }
  return set;
});

const moveByIndex = computed(() => {
  const map = new Map<number, number>();
  for (const m of props.state.moves) {
    map.set(m.row * size.value + m.col, m.moveNumber);
  }
  return map;
});

const placedStones = computed(() => {
  const s = size.value;
  const last = props.state.lastMove;
  const list: Array<{
    row: number;
    col: number;
    stone: 1 | 2;
    moveNumber: number;
    isLast: boolean;
    isWinning: boolean;
  }> = [];

  for (let r = 0; r < s; r++) {
    for (let c = 0; c < s; c++) {
      const idx = r * s + c;
      const stone = props.state.board[idx];
      if (stone === 0) continue;
      list.push({
        row: r,
        col: c,
        stone,
        moveNumber: moveByIndex.value.get(idx) ?? 0,
        isLast: last ? last.row === r && last.col === c : false,
        isWinning: winningSet.value.has(idx)
      });
    }
  }
  return list;
});

const emptyCells = computed(() => {
  const s = size.value;
  const list: Array<{ row: number; col: number; label: string; forbidden: boolean }> = [];
  for (let r = 0; r < s; r++) {
    for (let c = 0; c < s; c++) {
      const idx = r * s + c;
      if (props.state.board[idx] !== 0) continue;
      list.push({
        row: r,
        col: c,
        label: formatCoord(r, c, s),
        forbidden: props.state.turn === 0 && forbiddenSet.value.has(idx)
      });
    }
  }
  return list;
});

const winEndpoints = computed(() => {
  const line = props.state.winningLine;
  if (!line || line.length < 5) return null;
  const first = line[0];
  const last = line[line.length - 1];
  return {
    x1: coord(first.col),
    y1: coord(first.row),
    x2: coord(last.col),
    y2: coord(last.row)
  };
});

const previewPoint = computed(() => {
  if (!props.active || isGameOver.value) return null;
  if (props.pendingPoint) return props.pendingPoint;
  return hoverPoint.value;
});

watch(
  () => [props.active, props.state.serial],
  () => {
    hoverPoint.value = null;
  }
);

function canClickCell(cell: { row: number; col: number; forbidden: boolean }): boolean {
  return props.active && !isGameOver.value && !cell.forbidden;
}

function onHover(cell: { row: number; col: number; forbidden: boolean }) {
  if (!props.active || isGameOver.value || cell.forbidden) {
    hoverPoint.value = null;
    return;
  }
  hoverPoint.value = { row: cell.row, col: cell.col };
}

function onCellClick(cell: { row: number; col: number; forbidden: boolean }) {
  if (!props.active || isGameOver.value) return;
  if (cell.forbidden) {
    emit('forbiddenClick', { row: cell.row, col: cell.col });
    return;
  }
  const pt = { row: cell.row, col: cell.col };
  if (props.confirmMode) {
    if (props.pendingPoint && props.pendingPoint.row === pt.row && props.pendingPoint.col === pt.col) {
      emit('place', pt);
    } else {
      emit('selectPending', pt);
    }
  } else {
    emit('place', pt);
  }
}
</script>

<style scoped>
.board-frame {
  width: 100%;
  border-radius: 24px;
  padding: 2px;
  box-shadow:
    0 18px 42px -12px rgba(24, 16, 8, 0.42),
    0 4px 12px rgba(24, 16, 8, 0.22);
  user-select: none;
  touch-action: manipulation;
}

.board-svg {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 22px;
}

.cell-active {
  cursor: pointer;
}

.cell-active:focus-visible {
  outline: none;
}

.cell-idle {
  cursor: default;
}

.stone-enter {
  animation: stoneDrop 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
}

.stone-ripple {
  animation: stoneRipple 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.win-ring {
  animation: winPulse 1.2s ease-in-out infinite alternate;
}

.win-beam {
  animation: beamFade 0.4s ease-out both;
}

@keyframes stoneDrop {
  0% {
    transform: scale(1.22);
    opacity: 0.72;
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}

@keyframes stoneRipple {
  0% {
    transform: scale(0.75);
    opacity: 0.85;
  }
  100% {
    transform: scale(1.55);
    opacity: 0;
  }
}

@keyframes winPulse {
  from {
    stroke-opacity: 0.6;
    transform: scale(0.98);
  }
  to {
    stroke-opacity: 1;
    transform: scale(1.06);
  }
}

@keyframes beamFade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}
</style>
