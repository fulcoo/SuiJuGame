<template>
  <component :is="tableComp" v-if="tableComp && roomStore.gameView" />
  <div v-else class="min-h-screen flex flex-col items-center justify-center bg-slate-950 text-white p-6 space-y-3">
    <p class="text-sm text-slate-300">正在加载牌桌或恢复对局...</p>
    <button type="button" class="px-4 py-2 rounded-xl bg-emerald-600 text-xs font-semibold" @click="router.push('/')">
      返回大厅
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, watchEffect } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { gameRegistry } from '@/games/registry';
import { useRoomStore } from '@/stores/room';

const route = useRoute();
const router = useRouter();
const roomStore = useRoomStore();

const tableComp = computed(() => {
  const gameId = String(route.params.gameId || 'guandan');
  const mod = gameRegistry.get(gameId);
  if (!mod?.tableComponent) return null;
  return defineAsyncComponent(mod.tableComponent);
});

watchEffect(() => {
  if (!roomStore.room && roomStore.connectionState === 'disconnected') {
    // Allow session restore a brief chance before leaving
    const timer = setTimeout(() => {
      if (!roomStore.room) void router.replace('/');
    }, 1500);
    return () => clearTimeout(timer);
  }
});
</script>
