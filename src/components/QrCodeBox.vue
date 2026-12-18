<template>
  <div class="inline-flex flex-col items-center">
    <div class="p-2.5 bg-white rounded-2xl shadow-sm border border-slate-200/80">
      <canvas ref="canvasRef" :width="size" :height="size" class="block rounded-lg" />
    </div>
    <p v-if="caption" class="mt-1.5 text-xs text-slate-500 dark:text-slate-400 text-center">
      {{ caption }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import QRCode from 'qrcode';

const props = withDefaults(
  defineProps<{
    value: string;
    size?: number;
    caption?: string;
  }>(),
  {
    size: 168,
    caption: ''
  }
);

const canvasRef = ref<HTMLCanvasElement | null>(null);

async function renderQr() {
  if (!canvasRef.value || !props.value) return;
  try {
    await QRCode.toCanvas(canvasRef.value, props.value, {
      width: props.size,
      margin: 1,
      color: {
        dark: '#0f172a',
        light: '#ffffff'
      }
    });
  } catch {
    // ignore invalid QR inputs
  }
}

onMounted(renderQr);
watch(() => props.value, renderQr);
</script>
