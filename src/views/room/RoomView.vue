<template>
  <div class="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 safe-area-pad pb-8">
    <div v-if="room" class="max-w-xl mx-auto px-4 pt-2 space-y-4">
      <!-- Header -->
      <header class="flex items-center justify-between">
        <button
          type="button"
          class="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-medium flex items-center gap-1.5"
          @click="leaveRoom"
        >
          <ArrowLeft class="w-4 h-4" />
          退出房间
        </button>

        <div class="text-center">
          <div class="text-sm font-bold">{{ room.gameName }} · 房号 {{ room.roomId }}</div>
          <div class="text-[11px] text-slate-500">
            {{ roomStore.hostNetworkMode === 'solo' ? '单人离线练习' : roomStore.localServicesStarted ? '局域网房主运行中' : '已连接房主' }}
          </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <GameChatControl v-if="roomStore.connectionState === 'connected'" variant="room" />
          <button
            v-if="roomStore.localServicesStarted"
            type="button"
            class="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1"
            @click="showInvite = true"
          >
            <QrCode class="w-4 h-4" />
            邀请
          </button>
        </div>
      </header>

      <div v-if="roomStore.localServicesStarted && roomStore.serverEndpoints"
        class="rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 p-3 text-xs flex items-center gap-3">
        <div class="flex-1 leading-relaxed">
          <p class="font-mono font-semibold select-text">{{ roomStore.serverEndpoints.httpUrl }}</p>
          <p>房主请保持亮屏。切到后台可能导致其他人无法加入。</p>
        </div>
        <button class="shrink-0 rounded-xl bg-emerald-600 px-3 py-2 text-white" @click="openHostWindow">
          画中画
        </button>
      </div>

      <!-- Pending Approval State (Guest waiting) -->
      <div
        v-if="roomStore.connectionState === 'pending_approval'"
        class="p-6 rounded-3xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-center space-y-2.5"
      >
        <div class="text-base font-bold text-amber-900 dark:text-amber-200">已发送入房申请</div>
        <p class="text-xs text-amber-700 dark:text-amber-300">正在等待房主确认审批，批准后将自动入座...</p>
        <button
          type="button"
          class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-700 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100/70 transition"
          @click="showProfileModal = true"
        >
          <Pencil class="w-3.5 h-3.5" />
          改名片
        </button>
      </div>

      <!-- Host Pending Approval Queue -->
      <div
        v-if="roomStore.isHost && room.pendingPlayers.length > 0"
        class="rounded-3xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-4 space-y-2.5"
      >
        <div class="text-xs font-bold text-amber-800 dark:text-amber-200">
          待审批加入申请 ({{ room.pendingPlayers.length }})
        </div>
        <div
          v-for="p in room.pendingPlayers"
          :key="p.playerId"
          class="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 p-2.5 rounded-2xl"
        >
          <div class="flex items-center gap-2.5">
            <AvatarBadge :avatar-id="p.avatar" :size="32" />
            <span class="text-sm font-medium">{{ p.nickname }}</span>
          </div>
          <div class="flex gap-2">
            <button
              type="button"
              class="px-3 py-1.5 rounded-xl bg-rose-100 text-rose-700 text-xs font-semibold"
              @click="rejectPlayer(p.playerId)"
            >
              拒绝
            </button>
            <button
              type="button"
              class="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
              @click="approvePlayer(p.playerId)"
            >
              批准
            </button>
          </div>
        </div>
      </div>

      <!-- 4 Seats Grid -->
      <section class="grid grid-cols-2 gap-3">
        <div
          v-for="seat in room.seats"
          :key="seat.seatIndex"
          class="relative p-3.5 rounded-3xl border transition flex flex-col justify-between min-h-[124px]"
          :class="[
            seat.seatIndex === roomStore.mySeat
              ? 'bg-emerald-50/80 dark:bg-emerald-950/35 border-emerald-500'
              : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800',
            roomStore.activeSeatBubbles[seat.seatIndex] ? 'z-30' : ''
          ]"
        >
          <SeatChatBubble :seat-index="seat.seatIndex" :placement="seatBubblePlacement(seat.seatIndex)" />
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-semibold text-slate-500">
              座位 {{ seat.seatIndex + 1 }} · {{ seatRoleLabel(seat.seatIndex) }}
            </span>
            <span
              v-if="seat.playerId"
              class="px-1.5 py-0.5 rounded-full text-[10px] font-semibold"
              :class="
                seat.isHost
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                  : seat.ready
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-200'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
              "
            >
              {{ seat.isHost ? '房主' : seat.isAi ? 'AI' : seat.ready ? '已准备' : '未准备' }}
            </span>
          </div>

          <div v-if="seat.playerId" class="flex items-center gap-2.5 my-2">
            <AvatarBadge :avatar-id="seat.avatar" :size="38" />
            <div class="min-w-0">
              <div class="text-sm font-bold truncate">{{ seat.nickname }}</div>
              <div class="text-[11px]" :class="seat.online ? 'text-emerald-600' : 'text-rose-500'">
                {{ seat.isAi ? 'AI 玩家' : seat.online ? '在线' : '断线中' }}
              </div>
            </div>
          </div>

          <div v-else class="my-2 text-xs text-slate-400 text-center">空座位</div>

          <div class="flex gap-1.5">
            <button
              v-if="seat.seatIndex === roomStore.mySeat"
              type="button"
              class="flex-1 py-1.5 rounded-xl bg-emerald-100/80 dark:bg-emerald-900/45 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold flex items-center justify-center gap-1 hover:bg-emerald-200/70 dark:hover:bg-emerald-900/70 transition"
              @click="showProfileModal = true"
            >
              <Pencil class="w-3 h-3" />
              改名片
            </button>
            <button
              v-if="!seat.playerId && roomStore.connectionState === 'connected'"
              type="button"
              class="flex-1 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-medium hover:bg-slate-200"
              @click="switchSeat(seat.seatIndex)"
            >
              坐这里
            </button>
            <button
              v-if="roomStore.isHost && !seat.playerId"
              type="button"
              class="flex-1 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium"
              @click="addAi(seat.seatIndex)"
            >
              + AI
            </button>
            <button
              v-if="roomStore.isHost && seat.isAi"
              type="button"
              class="flex-1 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-[11px] font-medium"
              @click="removeAi(seat.seatIndex)"
            >
              移除 AI
            </button>
            <button
              v-if="roomStore.isHost && seat.playerId && !seat.isHost && !seat.isAi"
              type="button"
              class="flex-1 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-[11px] font-medium"
              @click="kickPlayer(seat.playerId)"
            >
              踢出
            </button>
          </div>
        </div>
      </section>

      <!-- Bottom Action Buttons -->
      <div class="flex gap-3 pt-1">
        <template v-if="roomStore.isHost">
          <button
            v-if="emptySeatsCount > 0"
            type="button"
            class="flex-1 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-sm font-bold"
            @click="startGame(true)"
          >
            AI 补位并开局
          </button>
          <button
            type="button"
            class="flex-1 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-lg shadow-emerald-600/20"
            @click="startGame(false)"
          >
            开始对局
          </button>
        </template>

        <template v-else-if="mySeatObj">
          <button
            type="button"
            class="flex-1 py-3 rounded-2xl text-sm font-bold shadow-lg"
            :class="
              mySeatObj.ready
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            "
            @click="toggleReady"
          >
            {{ mySeatObj.ready ? '取消准备' : '准备就绪' }}
          </button>
        </template>
      </div>
    </div>

    <div v-else class="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-3">
      <p class="text-sm text-slate-500">房间会话已结束或未加入房间</p>
      <button type="button" class="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold" @click="router.push('/')">
        返回大厅
      </button>
    </div>

    <InviteModal v-if="showInvite" @close="showInvite = false" />
    <RoomRenameModal v-if="showRenameModal && room" @close="showRenameModal = false" />
    <ProfileModal v-if="showProfileModal" @close="showProfileModal = false" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, Pencil, QrCode } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import GameChatControl from '@/components/GameChatControl.vue';
