<template>
  <div
    class="inline-flex items-center justify-center rounded-full shrink-0 select-none shadow-sm border border-white/20"
    :style="{ backgroundColor: meta.bg, width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.54)}px` }"
  >
    {{ meta.emoji }}
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { getAvatarMeta } from '@/utils/id';

const props = withDefaults(
  defineProps<{
    avatarId: string;
    size?: number;
  }>(),
  { size: 40 }
);

const meta = computed(() => getAvatarMeta(props.avatarId));
</script>
