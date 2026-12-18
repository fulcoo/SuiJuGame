<template>
  <div class="reveal" role="status" :style="{ '--team': color }">
    <div class="scene">
      <div class="cube" :style="{ '--landing': rotations[value - 1] }">
        <div v-for="(dots, index) in faces" :key="index" class="face" :style="{ transform: sides[index] + ' translateZ(34px)' }">
          <i v-for="dot in dots" :key="dot" :style="{ gridArea: dot }"></i>
        </div>
      </div>
    </div>
    <div class="caption">
      <b>{{ side }}方</b>
      <span class="truncate">{{ player }}</span>
      <strong>掷出 {{ value }} 点</strong>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ side: string; color: string; player: string; value: number }>();
const sides = ['rotateY(0deg)', 'rotateY(90deg)', 'rotateX(90deg)', 'rotateX(-90deg)', 'rotateY(-90deg)', 'rotateY(180deg)'];
const rotations = ['rotateY(0deg)', 'rotateY(-90deg)', 'rotateX(-90deg)', 'rotateX(90deg)', 'rotateY(90deg)', 'rotateY(180deg)'];
const faces = [
  ['2 / 2'],
  ['1 / 1','3 / 3'],
  ['1 / 1','2 / 2','3 / 3'],
  ['1 / 1','1 / 3','3 / 1','3 / 3'],
  ['1 / 1','1 / 3','2 / 2','3 / 1','3 / 3'],
  ['1 / 1','1 / 3','2 / 1','2 / 3','3 / 1','3 / 3']
];
</script>

<style scoped>
.reveal {
  position:absolute; inset:0; display:grid; place-content:center; justify-items:center; gap:24px;
  background:radial-gradient(ellipse,#17365cb0, #244c7738 58%,transparent 78%);
  border-radius:7%; pointer-events:none; animation:fade .15s 1.1s forwards;
}
.scene { perspective:480px; animation:toss .6s ease-out; }
.cube {
  width:68px; height:68px; position:relative; transform-style:preserve-3d;
  transform:rotateX(-12deg) rotateY(-13deg) var(--landing);
  animation:tumble .6s cubic-bezier(.18,.45,.17,1);
}
.face {
  position:absolute; inset:0; display:grid; grid-template:repeat(3,1fr) / repeat(3,1fr);
  place-items:center; padding:7px; border-radius:11px; background:linear-gradient(145deg,white,#e1ebfa);
  box-shadow:inset 0 0 0 2px white,inset 0 -4px 6px #26486b33; backface-visibility:hidden;
}
i { width:12px; height:12px; border-radius:50%; background:#1a3356; box-shadow:inset 0 2px 3px #0006; }
.face:first-child i { width:21px; height:21px; background:#fa3354; }
.caption {
  display:flex; align-items:center; gap:8px; padding:8px 14px 8px 8px; border-radius:24px;
  color:white; background:#132e53; box-shadow:0 6px 18px #102b5344; font-size:14px;
}
.caption span { max-width:22vw; }
b { padding:3px 9px; border-radius:15px; background:var(--team); }
strong { animation:show .16s .48s backwards; color:#ffe08a; font-size:17px; }
@keyframes tumble { from { transform:rotateX(705deg) rotateY(530deg) var(--landing); } }
@keyframes toss {
  0% { transform:translateY(45px) scale(.4); }
  40% { transform:translateY(-30px) scale(1.2); }
  75% { transform:translateY(6px); }
  90% { transform:translateY(-4px); }
}
@keyframes fade { to { opacity:0; } }
@keyframes show { from { opacity:0; transform:scale(.7); } }
@media (prefers-reduced-motion:reduce) { .reveal,.scene,.cube,strong { animation:none; } }
:global(.reduced-motion) .reveal { animation:none; }
:global(.reduced-motion) strong { animation:none; }
</style>
