<template>
  <main v-if="room && state" class="sky safe-area-pad">
    <div class="clouds"></div>
    <section class="layout">
      <header>
        <button aria-label="退出对局" @click="dialog='leave'"><ChevronLeft/></button>
        <h1><PlaneTakeoff/> 飞行棋</h1>
        <div class="header-actions">
          <GameChatControl variant="flight"/>
          <BgmControl variant="flight"/>
          <button aria-label="玩法说明" @click="dialog='rules'"><CircleHelp/></button>
        </div>
      </header>
      <div class="players">
        <div
          v-for="(seat,i) in room.seats"
          :key="i"
          :class="{
            current: (rolling ? state.roller : state.turn)===i,
            bubbling: Boolean(store.activeSeatBubbles[i])
          }"
          :style="{ '--team': teamColors[i] }"
        >
          <SeatChatBubble :seat-index="i" :placement="(['below-start', 'below-end', 'above-start', 'above-end'] as const)[i] ?? 'below'" />
          <Plane :size="22" fill="currentColor"/>
          <b class="truncate">{{ i===store.mySeat ? '我 · '+colors[i]+'方' : seat.nickname }}</b>
          <component v-if="state.roller===i && !rolling" :is="diceIcons[state.dice-1]" :size="21" :aria-label="'上次掷出 '+state.dice+' 点'"/>
          <span>{{ arrived(i) }}/4</span>
        </div>
      </div>
      <div class="map">
        <FlightBoard :state="state" :active="canAct" @move="send({type:'MOVE', plane:$event})" @busy="busy=$event"/>
        <DiceReveal v-if="rolling" :key="state.serial" :value="state.dice" :player="room.seats[state.roller].nickname"
          :side="colors[state.roller]" :color="teamColors[state.roller]"/>
      </div>
      <footer :class="{ 'my-turn': canAct }">
        <div class="min-w-0">
          <strong class="flex items-center gap-1.5">
            <span v-if="canAct" class="turn-pill">轮到你</span>
            <span>{{ hint }}</span>
          </strong>
          <p aria-live="polite">{{ rolling ? '等待骰子落定' : state.message }}</p>
        </div>
        <button
          :class="{ 'roll-pulse': canAct && !state.choices.length }"
          :disabled="!canAct || !!state.choices.length"
          @click="send({ type:'ROLL' })"
        >
          <component :is="diceIcons[rolling ? 4 : (state.dice || 5)-1]" :size="38" stroke-width="2.4"/>
          {{ rolling ? '掷骰中' : state.choices.length ? '选飞机' : '掷骰子' }}
        </button>
      </footer>
    </section>
    <TurnAlert
      :active="canAct"
      title="轮到你了"
      :subtitle="state.choices.length ? '选择飞机' : '请掷骰子'"
      accent="sky"
    />
    <div v-if="dialog || (store.isGameOver && !busy)" class="overlay">
      <section class="panel animate-pop-in">
        <template v-if="dialog==='rules'">
          <h2>玩法说明</h2>
          <FlightRules :model-value="room.config as Rules" readonly/>
          <button @click="dialog=null">知道了</button>
        </template>
        <template v-else-if="dialog==='leave'">
          <h2>{{ store.isHost ? '解散房间并退出？' : '退出对局？' }}</h2>
          <button @click="dialog=null">继续游戏</button>
          <button class="secondary" @click="leave">确认退出</button>
        </template>
        <template v-else>
          <Trophy class="mx-auto text-amber-500" :size="48"/>
          <h2>{{ store.settlement?.summary }}</h2>
          <div v-for="row in store.settlement?.rankings" :key="row.seatIndex" class="flex gap-3 text-sm">
            <b>{{ row.rank }}</b><span class="flex-1 truncate">{{ room.seats[row.seatIndex].nickname }}</span>{{ row.label }}
          </div>
          <button v-if="store.isHost" :disabled="pending" @click="restart">再来一局</button>
          <p v-else>等待房主再开一局</p>
          <button class="secondary" @click="leave">返回大厅</button>
        </template>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ChevronLeft, CircleHelp, PlaneTakeoff, Plane, Trophy, Dice1, Dice2, Dice3, Dice4, Dice5, Dice6 } from 'lucide-vue-next';
