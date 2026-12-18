<template>
  <div class="star-frame">
    <svg
      viewBox="0 0 640 640"
      class="star-svg"
      role="img"
      aria-label="六角星盘跳棋棋盘"
    >
      <defs>
        <!-- Board Outer Plate & Star Surface Themes -->
        <radialGradient id="checkers-plate-rosewood" cx="45%" cy="40%" r="70%">
          <stop offset="0%" stop-color="#8b5a3c" />
          <stop offset="65%" stop-color="#5d3822" />
          <stop offset="100%" stop-color="#3f2414" />
        </radialGradient>
        <radialGradient id="checkers-star-rosewood" cx="45%" cy="40%" r="68%">
          <stop offset="0%" stop-color="#f7e8cb" />
          <stop offset="70%" stop-color="#ead2a8" />
          <stop offset="100%" stop-color="#d8b982" />
        </radialGradient>

        <radialGradient id="checkers-plate-midnight" cx="45%" cy="40%" r="70%">
          <stop offset="0%" stop-color="#312e59" />
          <stop offset="65%" stop-color="#1c1c3b" />
          <stop offset="100%" stop-color="#0f1024" />
        </radialGradient>
        <radialGradient id="checkers-star-midnight" cx="45%" cy="40%" r="68%">
          <stop offset="0%" stop-color="#282b4d" />
          <stop offset="70%" stop-color="#1d203b" />
          <stop offset="100%" stop-color="#15172d" />
        </radialGradient>

        <radialGradient id="checkers-plate-jade" cx="45%" cy="40%" r="70%">
          <stop offset="0%" stop-color="#6b8f82" />
          <stop offset="65%" stop-color="#4d6f63" />
          <stop offset="100%" stop-color="#365047" />
        </radialGradient>
        <radialGradient id="checkers-star-jade" cx="45%" cy="40%" r="68%">
          <stop offset="0%" stop-color="#f1f7f4" />
          <stop offset="70%" stop-color="#ddebe4" />
          <stop offset="100%" stop-color="#c6dcd1" />
        </radialGradient>

        <!-- Glass Marble Gradients for 6 Corners -->
        <radialGradient
          v-for="(meta, cIdx) in CORNER_META"
          :id="`checkers-marble-${cIdx}`"
          :key="'mg-' + cIdx"
          cx="34%"
          cy="28%"
          r="70%"
        >
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.92" />
          <stop offset="22%" :stop-color="meta.light" />
          <stop offset="68%" :stop-color="meta.color" />
          <stop offset="100%" :stop-color="meta.dark" />
        </radialGradient>

        <radialGradient id="checkers-marble-shadow" cx="50%" cy="50%" r="50%">
          <stop offset="45%" stop-color="#000000" stop-opacity="0.38" />
          <stop offset="85%" stop-color="#000000" stop-opacity="0.12" />
          <stop offset="100%" stop-color="#000000" stop-opacity="0" />
        </radialGradient>
      </defs>

      <!-- Outer Circular Wooden/Jade Frame -->
      <circle
        cx="320"
        cy="320"
        r="316"
        :fill="`url(#checkers-plate-${theme})`"
        :stroke="palette.rimBorder"
        stroke-width="3"
      />
      <circle
        cx="320"
        cy="320"
        r="308"
        fill="none"
        :stroke="palette.rimHighlight"
        stroke-width="1.2"
        opacity="0.45"
      />

      <!-- Rotatable Star Group (keeps local player's home corner at bottom) -->
      <g :transform="`rotate(${rotationDeg} 320 320)`">
        <!-- Main Hexagram Star Board -->
        <polygon
          :points="starPolygonPoints"
          :fill="`url(#checkers-star-${theme})`"
          :stroke="palette.starStroke"
          stroke-width="2.5"
          stroke-linejoin="round"
        />

        <!-- 6 Corner Triangle Tints -->
        <polygon
          v-for="c in 6"
          :key="'zone-' + c"
          :points="cornerTriangles[c - 1]"
          :fill="CORNER_META[c - 1].color"
          :fill-opacity="activeCornerSet.has(c - 1) ? palette.activeZoneOpacity : palette.idleZoneOpacity"
        />

        <!-- Lattice Grid Lines -->
        <g :stroke="palette.gridLine" stroke-width="1.2" :stroke-opacity="palette.gridOpacity">
          <line
            v-for="(edge, idx) in latticeEdges"
            :key="'edge-' + idx"
            :x1="edge.x1"
            :y1="edge.y1"
            :x2="edge.x2"
            :y2="edge.y2"
          />
        </g>

        <!-- Last Move Path Trail -->
        <polyline
          v-if="lastMovePoints"
          :points="lastMovePoints"
          fill="none"
          :stroke="lastMoveColor"
          stroke-width="3"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-dasharray="5 6"
          opacity="0.55"
        />

        <!-- Preview Path on Hover -->
        <polyline
          v-if="previewPathPoints"
          :points="previewPathPoints"
          fill="none"
          stroke="#f59e0b"
          stroke-width="3.6"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-dasharray="6 5"
          opacity="0.92"
        />

        <!-- 121 Recessed Holes & Reachable Targets -->
        <g v-for="hole in HOLES" :key="'hole-' + hole.id">
          <circle
            :cx="hole.x"
            :cy="hole.y"
            r="13"
            :fill="palette.holeFill"
            :stroke="hole.corner !== null ? CORNER_META[hole.corner].color : palette.holeStroke"
            :stroke-opacity="hole.corner !== null ? 0.35 : 0.45"
            stroke-width="1.3"
          />
          <circle
            :cx="hole.x"
            :cy="hole.y + 0.9"
            r="10.8"
            fill="none"
            stroke="rgba(255,255,255,0.22)"
            stroke-width="0.9"
          />

          <!-- Reachable Target Indicator -->
          <g
            v-if="legalTargets.has(hole.id)"
            :data-hole="hole.id"
            data-reachable="true"
            role="button"
            tabindex="0"
            :aria-label="`移动到棋位 ${hole.id}`"
            class="target-hit"
            @mouseenter="hoverTarget = hole.id"
            @mouseleave="hoverTarget = null"
            @click="chooseTarget(hole.id)"
            @keydown.enter.prevent="chooseTarget(hole.id)"
            @keydown.space.prevent="chooseTarget(hole.id)"
          >
            <circle :cx="hole.x" :cy="hole.y" r="19.2" fill="transparent" />
            <circle
              :cx="hole.x"
              :cy="hole.y"
              r="14.2"
              :fill="isMultiHopTarget(hole.id) ? 'rgba(245,158,11,0.28)' : 'rgba(255,255,255,0.3)'"
              :stroke="isMultiHopTarget(hole.id) ? '#f59e0b' : '#ffffff'"
              stroke-width="2.6"
              class="target-pulse"
            />
            <circle
              :cx="hole.x"
              :cy="hole.y"
              r="4.8"
              :fill="isMultiHopTarget(hole.id) ? '#f59e0b' : '#ffffff'"
            />
          </g>
        </g>

        <!-- Placed Glass Marbles -->
        <g
          v-for="marble in marbles"
          :key="'m-' + marble.seat + '-' + marble.holeId"
          :transform="`translate(${marble.x} ${marble.y}) scale(${marble.scale})`"
          :data-marble-hole="marble.holeId"
          :data-seat="marble.seat"
          :role="marble.selectable ? 'button' : undefined"
          :tabindex="marble.selectable ? 0 : undefined"
          :aria-label="`${CORNER_META[marble.corner].name}棋子 ${marble.holeId}`"
          :class="{ 'marble-selectable': marble.selectable }"
          @click="onMarbleClick(marble)"
          @keydown.enter.prevent="onMarbleClick(marble)"
          @keydown.space.prevent="onMarbleClick(marble)"
        >
          <circle r="19.2" fill="transparent" />

          <!-- Selected Halo -->
          <circle
            v-if="marble.selected"
            r="18.8"
            fill="none"
            stroke="#fbbf24"
            stroke-width="3"
            class="selected-halo"
          />

          <!-- Last Moved Indicator -->
          <circle
            v-else-if="marble.isLast"
            r="17.8"
            fill="none"
            stroke="rgba(255,255,255,0.82)"
            stroke-width="1.8"
            stroke-dasharray="3.5 3.5"
          />

          <!-- Shadow -->
          <circle cx="1.8" cy="2.9" r="17" fill="url(#checkers-marble-shadow)" />

          <!-- Glass Marble Body -->
          <circle
            r="15.8"
            :fill="`url(#checkers-marble-${marble.corner})`"
            stroke="rgba(255,255,255,0.38)"
            stroke-width="1"
          />

          <!-- Specular Highlight -->
          <ellipse
            cx="-4.8"
            cy="-5.2"
            rx="5"
            ry="2.6"
            transform="rotate(-32)"
            fill="rgba(255,255,255,0.64)"
          />
        </g>
      </g>
    </svg>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { gsap } from 'gsap';
import { soundEngine } from '@/utils/sound';
import { HOLES, NEIGHBORS, cubeDistance, getLegalTargets } from '../engine/board';
import { CORNER_META } from '../rules/config';
import type { CheckersState, CheckersTheme } from '../types';

const props = defineProps<{
  state: CheckersState;
  mySeat: number | null;
  active: boolean;
  theme: CheckersTheme;
  superJump: boolean;
}>();

const emit = defineEmits<{
  move: [payload: { from: number; to: number }];
  busy: [value: boolean];
}>();

const selectedHole = ref<number | null>(null);
const hoverTarget = ref<number | null>(null);
const animMarble = ref<{ holeId: number; x: number; y: number; scale: number } | null>(null);

const THEME_PALETTES: Record<
  CheckersTheme,
  {
    rimBorder: string;
    rimHighlight: string;
    starStroke: string;
    gridLine: string;
    gridOpacity: number;
    holeFill: string;
    holeStroke: string;
    activeZoneOpacity: number;
    idleZoneOpacity: number;
  }
> = {
  rosewood: {
    rimBorder: '#3b2010',
    rimHighlight: '#f5d29d',
    starStroke: '#8f5d2e',
    gridLine: '#6e4924',
    gridOpacity: 0.34,
    holeFill: '#b89460',
    holeStroke: '#573618',
    activeZoneOpacity: 0.16,
    idleZoneOpacity: 0.05
  },
  midnight: {
    rimBorder: '#4338ca',
    rimHighlight: '#a5b4fc',
    starStroke: '#4f46e5',
    gridLine: '#94a3b8',
    gridOpacity: 0.25,
    holeFill: '#0e1021',
    holeStroke: '#475569',
    activeZoneOpacity: 0.22,
    idleZoneOpacity: 0.07
  },
  jade: {
    rimBorder: '#2f473e',
    rimHighlight: '#d1fae5',
    starStroke: '#52786a',
    gridLine: '#2c4c40',
    gridOpacity: 0.28,
    holeFill: '#9dbab0',
    holeStroke: '#38584d',
    activeZoneOpacity: 0.15,
    idleZoneOpacity: 0.05
  }
};

const palette = computed(() => THEME_PALETTES[props.theme] ?? THEME_PALETTES.rosewood);

// Rotate board so local player's home corner always sits at bottom (South)
const rotationDeg = computed(() => {
  if (props.mySeat === null || props.mySeat < 0 || props.mySeat >= props.state.seatCorners.length) {
    return 0;
  }
  const homeCorner = props.state.seatCorners[props.mySeat];
  return -homeCorner * 60;
});

function starVertex(angleDeg: number, radius: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Number((320 + Math.cos(rad) * radius).toFixed(2)),
    y: Number((320 + Math.sin(rad) * radius).toFixed(2))
  };
}