import ProfileModal from '@/components/ProfileModal.vue';
import RoomRenameModal from '@/components/RoomRenameModal.vue';
import SeatChatBubble from '@/components/SeatChatBubble.vue';
import { CORNER_META, getSeatCorners, normalizeCheckersConfig } from '@/games/checkers/rules/config';
import { useAppStore } from '@/stores/app';
import { useRoomStore } from '@/stores/room';
import { getPlatformAdapter } from '@/platform';
import { useBackHandler } from '@/utils/backButton';
import InviteModal from '@/views/invite/InviteModal.vue';

const router = useRouter();
const appStore = useAppStore();
const roomStore = useRoomStore();

const room = computed(() => roomStore.room);
const showInvite = ref(false);
const showRenameModal = ref(false);
const showProfileModal = ref(false);
const promptedRoomKey = ref<string | null>(null);

watch(
  [() => room.value?.roomId, () => room.value?.status, () => appStore.isUsingRandomNickname],
  ([roomId, status, isRandom]) => {
    if (!roomId) {
      promptedRoomKey.value = null;
      return;
    }
    if (status === 'waiting' && isRandom && promptedRoomKey.value !== roomId) {
      promptedRoomKey.value = roomId;
      showRenameModal.value = true;
    }
  },
  { immediate: true }
);