import BgmControl from '@/components/BgmControl.vue';
import GameChatControl from '@/components/GameChatControl.vue';
import SeatChatBubble from '@/components/SeatChatBubble.vue';
import TurnAlert from '@/components/TurnAlert.vue';
import { useRoomStore } from '@/stores/room';
import DiceReveal from './DiceReveal.vue';
import FlightBoard from './FlightBoard.vue';
import FlightRules from './FlightRules.vue';
import { colors, finish, rollDuration, type Action, type FlightState, type Rules } from './index';

const router = useRouter();
const store = useRoomStore();
const room = computed(() => store.room);
const state = shallowRef(store.gameView as FlightState);
const dialog = ref<'rules' | 'leave' | null>(null);
const pending = ref(false);
const busy = ref(false);
const rolling = ref(false);
watch(state, (next, previous, onCleanup) => {
  rolling.value = next.serial !== previous.serial && !next.move && next.dice > 0;
  if (!rolling.value) return;
  const timer = setTimeout(() => { rolling.value = false; }, rollDuration);
  onCleanup(() => clearTimeout(timer));
});
// Keep the landing and return flight visible even if the next AI has already rolled.
watch([() => store.gameView, busy], ([snapshot, animating]) => {
  if (!animating && snapshot) state.value = snapshot as FlightState;
});
const diceIcons = [Dice1, Dice2, Dice3, Dice4, Dice5, Dice6];
const teamColors = ['#ea3652','#2275ed','#d58700','#009e7c'];
const myTurn = computed(() => state.value.turn === store.mySeat);
const canAct = computed(() => myTurn.value && !rolling.value && !pending.value && !busy.value && !store.isGameOver);
const hint = computed(() => {
  if (rolling.value) return colors[state.value.roller] + '方掷骰中';
  if (busy.value) return state.value.move?.hits.length ? '撞机！返回机场' : '飞行中…';
  if (!myTurn.value) return colors[state.value.turn] + '方回合';
  if (state.value.choices.length) return '点击高亮飞机';
  return '轮到你了';
});

function arrived(seat: number) {
  return state.value.planes.slice(seat*4,seat*4+4).filter(step => step===finish).length;
}
async function send(action: Action) {
  if (!canAct.value) return;
  pending.value = true;
  try {
    await store.client?.sendRequest('GAME_ACTION', action);
  } catch (error) {
    store.errorMessage = String(error);
  } finally {
    pending.value = false;
  }
}
async function restart() {
  pending.value = true;
  try {
    await store.client?.sendRequest('START_GAME', { autoFillAi: true });
  } catch (error) {
    store.errorMessage = String(error);
  } finally {
    pending.value = false;
  }
}
async function leave() {
  await store.leaveRoomCleanup(false);
  await router.replace('/');
}
</script>