const R_OUTER = 310;
const R_INNER = 178.98;

const starPolygonPoints = computed(() => {
  const pts: string[] = [];
  for (let c = 0; c < 6; c++) {
    const outer = starVertex(90 + c * 60, R_OUTER);
    const valley = starVertex(120 + c * 60, R_INNER);
    pts.push(`${outer.x},${outer.y}`, `${valley.x},${valley.y}`);
  }
  return pts.join(' ');
});

const cornerTriangles = computed(() => {
  return Array.from({ length: 6 }, (_, c) => {
    const outer = starVertex(90 + c * 60, R_OUTER);
    const v1 = starVertex(60 + c * 60, R_INNER);
    const v2 = starVertex(120 + c * 60, R_INNER);
    return `${outer.x},${outer.y} ${v1.x},${v1.y} ${v2.x},${v2.y}`;
  });
});

const latticeEdges = (() => {
  const list: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  for (let a = 0; a < HOLES.length; a++) {
    for (const b of NEIGHBORS[a]) {
      if (a < b) {
        list.push({
          x1: HOLES[a].x,
          y1: HOLES[a].y,
          x2: HOLES[b].x,
          y2: HOLES[b].y
        });
      }
    }
  }
  return list;
})();

const activeCornerSet = computed(() => new Set(props.state.seatCorners));

