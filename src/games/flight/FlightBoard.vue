<template>
  <svg viewBox="0 0 600 600" class="board" aria-label="飞行棋棋盘">
    <defs>
      <linearGradient id="surface" x2="0" y2="1">
        <stop stop-color="#fff"/><stop offset="1" stop-color="#f3f8fd"/>
      </linearGradient>
      <g id="jet">
        <path d="M0 -24 Q5 -22 5 -10 L21 2 Q23 4 21 9 L5 4 L4 13 L11 19 V22 L0 20 L-11 22 V19 L-4 13 L-5 4 L-21 9 Q-23 4 -21 2 L-5 -10 Q-5 -22 0 -24Z"
          fill="currentColor" stroke="white" stroke-width="3" stroke-linejoin="round"/>
        <path d="M-3 -12 Q0 -17 3 -12 L3 -8 Q0 -10 -3 -8Z" fill="#19395c"/>
        <path d="M-2 -5 V12 M-17 4 L-8 0 M17 4 L8 0" stroke="white" opacity=".6" stroke-width="2"/>
      </g>
    </defs>
    <rect width="600" height="600" rx="40" fill="url(#surface)"/>
    <g v-for="(color, seat) in palette" :key="seat" :transform="'rotate('+seat*90+' 300 300)'">
      <rect x="42" y="42" width="166" height="166" rx="36" :fill="color" fill-opacity=".09" :stroke="color" stroke-opacity=".25" stroke-width="2"/>
      <rect x="50" y="50" width="150" height="150" rx="29" fill="none" :stroke="color" stroke-width="2" stroke-dasharray="6 6" opacity=".33"/>
      <circle v-for="(p,i) in pads" :key="i" :cx="p.x" :cy="p.y" r="29" fill="white" :stroke="color" stroke-opacity=".18" stroke-width="2"/>
      <g v-for="([x,y],i) in quarter" :key="'tile'+i" :transform="translate(grid(x,y))" :color="palette[(seat+i)%4]">
        <rect x="-17" y="-17" width="34" height="34" rx="10" fill="currentColor" fill-opacity=".19" stroke="currentColor" stroke-opacity=".32"/>
        <path v-if="i===0" d="M-9 0 H8 M1 -7 L8 0 L1 7" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="4"/>
        <path v-else-if="i===3" d="M2 -13 L-9 2 H-1 L-3 13 L9 -3 H2Z" fill="currentColor"/>
        <circle v-else r="3" fill="currentColor" opacity=".38"/>
      </g>
      <g v-for="i in 6" :key="'lane'+i" :transform="translate(grid(i,7))">
        <rect x="-17" y="-17" width="34" height="34" rx="9" :fill="color" :fill-opacity="i===6 ? .62 : .10" :stroke="color" stroke-opacity=".38" stroke-width="2"/>
        <path v-if="i<6" d="M-3 -6 L3 0 L-3 6" opacity=".58" fill="none" :stroke="color" stroke-width="3" stroke-linecap="round"/>
        <path v-else d="M0 -12 L4 -4 L13 -3 L6 3 L8 12 L0 8 L-8 12 L-6 3 L-13 -3 L-4 -4Z" fill="white"/>
      </g>
    </g>
    <circle cx="300" cy="300" r="17" fill="#98aec4"/>
    <use href="#jet" transform="translate(300 300) rotate(45) scale(.5)" color="white"/>
    <g v-for="piece in pieces" :key="piece.id" :transform="translate(piece)"
      :class="{ selectable: piece.enabled }" :role="piece.enabled ? 'button' : undefined"
      :tabindex="piece.enabled ? 0 : undefined" :aria-label="piece.label"
      @click="choose(piece)" @keydown.enter.prevent="choose(piece)">
      <circle r="25" fill="transparent"/>
      <g :transform="'rotate('+piece.angle+') scale('+piece.size+')'">
        <circle v-if="piece.enabled" class="pulse" r="26" fill="#fff" stroke="#172e54" stroke-width="3"/>
        <use href="#jet" class="jet" :color="palette[piece.seat]"/>
      </g>
      <g v-if="piece.count>1" transform="translate(14 -14)" pointer-events="none">
        <circle r="10" fill="#193558"/>
        <text y="5" font-size="14" fill="white" font-weight="bold" text-anchor="middle">{{ piece.count }}</text>
      </g>
    </g>
    <g v-if="burst" :transform="translate(burst)" pointer-events="none">
      <g class="burst">
        <circle r="32" fill="none" stroke="white" stroke-width="6"/>
        <path v-for="n in 10" :key="n" :transform="'rotate('+36*n+')'" d="M0 36 L-5 58 L5 58Z" fill="#ffbd18" stroke="white"/>
      </g>
    </g>
  </svg>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import { gsap } from 'gsap';
import { cell, finish, colors, type FlightState } from './index';

