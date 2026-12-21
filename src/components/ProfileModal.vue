<template>
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto"
    @click.self="!isOnboarding && $emit('close')"
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-label="编辑玩家名片"
      class="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 shadow-[0_24px_64px_rgba(0,0,0,0.32)] overflow-hidden my-auto animate-pop-in"
    >
      <!-- Studio Gradient Header -->
      <div class="relative px-6 pt-5 pb-4 bg-gradient-to-br from-emerald-500/12 via-teal-500/8 to-transparent dark:from-emerald-500/18 dark:via-teal-500/10 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
        <div>
          <h2 class="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <span>{{ isOnboarding ? '欢迎来到随聚游戏' : '编辑玩家名片' }}</span>
          </h2>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
            {{
              isOnboarding
                ? '无需注册账号，设置一个聚会昵称和头像即可立即开局，也可以直接使用系统随机名片。'
                : '自定义专属昵称或上传裁剪个性化头像，实时同步给同桌好友。'
            }}
          </p>
        </div>
        <button
          v-if="!isOnboarding"
          type="button"
          aria-label="关闭名片编辑"
          class="p-1.5 rounded-full bg-slate-100/80 dark:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition shrink-0"
          @click="$emit('close')"
        >
          <X class="w-4 h-4" />
        </button>
      </div>

      <div class="p-5 sm:p-6 space-y-5">
        <!-- Featured Avatar Studio Row -->
        <div class="flex items-center gap-4">
          <div class="relative shrink-0 group">
            <div class="p-1 rounded-full bg-gradient-to-br from-emerald-400 via-teal-500 to-amber-400 shadow-lg shadow-emerald-500/20">
              <AvatarBadge :avatar-id="selectedAvatar" :size="68" class="border-2 border-white dark:border-slate-900" />
            </div>
            <label
              class="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow-md cursor-pointer hover:brightness-110 active:scale-95 transition"
              title="上传自定义头像"
            >
              <Camera class="w-3.5 h-3.5" />
              <input
                ref="fileInputRef"
                type="file"
                accept="image/*"
                data-avatar-file-input
                class="hidden"
                @change="onFileSelected"
              />
            </label>
          </div>

          <div class="flex-1 min-w-0 space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                class="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/80 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition active:scale-95"
                @click="triggerUpload"
              >
                <Upload class="w-3.5 h-3.5" />
                上传头像
              </button>

              <button
                v-if="hasCustomAvatar"
                type="button"
                class="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800/80 text-sky-700 dark:text-sky-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-sky-100 dark:hover:bg-sky-900/50 transition active:scale-95"
                @click="recropCurrent"
              >
                <Crop class="w-3.5 h-3.5" />
                裁剪当前
              </button>

              <button
                type="button"
                class="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center gap-1.5 transition active:scale-95"
                @click="randomize"
              >
                <Shuffle class="w-3.5 h-3.5" />
                随机名片
              </button>
            </div>
            <p class="text-[11px] text-slate-400">支持 JPG / PNG / WebP，本地离线裁剪不上传云端</p>
          </div>
        </div>

        <p v-if="uploadError" class="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl px-3 py-2">
          {{ uploadError }}
        </p>

        <!-- Nickname Input -->
        <div>
          <div class="flex items-center justify-between mb-1.5">
            <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">玩家昵称</label>
            <span class="text-[11px] font-mono text-slate-400">{{ nicknameInput.trim().length }}/16</span>
          </div>
          <div class="relative flex items-center">
            <input
              v-model="nicknameInput"
              type="text"
              maxlength="16"
              placeholder="输入昵称（最多16字）"
              class="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-3.5 pr-9 py-2.5 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
            />
            <button
              v-if="nicknameInput"
              type="button"
              aria-label="清空昵称"
              class="absolute right-2.5 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition"
              @click="nicknameInput = ''"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <!-- Preset Avatars -->
        <div>
          <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">或选择内置萌宠头像</label>
          <div class="grid grid-cols-4 gap-2.5">
            <button
              v-for="preset in AVATAR_PRESETS"
              :key="preset.id"
              type="button"
              class="relative flex flex-col items-center p-2 rounded-2xl border transition-all duration-150"
              :class="
                selectedAvatar === preset.id
                  ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/50 shadow-sm ring-1 ring-emerald-500/40 scale-[1.03]'
                  : 'border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80'
              "
              @click="selectedAvatar = preset.id"
            >
              <span
                v-if="selectedAvatar === preset.id"
                class="absolute top-1 right-1 w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow"
              >
                <Check class="w-2.5 h-2.5" />
              </span>
              <AvatarBadge :avatar-id="preset.id" :size="38" />
              <span class="mt-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">{{ preset.label }}</span>
            </button>
          </div>
        </div>

        <!-- Footer Buttons -->
        <div class="flex gap-3 pt-1">
          <button
            v-if="isOnboarding"
            type="button"
            class="flex-1 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-600 dark:text-slate-300 transition"
            @click="skipOnboarding"
          >
            直接使用默认
          </button>
          <button
            type="button"
            class="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white text-sm font-bold shadow-lg shadow-emerald-600/25 transition active:scale-[0.98]"
            @click="save"
          >
            {{ isOnboarding ? '进入大厅' : '保存名片' }}
          </button>
        </div>
      </div>
    </div>

    <AvatarCropperModal
      v-if="cropSource"
      :image-src="cropSource"
      @cancel="cropSource = null"
      @confirm="onCropConfirm"
      @reselect="readImageFile"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Camera, Check, Crop, Shuffle, Upload, X } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import AvatarCropperModal from '@/components/AvatarCropperModal.vue';