<style scoped>
.sky {
  min-height:100dvh; display:grid; place-items:center; position:relative; overflow:hidden;
  color:#19395e; background:linear-gradient(155deg,#76c4ff,#c1eaff 55%,#8ad7f9);
}
.clouds,.clouds::after {
  position:absolute; inset:0; pointer-events:none;
  background:radial-gradient(ellipse 17vw 12vw at 0 30%,#ffffff99 99%, transparent),
    radial-gradient(ellipse 12vw 9vw at 16% 34%,#ffffff99 99%,transparent),
    radial-gradient(ellipse 10vw 7vw at 26% 36%,#ffffff99 99%,transparent);
  opacity:.6;
}
.clouds::after { content:''; transform:rotate(180deg); }
.layout {
  position:relative; width:min(94vw,calc(100dvh - 245px - var(--safe-top) - var(--safe-bottom)),660px);
  min-width:min(94vw,330px); display:grid; gap:14px; padding:12px 0;
  grid-template-areas:"header" "north" "map" "south" "actions";
}
header,footer,.players>div,h1,button { display:flex; align-items:center; gap:8px; }
header,footer { justify-content:space-between; }
header { grid-area:header; color:white; }
h1 { font-size:23px; font-weight:900; letter-spacing:3px; text-shadow:0 2px 4px #1762a777; }
header button { padding:8px; background:#ffffffaa; color:#226493; border-radius:50%; }
.header-actions { display:flex; align-items:center; gap:6px; }
footer.my-turn { border:2px solid #0ea5e9; box-shadow:0 0 0 3px #38bdf833, 0 8px 24px #18539633; }
.turn-pill { padding:1px 7px; border-radius:999px; background:linear-gradient(135deg,#fbbf24,#f59e0b); color:#0f172a; font-size:11px; font-weight:900; flex-shrink:0; animation:pulse 1.6s infinite; }
button.roll-pulse { animation:rollGlow 1.5s ease-in-out infinite; }
@keyframes rollGlow { 0%,100% { box-shadow:0 4px #1b4cbe, 0 0 0 0 #38bdf866; } 50% { box-shadow:0 4px #1b4cbe, 0 0 0 6px #38bdf800; } }
.map { grid-area:map; position:relative; }
.players { display:contents; }
.players>div {
  position:relative; z-index:20;
  grid-area:north; width:48%; border-radius:30px; padding:7px 12px;
  background:#ffffffcf; border:2px solid transparent; font-size:13px; min-width:0;
}
.players>div.bubbling { z-index:30; }
.players>div:nth-child(n+3) { grid-area:south; margin-top:5px; }
.players>div:nth-child(2),.players>div:nth-child(3) { justify-self:end; }
.players>div.current { background:white; border-color:var(--team); box-shadow:0 4px 12px #19549424; }
.players svg { color:var(--team); flex-shrink:0; }
.players span { margin-left:auto; font-weight:800; color:#557599; }
footer,.panel { background:white; border-radius:24px; padding:14px; box-shadow:0 8px 24px #18539626; }
footer { grid-area:actions; }
strong { font-size:17px; }
p { font-size:12px; color:#557599; margin-top:3px; }
footer button,.panel button {
  background:linear-gradient(#388fff,#2361ed); color:white; font-weight:800; justify-content:center;
  border-radius:16px; padding:9px 16px; box-shadow:0 4px #1b4cbe; flex-shrink:0;
}
footer button:disabled { background:#e5effb; color:#5378a3; box-shadow:none; }
button:active:not(:disabled) { transform:translateY(2px); }
.overlay { position:fixed; inset:0; background:#11295877; display:grid; place-items:center; backdrop-filter:blur(6px); }
.panel { width:min(90vw,380px); display:grid; gap:18px; padding:24px; max-height:90dvh; overflow:auto; }
.panel h2 { text-align:center; font-size:21px; font-weight:900; }
.panel .secondary { background:#edf4fa; color:#345577; box-shadow:none; }
@media (orientation:landscape) and (min-width:540px) {
  .layout { width:auto; grid-template-columns:min(53vw,86dvh,720px) clamp(235px,30vw,320px);
    grid-template-areas:"map header" "map players" "map actions"; align-items:center; gap:clamp(10px,3vw,40px); }
  .players { grid-area:players; display:grid; gap:9px; }
  .players>div,.players>div:nth-child(n+3) { grid-area:auto; width:100%; margin:0; }
  footer { flex-wrap:wrap; }
  footer button { width:100%; }
}
@media (max-height:480px) {
  .layout { gap:8px; padding:4px 0; }
  .players { gap:3px; }
  .players>div { padding:3px 10px; }
  footer { padding:8px; }
  footer button { padding:3px; }
}
@media (max-height:340px) and (min-width:540px) {
  header button { padding:3px; }
  footer { flex-wrap:nowrap; }
  footer button { width:auto; }
  .players>div { padding:1px 10px; }
}
</style>
