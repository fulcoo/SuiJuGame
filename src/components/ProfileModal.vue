<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
    <div class="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 animate-pop-in">
      <div class="flex items-center justify-between mb-4">
        <h2 class="text-lg font-bold text-slate-900 dark:text-white">
          {{ isOnboarding ? '欢迎来到随聚游戏' : '编辑玩家名片' }}
        </h2>
        <button
          v-if="!isOnboarding"
          type="button"
          class="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          @click="$emit('close')"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <p v-if="isOnboarding" class="text-xs text-slate-500 dark:text-slate-400 mb-4">
        无需注册账号，设置一个聚会昵称和头像即可立即开局，也可以直接使用系统随机名片。
      </p>

      <div class="flex items-center gap-4 mb-5">
        <AvatarBadge :avatar-id="selectedAvatar" :size="56" />
        <div class="flex-1">
          <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">玩家昵称</label>
          <div class="flex gap-2">
            <input
              v-model="nicknameInput"
              type="text"
              maxlength="16"
              placeholder="输入昵称"
              class="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="button"
              class="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1"
              @click="randomize"
            >
              <Shuffle class="w-3.5 h-3.5" />
              随机
            </button>
          </div>
        </div>
      </div>

      <div class="mb-6">
        <label class="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">选择头像</label>
        <div class="grid grid-cols-4 gap-2.5">
          <button
            v-for="preset in AVATAR_PRESETS"
            :key="preset.id"
            type="button"
            class="flex flex-col items-center p-2 rounded-2xl border transition"
            :class="
              selectedAvatar === preset.id
                ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/50'
                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            "
            @click="selectedAvatar = preset.id"
          >
            <AvatarBadge :avatar-id="preset.id" :size="36" />
            <span class="mt-1 text-[11px] text-slate-600 dark:text-slate-300">{{ preset.label }}</span>
          </button>
        </div>
      </div>

      <div class="flex gap-3">
        <button
          v-if="isOnboarding"
          type="button"
          class="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-600 dark:text-slate-300"
          @click="skipOnboarding"
        >
          直接使用默认
        </button>
        <button
          type="button"
          class="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm"
          @click="save"
        >
          {{ isOnboarding ? '进入大厅' : '保存名片' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { Shuffle, X } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import { useAppStore } from '@/stores/app';
import { useBackHandler } from '@/utils/backButton';
import { AVATAR_PRESETS, randomNickname } from '@/utils/id';

const props = defineProps<{
  isOnboarding?: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const appStore = useAppStore();
const nicknameInput = ref(appStore.profile.nickname);
const selectedAvatar = ref(appStore.profile.avatar);

useBackHandler(() => {
  if (props.isOnboarding) return true;
  emit('close');
  return true;
});

function randomize() {
  nicknameInput.value = randomNickname();
  const idx = Math.floor(Math.random() * AVATAR_PRESETS.length);
  selectedAvatar.value = AVATAR_PRESETS[idx].id;
}

async function save() {
  await appStore.updateProfile({
    nickname: nicknameInput.value,
    avatar: selectedAvatar.value
  });
  if (props.isOnboarding) {
    await appStore.updateSettings({ onboardingDone: true });
  }
  emit('close');
}

async function skipOnboarding() {
  await appStore.updateSettings({ onboardingDone: true });
  emit('close');
}
</script>