const legalTargets = computed(() => {
  if (!props.active || selectedHole.value === null) return new Map<number, number[]>();
  if (props.state.board[selectedHole.value] !== props.mySeat) return new Map<number, number[]>();
  return getLegalTargets(props.state.board, selectedHole.value, props.superJump);
});

function isMultiHopTarget(holeId: number): boolean {
  const path = legalTargets.value.get(holeId);
  if (!path) return false;
  return path.length > 2 || (path.length === 2 && cubeDistance(path[0], path[1]) > 1);
}

const lastMovePoints = computed(() => {
  const last = props.state.lastMove;
  if (!last || last.path.length < 2) return '';
  return last.path.map((hid) => `${HOLES[hid].x},${HOLES[hid].y}`).join(' ');
});

const lastMoveColor = computed(() => {
  const last = props.state.lastMove;
  return last ? CORNER_META[last.corner].color : '#f59e0b';
});

const previewPathPoints = computed(() => {
  if (hoverTarget.value === null) return '';
  const path = legalTargets.value.get(hoverTarget.value);
  if (!path || path.length < 2) return '';
  return path.map((hid) => `${HOLES[hid].x},${HOLES[hid].y}`).join(' ');
});

const marbles = computed(() => {
  const list: Array<{
    holeId: number;
    seat: number;
    corner: number;
    x: number;
    y: number;
    scale: number;
    selectable: boolean;
    selected: boolean;
    isLast: boolean;
  }> = [];

  for (let hid = 0; hid < props.state.board.length; hid++) {
    const seat = props.state.board[hid];
    if (seat < 0) continue;
    const corner = props.state.seatCorners[seat];
    const animating = animMarble.value && animMarble.value.holeId === hid;
    const hole = HOLES[hid];
    const isMine = props.active && seat === props.mySeat;
    const isSelected = selectedHole.value === hid;
    const isLast = props.state.lastMove?.to === hid;

    list.push({
      holeId: hid,
      seat,
      corner,
      x: animating ? animMarble.value!.x : hole.x,
      y: animating ? animMarble.value!.y : hole.y,
      scale: animating ? animMarble.value!.scale : isSelected ? 1.14 : 1,
      selectable: isMine,
      selected: isSelected,
      isLast
    });
  }

  // Keep selected or animating marble drawn last (on top)
  list.sort((a, b) => {
    const ap = (animMarble.value?.holeId === a.holeId ? 2 : 0) + (a.selected ? 1 : 0);
    const bp = (animMarble.value?.holeId === b.holeId ? 2 : 0) + (b.selected ? 1 : 0);
    return ap - bp;
  });

  return list;
});

