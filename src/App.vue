<template>
  <div class="min-h-screen bg-slate-50 dark:bg-slate-950">
    <router-view />

    <!-- Global Error Toast -->
    <div
      v-if="roomStore.errorMessage" role="alert"
      class="fixed top-[calc(var(--safe-top)_+_1rem)] inset-x-0 mx-auto z-[100] max-w-sm w-[92%] rounded-2xl
        border border-rose-200 bg-rose-50 text-rose-800 dark:border-slate-600 dark:bg-slate-800 dark:text-rose-200
        px-4 py-3 shadow-md flex items-center justify-between gap-3 text-xs animate-pop-in"
    >
      <span class="min-w-0 break-words">{{ roomStore.errorMessage }}</span>
      <button type="button" class="font-bold underline shrink-0" @click="roomStore.clearError()">关闭</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useAppStore } from './stores/app';
import { useRoomStore } from './stores/room';
import { dispatchBackHandlers } from './utils/backButton';

const router = useRouter();
const appStore = useAppStore();
const roomStore = useRoomStore();

let backActionInFlight = false;
let lastPlayBackPressAt = 0;

watch(() => roomStore.errorMessage, (message, _, onCleanup) => {
  if (!message) return;
  const timer = setTimeout(() => roomStore.clearError(), 4000);
  onCleanup(() => clearTimeout(timer));
}, { immediate: true });

function handleViewportChange() {
  void appStore.syncSystemBars();
}

async function handleNativeBackButton(ev: Event) {
  ev.preventDefault();
  if (backActionInFlight) return;
  backActionInFlight = true;
  try {
    const handled = await dispatchBackHandlers();
    if (handled) return;

    const routeName = router.currentRoute.value.name;
    if (routeName === 'play') {
      const now = Date.now();
      if (now - lastPlayBackPressAt <= 2000) {
        lastPlayBackPressAt = 0;
        roomStore.clearError();
        const shouldRelease = roomStore.isHost && roomStore.localServicesStarted;
        await roomStore.leaveRoomCleanup(shouldRelease);
        await router.replace('/');
      } else {
        lastPlayBackPressAt = now;
        roomStore.errorMessage = '再按一次返回退出当前对局';
      }
      return;
    }

    if (routeName && routeName !== 'lobby' && routeName !== 'join') {
      await router.replace('/');
      return;
    }

    const cordovaNavigator = navigator as Navigator & { app?: { exitApp?: () => void } };
    cordovaNavigator.app?.exitApp?.();
  } finally {
    backActionInFlight = false;
  }
}

function attachBackButtonListener() {
  document.removeEventListener('backbutton', handleNativeBackButton, false);
  document.addEventListener('backbutton', handleNativeBackButton, false);
}

onMounted(async () => {
  attachBackButtonListener();
  if (!window.cordova) {
    document.addEventListener('deviceready', attachBackButtonListener, false);
  }
  await appStore.init();
  window.addEventListener('resize', handleViewportChange);
  window.addEventListener('orientationchange', handleViewportChange);
  if (appStore.capabilities.isNativeApp) {
    setTimeout(() => void appStore.syncSystemBars(), 250);
  }
  if (router.currentRoute.value.name === 'join') return;
  const restored = await roomStore.tryRestoreSavedSession();
  if (restored && roomStore.room) {
    if (roomStore.room.status === 'playing') {
      await router.replace(`/play/${roomStore.room.gameId}`);
    } else {
      await router.replace(`/room/${roomStore.room.roomId}`);
    }
  }
});

onBeforeUnmount(() => {
  document.removeEventListener('backbutton', handleNativeBackButton, false);
  document.removeEventListener('deviceready', attachBackButtonListener, false);
  window.removeEventListener('resize', handleViewportChange);
  window.removeEventListener('orientationchange', handleViewportChange);
});
</script>
