<template>
  <div
    class="fixed inset-0 z-[55] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    @click.self="$emit('close')"
  >
    <div
      data-room-rename-modal
      role="dialog"
      aria-modal="true"
      aria-label="修改房间昵称"
      class="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 shadow-[0_24px_64px_rgba(0,0,0,0.38)] overflow-hidden animate-pop-in"
    >
      <!-- Decorative Gradient Header -->
      <div class="relative px-6 pt-6 pb-4 text-center bg-gradient-to-br from-emerald-500/15 via-teal-500/10 to-amber-500/10 dark:from-emerald-500/20 dark:via-teal-500/12 dark:to-amber-500/10 border-b border-slate-100 dark:border-slate-800">
        <div class="mx-auto w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/30 flex items-center justify-center mb-3">
          <Sparkles class="w-5 h-5" />
        </div>
        <h2 class="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">给自己起个名字吧</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
          当前使用的是系统随机昵称，改个好记的名字让同桌好友认出你～
        </p>
      </div>

      <form class="p-5 space-y-4" @submit.prevent="confirmRename">
        <!-- Quick Avatar Upload / Preview -->
        <div class="flex flex-col items-center gap-1.5">
          <div class="relative">
            <div class="p-0.5 rounded-full bg-gradient-to-br from-emerald-400 via-teal-500 to-amber-400 shadow-md">
              <AvatarBadge :avatar-id="selectedAvatar" :size="60" class="border-2 border-white dark:border-slate-900" />
            </div>
            <label
              class="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-emerald-600 text-white border-2 border-white dark:border-slate-900 flex items-center justify-center shadow cursor-pointer hover:brightness-110 transition"
              title="更换并裁剪头像"
            >
              <Camera class="w-3 h-3" />
              <input
                type="file"
                accept="image/*"
                class="hidden"
                @change="onFileSelected"
              />
            </label>
          </div>
          <span class="text-[11px] text-slate-400">也可点击相机顺便更换头像</span>
        </div>

        <!-- Nickname Input -->
        <div>
          <div class="flex items-center justify-between mb-1">
            <label class="text-xs font-semibold text-slate-600 dark:text-slate-300">你的昵称</label>
            <span class="text-[11px] font-mono text-slate-400">{{ nicknameInput.trim().length }}/16</span>
          </div>
          <div class="flex gap-2">
            <div class="relative flex-1 flex items-center">
              <input
                ref="inputRef"
                v-model="nicknameInput"
                data-room-rename-input
                type="text"
                maxlength="16"
                placeholder="输入你的昵称（1-16字）"
                class="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-3.5 pr-8 py-2.5 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition"
              />
              <button
                v-if="nicknameInput"
                type="button"
                aria-label="清空昵称"
                class="absolute right-2 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
                @click="nicknameInput = ''"
              >
                <X class="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              class="px-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-200 transition active:scale-95 flex items-center justify-center shrink-0"
              title="换个随机昵称"
              @click="randomizeName"
            >
              <Shuffle class="w-4 h-4" />
            </button>
          </div>
        </div>

        <p v-if="errorText" class="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-3 py-2">
          {{ errorText }}
        </p>

        <!-- Action Buttons -->
        <div class="flex gap-2.5 pt-1">
          <button
            type="button"
            class="flex-1 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-600 dark:text-slate-300 transition"
            @click="$emit('close')"
          >
            暂不修改
          </button>
          <button
            type="submit"
            :disabled="saving"
            class="flex-1 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 disabled:opacity-50 text-white text-sm font-bold shadow-lg shadow-emerald-600/25 transition active:scale-[0.98]"
          >
            {{ saving ? '保存中...' : '确认使用' }}
          </button>
        </div>
      </form>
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
import { nextTick, onMounted, ref } from 'vue';
import { Camera, Shuffle, Sparkles, X } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import AvatarCropperModal from '@/components/AvatarCropperModal.vue';
import { useAppStore } from '@/stores/app';
import { useRoomStore } from '@/stores/room';
import { useBackHandler } from '@/utils/backButton';
import { randomNickname } from '@/utils/id';

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const appStore = useAppStore();
const roomStore = useRoomStore();

const inputRef = ref<HTMLInputElement | null>(null);
const nicknameInput = ref(appStore.profile.nickname);
const selectedAvatar = ref(appStore.profile.avatar);
const errorText = ref('');
const saving = ref(false);
const cropSource = ref<string | null>(null);

useBackHandler(() => {
  if (cropSource.value) {
    cropSource.value = null;
    return true;
  }
  emit('close');
  return true;
});

function randomizeName() {
  nicknameInput.value = randomNickname();
  errorText.value = '';
}

function readImageFile(file: File) {
  errorText.value = '';
  if (!file.type.startsWith('image/')) {
    errorText.value = '请选择有效的图片文件（JPG / PNG / WebP）';
    return;
  }
  if (file.size > 15 * 1024 * 1024) {
    errorText.value = '图片体积过大，请选择 15MB 以内的图片';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const result = typeof reader.result === 'string' ? reader.result : '';
    if (result) cropSource.value = result;
  };
  reader.readAsDataURL(file);
}

function onFileSelected(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) readImageFile(file);
}

function onCropConfirm(dataUrl: string) {
  selectedAvatar.value = dataUrl;
  cropSource.value = null;
}

async function confirmRename() {
  const trimmed = nicknameInput.value.trim().slice(0, 16);
  if (!trimmed) {
    errorText.value = '昵称不能为空，请输入 1-16 个字符';
    inputRef.value?.focus();
    return;
  }

  saving.value = true;
  errorText.value = '';
  try {
    await appStore.updateProfile({
      nickname: trimmed,
      avatar: selectedAvatar.value,
      isRandomNickname: false
    });
    await roomStore
      .syncProfileToRoom({
        nickname: appStore.profile.nickname,
        avatar: appStore.profile.avatar
      })
      .catch(() => {});
    emit('close');
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '修改昵称失败，请重试';
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  await nextTick();
  inputRef.value?.focus();
  inputRef.value?.select();
});
</script>