function onMarbleClick(marble: { holeId: number; selectable: boolean }) {
  if (!marble.selectable) return;
  hoverTarget.value = null;
  if (selectedHole.value === marble.holeId) {
    selectedHole.value = null;
  } else {
    selectedHole.value = marble.holeId;
    soundEngine.playSelect();
  }
}

function chooseTarget(targetId: number) {
  if (!props.active || selectedHole.value === null) return;
  if (!legalTargets.value.has(targetId)) return;
  const from = selectedHole.value;
  selectedHole.value = null;
  hoverTarget.value = null;
  emit('move', { from, to: targetId });
}

let timeline: gsap.core.Timeline | undefined;

function clearAnimation() {
  timeline?.kill();
  timeline = undefined;
  animMarble.value = null;
  emit('busy', false);
}

onUnmounted(clearAnimation);

watch(
  () => props.state,
  (next, prev) => {
    selectedHole.value = null;
    hoverTarget.value = null;
    clearAnimation();

    if (!prev || next.serial !== prev.serial + 1) return;
    const last = next.lastMove;
    if (!last || next.moves.length <= prev.moves.length || last.path.length < 2) return;

    const reducedMotion =
      document.querySelector('.reduced-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      soundEngine.playMarbleHop(0);
      return;
    }

    const startHole = HOLES[last.from];
    animMarble.value = { holeId: last.to, x: startHole.x, y: startHole.y, scale: 1 };
    emit('busy', true);

    timeline = gsap.timeline({ onComplete: clearAnimation });
    for (let i = 1; i < last.path.length; i++) {
      const a = HOLES[last.path[i - 1]];
      const b = HOLES[last.path[i]];
      const isHop = last.path.length > 2 || cubeDistance(last.path[i - 1], last.path[i]) > 1;
      const hopIdx = i - 1;

      timeline.call(() => soundEngine.playMarbleHop(hopIdx));
      if (isHop) {
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2 - 14;
        timeline
          .to(animMarble.value, { x: midX, y: midY, scale: 1.28, duration: 0.09, ease: 'power1.out' })
          .to(animMarble.value, { x: b.x, y: b.y, scale: 1, duration: 0.09, ease: 'power1.in' });
      } else {
        timeline.to(animMarble.value, { x: b.x, y: b.y, scale: 1.06, duration: 0.14, ease: 'power2.out' });
      }
    }
  }
);
</script>

<style scoped>
.star-frame {
  width: 100%;
  border-radius: 50%;
  box-shadow:
    0 20px 44px -12px rgba(15, 10, 6, 0.45),
    0 6px 14px rgba(15, 10, 6, 0.25);
  user-select: none;
  touch-action: manipulation;
}

.star-svg {
  display: block;
  width: 100%;
  height: auto;
}

.marble-selectable {
  cursor: pointer;
}

.target-hit {
  cursor: pointer;
}

.selected-halo {
  animation: haloPulse 0.8s ease-in-out infinite alternate;
}

.target-pulse {
  animation: targetBeat 0.85s ease-in-out infinite alternate;
}

@keyframes haloPulse {
  from {
    stroke-opacity: 0.65;
    transform: scale(0.96);
  }
  to {
    stroke-opacity: 1;
    transform: scale(1.06);
  }
}

@keyframes targetBeat {
  from {
    opacity: 0.72;
  }
  to {
    opacity: 1;
  }
}
</style>
