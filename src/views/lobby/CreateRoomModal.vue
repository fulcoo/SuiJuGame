<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 overflow-y-auto">
    <div class="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-5 my-auto animate-pop-in max-h-[92vh] overflow-y-auto">
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-lg font-bold text-slate-900 dark:text-white">创建房间 · {{ gameModule?.name }}</h2>
        <button type="button" class="p-1.5 rounded-full text-slate-400 hover:text-slate-600" @click="$emit('close')">
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- Network Mode Selection -->
      <div class="mb-4">
        <label class="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">选择对局模式</label>
        <div class="space-y-2">
          <button
            v-if="appStore.capabilities.canCreateHotspot"
            type="button"
            class="w-full text-left p-3 rounded-2xl border transition flex items-start gap-3"
            :class="mode === 'hotspot' ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40' : 'border-slate-200 dark:border-slate-800'"
            @click="mode = 'hotspot'"
          >
            <Wifi class="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <div class="text-sm font-semibold text-slate-900 dark:text-white">创建多人房间 · 临时热点（推荐）</div>
              <div class="text-xs text-slate-500 dark:text-slate-400">开启临时热点，好友扫码加入</div>
            </div>
          </button>

          <button
            v-if="appStore.capabilities.canHostServer"
            type="button"
            class="w-full text-left p-3 rounded-2xl border transition flex items-start gap-3"
            :class="mode === 'lan' ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40' : 'border-slate-200 dark:border-slate-800'"
            @click="mode = 'lan'"
          >
            <RouterIcon class="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
            <div>
              <div class="text-sm font-semibold text-slate-900 dark:text-white">创建多人房间 · 同 Wi-Fi 局域网</div>
              <div class="text-xs text-slate-500 dark:text-slate-400">连接同一 Wi-Fi，扫码或输房号加入</div>
            </div>
          </button>

          <button
            type="button"
            class="w-full text-left p-3 rounded-2xl border transition flex items-start gap-3"
            :class="mode === 'solo' ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40' : 'border-slate-200 dark:border-slate-800'"
            @click="mode = 'solo'"
          >
            <Bot class="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div class="text-sm font-semibold text-slate-900 dark:text-white">
                单人练习（1 真人 + {{ soloAiCount }} AI）
              </div>
              <div class="text-xs text-slate-500 dark:text-slate-400">本地智能 AI 陪练</div>
            </div>
          </button>
        </div>
      </div>

      <!-- Approval Toggle for multiplayer -->
      <label
        v-if="mode !== 'solo'"
        class="flex items-center justify-between p-3 rounded-2xl border border-slate-200 dark:border-slate-800 mb-4 cursor-pointer"
      >
        <div class="text-sm font-medium text-slate-800 dark:text-slate-100">新玩家加入需房主审批</div>
        <input v-model="requireApproval" type="checkbox" class="w-4 h-4 accent-emerald-600" />
      </label>

      <!-- Game rules -->
      <div class="mb-5">
        <component :is="rulesForm"
          v-if="!loadingRules"
          :model-value="ruleConfig"
          :readonly="creating"
          @update:model-value="updateRules"
        />
      </div>

      <p v-if="errorText" class="mb-3 text-xs text-rose-600 bg-rose-50 dark:bg-rose-950/40 p-2.5 rounded-xl">
        {{ errorText }}
      </p>

      <button
        type="button"
        :disabled="loadingRules || creating"
        class="w-full py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold shadow-lg shadow-emerald-600/20"
        @click="handleCreate"
      >
        {{ creating ? '正在启动服务与创建房间...' : mode === 'solo' ? '立即开始单人练习' : '创建多人房间' }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Bot, Router as RouterIcon, Wifi, X } from 'lucide-vue-next';
import { gameRegistry } from '@/games/registry';
import { useAppStore } from '@/stores/app';
import { useRoomStore, type HostNetworkMode } from '@/stores/room';
import { useBackHandler } from '@/utils/backButton';

const props = withDefaults(
  defineProps<{
    gameId: string;
    initialMode?: HostNetworkMode;
  }>(),
  { initialMode: undefined }
);

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const router = useRouter();
const appStore = useAppStore();
const roomStore = useRoomStore();

const gameModule = computed(() => gameRegistry.get(props.gameId));
const rulesForm = computed(() => {
  const loader = gameModule.value?.rulesComponent;
  return loader ? defineAsyncComponent(loader) : null;
});
const mode = ref<HostNetworkMode>(
  props.initialMode ??
    (appStore.capabilities.canCreateHotspot
      ? 'hotspot'
      : appStore.capabilities.canHostServer
        ? 'lan'
        : 'solo')
);
const requireApproval = ref(false);
const ruleConfig = ref<Record<string, unknown>>({
  ...gameModule.value?.defaultConfig,
  ...(props.gameId === 'guandan' ? { presetName: 'custom' } : {})
});
const soloAiCount = computed(() => {
  const configured = ruleConfig.value.playerCount;
  const total =
    typeof configured === 'number' && Number.isInteger(configured)
      ? configured
      : (gameModule.value?.maxPlayers ?? 4);
  return Math.max(1, total - 1);
});
const loadingRules = ref(true);
const creating = ref(false);
const errorText = ref('');

useBackHandler(() => {
  if (creating.value) return true;
  emit('close');
  return true;
});

onMounted(async () => {
  try {
    const saved = await appStore.getGameRulePref<Record<string, unknown>>(props.gameId);
    if (saved) {
      ruleConfig.value = { ...ruleConfig.value, ...saved };
    }
  } catch {
    errorText.value = '读取上次的规则失败，已使用默认规则';
  } finally {
    loadingRules.value = false;
  }
});

async function updateRules(config: Record<string, unknown>) {
  ruleConfig.value = config;
  errorText.value = '';
  try {
    await appStore.setGameRulePref(props.gameId, config);
  } catch {
    errorText.value = '保存规则失败';
  }
}

async function handleCreate() {
  creating.value = true;
  errorText.value = '';
  try {
    const roomId = await roomStore.createRoom({
      gameId: props.gameId,
      mode: mode.value,
      requireApproval: requireApproval.value,
      config: ruleConfig.value
    });
    emit('close');
    await router.push(`/room/${roomId}`);
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '创建房间失败';
  } finally {
    creating.value = false;
  }
}
</script>