import { useAppStore } from '@/stores/app';
import { useRoomStore } from '@/stores/room';
import { useBackHandler } from '@/utils/backButton';
import { AVATAR_PRESETS, isCustomAvatar, randomNickname } from '@/utils/id';

const props = defineProps<{
  isOnboarding?: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const appStore = useAppStore();
const roomStore = useRoomStore();

const nicknameInput = ref(appStore.profile.nickname);
const selectedAvatar = ref(appStore.profile.avatar);
const fileInputRef = ref<HTMLInputElement | null>(null);
const uploadError = ref('');
const cropSource = ref<string | null>(null);
const lastOriginalImageSrc = ref<string | null>(null);

const hasCustomAvatar = computed(() => isCustomAvatar(selectedAvatar.value));

useBackHandler(() => {
  if (cropSource.value) {
    cropSource.value = null;
    return true;
  }
  if (props.isOnboarding) return true;
  emit('close');
  return true;
});

function triggerUpload() {
  fileInputRef.value?.click();
}

function readImageFile(file: File) {
  uploadError.value = '';
  if (!file.type.startsWith('image/')) {
    uploadError.value = '请选择有效的图片文件（JPG / PNG / WebP）';
    return;
  }
  if (file.size > 15 * 1024 * 1024) {
    uploadError.value = '图片体积过大，请选择 15MB 以内的图片';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const result = typeof reader.result === 'string' ? reader.result : '';
    if (!result) {
      uploadError.value = '读取图片失败，请重试';
      return;
    }
    lastOriginalImageSrc.value = result;
    cropSource.value = result;
  };
  reader.onerror = () => {
    uploadError.value = '读取图片失败，请重试';
  };
  reader.readAsDataURL(file);
}

function onFileSelected(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) {
    readImageFile(file);
  }
}

function recropCurrent() {
  const src = lastOriginalImageSrc.value || (hasCustomAvatar.value ? selectedAvatar.value : null);
  if (src) {
    cropSource.value = src;
  }
}

function onCropConfirm(dataUrl: string) {
  selectedAvatar.value = dataUrl;
  cropSource.value = null;
  uploadError.value = '';
}

function randomize() {
  nicknameInput.value = randomNickname();
  const idx = Math.floor(Math.random() * AVATAR_PRESETS.length);
  selectedAvatar.value = AVATAR_PRESETS[idx].id;
  uploadError.value = '';
}

async function save() {
  await appStore.updateProfile({
    nickname: nicknameInput.value,
    avatar: selectedAvatar.value
  });
  if (roomStore.room) {
    await roomStore
      .syncProfileToRoom({
        nickname: appStore.profile.nickname,
        avatar: appStore.profile.avatar
      })
      .catch(() => {});
  }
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