async function openHostWindow() {
  try {
    await getPlatformAdapter().enterHostWindow?.();
  } catch (err) {
    roomStore.errorMessage = err instanceof Error ? err.message : '请保持房间在前台';
  }
}

const emptySeatsCount = computed(() => (room.value?.seats ?? []).filter((s) => s.playerId === null).length);
const mySeatObj = computed(() =>
  roomStore.mySeat !== null && room.value ? room.value.seats[roomStore.mySeat] : null
);

function seatBubblePlacement(idx: number) {
  if (idx < 2) return idx % 2 === 0 ? 'below-start' : 'below-end';
  return idx % 2 === 0 ? 'above-start' : 'above-end';
}

function seatRoleLabel(seatIndex: number): string {
  const r = room.value;
  if (!r) return '';
  if (r.gameId === 'flight') return ['红方', '蓝方', '黄方', '绿方'][seatIndex] ?? '';
  if (r.gameId === 'gomoku') return ['黑方 · 先手', '白方 · 后手'][seatIndex] ?? '';
  if (r.gameId === 'uno') return `${seatIndex + 1} 号位`;
  if (r.gameId === 'mahjong') return ['东家', '南家', '西家', '北家'][seatIndex] ?? '';
  if (r.gameId === 'checkers') {
    const cfg = normalizeCheckersConfig(r.config);
    const corners = getSeatCorners(cfg.playerCount);
    const corner = corners[seatIndex];
    const meta = corner !== undefined ? CORNER_META[corner] : undefined;
    return meta ? `${meta.name} · ${meta.pos}` : `角位 ${seatIndex + 1}`;
  }
  return seatIndex % 2 === 0 ? '南北队' : '东西队';
}

watch(
  () => room.value?.status,
  (status) => {
    if (status === 'playing' && room.value) {
      void router.replace(`/play/${room.value.gameId}`);
    }
  },
  { immediate: true }
);

async function leaveRoom() {
  const shouldRelease = roomStore.isHost && roomStore.localServicesStarted;
  await roomStore.leaveRoomCleanup(shouldRelease);
  await router.push('/');
}

async function runRoomAction(
  action: (client: NonNullable<typeof roomStore.client>) => Promise<unknown>,
  fallbackError: string
) {
  try {
    if (!roomStore.client) {
      throw new Error('未连接到房间服务器');
    }
    await action(roomStore.client);
  } catch (err) {
    roomStore.errorMessage = err instanceof Error ? err.message : fallbackError;
  }
}

async function approvePlayer(playerId: string) {
  await runRoomAction((c) => c.sendRequest('APPROVE_PLAYER', { playerId }), '批准加入失败');
}

async function rejectPlayer(playerId: string) {
  await runRoomAction((c) => c.sendRequest('REJECT_PLAYER', { playerId }), '拒绝加入失败');
}

async function kickPlayer(playerId: string) {
  await runRoomAction((c) => c.sendRequest('KICK_PLAYER', { playerId }), '踢出玩家失败');
}

async function switchSeat(targetSeat: number) {
  await runRoomAction((c) => c.sendRequest('SEAT_ACTION', { targetSeat }), '换座失败');
}

async function addAi(seatIndex: number) {
  await runRoomAction((c) => c.sendRequest('ADD_AI', { seatIndex }), '添加 AI 失败');
}

async function removeAi(seatIndex: number) {
  await runRoomAction((c) => c.sendRequest('REMOVE_AI', { seatIndex }), '移除 AI 失败');
}

async function toggleReady() {
  if (!mySeatObj.value) return;
  const nextReady = !mySeatObj.value.ready;
  await runRoomAction((c) => c.sendRequest('SET_READY', { ready: nextReady }), '切换准备状态失败');
}

async function startGame(autoFillAi: boolean) {
  await runRoomAction((c) => c.sendRequest('START_GAME', { autoFillAi }), '无法开始游戏');
}

useBackHandler(async () => {
  if (showRenameModal.value) {
    showRenameModal.value = false;
    return true;
  }
  if (showProfileModal.value) {
    showProfileModal.value = false;
    return true;
  }
  if (showInvite.value) {
    showInvite.value = false;
    return true;
  }
  await leaveRoom();
  return true;
});
</script>
