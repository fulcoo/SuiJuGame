<template>
  <div
    class="relative inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 select-none shadow-sm border border-white/25"
    :style="containerStyle"
  >
    <img
      v-if="showCustomImage"
      :src="avatarId"
      alt="玩家头像"
      draggable="false"
      class="w-full h-full object-cover"
      @error="imgFailed = true"
    />
    <template v-else>
      <span
        aria-hidden="true"
        class="pointer-events-none absolute inset-0"
        style="background: radial-gradient(circle at 30% 25%, rgba(255,255,255,0.22) 0%, transparent 55%)"
      />
      <span class="relative z-10 leading-none">{{ meta.emoji }}</span>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { getAvatarMeta, isCustomAvatar } from '@/utils/id';

const props = withDefaults(
  defineProps<{
    avatarId: string;
    size?: number;
  }>(),
  { size: 40 }
);

const imgFailed = ref(false);

watch(
  () => props.avatarId,
  () => {
    imgFailed.value = false;
  }
);

const showCustomImage = computed(() => isCustomAvatar(props.avatarId) && !imgFailed.value);
const meta = computed(() => getAvatarMeta(props.avatarId));

const containerStyle = computed(() => {
  if (showCustomImage.value) {
    return {
      width: `${props.size}px`,
      height: `${props.size}px`,
      backgroundColor: '#0f172a'
    };
  }
  return {
    background: meta.value.gradient,
    backgroundColor: meta.value.bg,
    width: `${props.size}px`,
    height: `${props.size}px`,
    fontSize: `${Math.round(props.size * 0.54)}px`
  };
});
</script>