const props = defineProps<{ state: FlightState; active: boolean }>();
const emit = defineEmits<{ move: [id: number]; busy: [value: boolean] }>();
const palette = ['#f32247', '#146bfd', '#f29900', '#00a77a'];
const quarter = [[1,6],[2,6],[3,6],[4,6],[5,6],[6,5],[6,4],[6,3],[6,2],[6,1],[6,0],[7,0],[8,0]];
const pads = [{x:91,y:91},{x:159,y:91},{x:91,y:159},{x:159,y:159}];
type Point = { x: number; y: number };
const grid = (x: number, y: number) => ({ x: 34 + x * 38, y: 34 + y * 38 });
const translate = (p: Point) => 'translate(' + p.x + ' ' + p.y + ')';

function rotate(p: Point, turns: number): Point {
  return turns ? rotate({ x: 600 - p.y, y: p.x }, turns - 1) : p;
}
function position(id: number, step: number) {
  const seat = Math.floor(id / 4);
  if (step < 0) return rotate(pads[id % 4], seat);
  if (step > 50) return rotate(grid(step - 50, 7), seat);
  const index = cell(seat, step);
  const [x,y] = quarter[index % 13];
  return rotate(grid(x,y), Math.floor(index / 13));
}
function sprite(id: number, step: number) {
  const seat = Math.floor(id / 4);
  if (step < 0) return { ...position(id, step), angle: 135 + seat * 90, size: 1.04 };
  const index = cell(seat, step);
  const offset = index % 13;
  const direction = offset >= 5 && offset < 10 ? 0 : 90;
  const angle = step >= 50 ? 90 + seat * 90 : direction + Math.floor(index / 13) * 90;
  return { ...position(id,step), angle, size: .91 };
}
const moving = ref<Record<number, ReturnType<typeof sprite>>>({});
const burst = ref<Point | null>(null);
const pieces = computed(() => {
  const steps = props.state.planes;
  return steps.map((step,id) => {
    const seat = Math.floor(id / 4);
    const stack = steps.flatMap((s,i) => s === step && Math.floor(i/4) === seat && !moving.value[i] ? [i] : []);
    const stacked = step >= 0 && !moving.value[id];
    return {
      id, seat, ...moving.value[id] ?? sprite(id,step),
      hidden: step === finish || (stacked && stack[0] !== id),
      count: stacked ? stack.length : 1,
      enabled: props.active && props.state.choices.includes(id),
      label: colors[seat] + '方飞机 ' + (id % 4 + 1)
    };
  }).filter(p => !p.hidden || moving.value[p.id]).sort((a,b) => Number(!!moving.value[a.id]) - Number(!!moving.value[b.id]));
});
function choose(piece: { enabled: boolean; id: number }) {
  if (piece.enabled) emit('move', piece.id);
}

let timeline: gsap.core.Timeline | undefined;
function clear() {
  timeline?.kill();
  moving.value = {};
  burst.value = null;
  emit('busy', false);
}
onUnmounted(clear);
watch(() => props.state, (state, old) => {
  if (state.serial === old.serial) return;
  clear();
  if (!state.move || state.serial !== old.serial + 1 || document.querySelector('.reduced-motion') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const { plane, path, hits } = state.move;
  emit('busy', true);
  for (const id of [plane,...hits]) moving.value[id] = sprite(id,old.planes[id]);
  const flight = moving.value[plane];
  timeline = gsap.timeline({ onComplete: clear });
  let previous = old.planes[plane];
  for (const step of path) {
    const hop = previous < 0 || step - previous > 1;
    const target = sprite(plane, step);
    const origin = position(plane, previous);
    const duration = hop ? .22 : .065;
    timeline.to(flight, { x: (origin.x + target.x)/2, y: (origin.y + target.y)/2 - (hop ? 44 : 6),
      size: hop ? 1.4 : .97, duration: duration/2, ease: 'power1.out' })
      .to(flight, { ...target, duration: duration/2, ease: 'power1.in' });
    previous = step;
  }
  if (hits.length || previous === finish) {
    const impact = timeline.duration();
    timeline.call(() => { burst.value = position(plane, previous); });
    timeline.to(flight, { size: previous === finish ? 0 : .91, duration: .35 });
    hits.forEach((id,i) => {
      const victim = moving.value[id];
      const home = sprite(id,-1);
      const start = impact + i * .035;
      timeline!.to(victim, {
        x: (victim.x + home.x)/2, y: Math.max(32,(victim.y + home.y)/2 - 110),
        angle: victim.angle + 210, size: 1.6, duration: .24, ease: 'power2.out'
      }, start).to(victim, { ...home, angle: home.angle + 720, duration: .31, ease: 'back.inOut(1)' }, start + .24);
    });
  }
});
</script>

<style scoped>
.board { width:100%; border-radius:7%; box-shadow:0 6px 0 #a5d4f8,0 18px 36px #1952a633; }
.jet { filter:drop-shadow(0 3px 2px #0b325677); }
.selectable { cursor:pointer; }
.pulse { animation:pulse .85s infinite alternate; }
.burst { animation:burst .36s ease-out both; }
@keyframes pulse { to { stroke:#ffb900; stroke-width:6; fill:#fff5be; } }
@keyframes burst { from { transform:scale(.1); } to { transform:scale(1.6); opacity:0; } }
</style>
