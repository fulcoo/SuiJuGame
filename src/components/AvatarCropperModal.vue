<template>
  <div
    class="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3 sm:p-4"
    @click.self="$emit('cancel')"
  >
    <div
      data-avatar-cropper
      role="dialog"
      aria-modal="true"
      aria-label="裁剪头像"
      class="w-full max-w-sm rounded-3xl bg-slate-900 text-white border border-white/12 shadow-[0_24px_64px_rgba(0,0,0,0.65)] overflow-hidden animate-pop-in"
    >
      <!-- Top Studio Header -->
      <header class="relative px-5 pt-4 pb-3 bg-gradient-to-r from-emerald-950/90 via-slate-900 to-teal-950/90 border-b border-white/10 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/25 shrink-0">
            <Crop class="w-4 h-4 text-white" />
          </div>
          <div class="min-w-0">
            <h2 class="text-sm font-bold tracking-wide text-white">裁剪头像</h2>
            <p class="text-[11px] text-emerald-200/75 truncate">拖动调整位置，双指或滑块缩放</p>
          </div>
        </div>
        <button
          type="button"
          aria-label="取消裁剪"
          class="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-slate-200 transition"
          @click="$emit('cancel')"
        >
          <X class="w-4 h-4" />
        </button>
      </header>

      <!-- Interactive Crop Stage -->
      <div class="px-5 pt-5 pb-3 flex flex-col items-center gap-4">
        <div
          ref="stageRef"
          class="relative rounded-2xl overflow-hidden bg-slate-950 border border-white/10 shadow-inner select-none touch-none"
          :style="{ width: `${stageSize}px`, height: `${stageSize}px`, cursor: isInteracting ? 'grabbing' : 'grab' }"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
          @wheel.prevent="onWheel"
        >
          <canvas
            ref="canvasRef"
            class="block w-full h-full pointer-events-none"
          />

          <!-- Circular Mask & Precision Ring Overlay -->
          <svg
            :viewBox="`0 0 ${stageSize} ${stageSize}`"
            class="pointer-events-none absolute inset-0 w-full h-full"
            aria-hidden="true"
          >
            <defs>
              <mask id="avatar-crop-circle-mask">
                <rect x="0" y="0" :width="stageSize" :height="stageSize" fill="white" />
                <circle :cx="stageSize / 2" :cy="stageSize / 2" :r="cropDiameter / 2" fill="black" />
              </mask>
            </defs>
            <rect
              x="0"
              y="0"
              :width="stageSize"
              :height="stageSize"
              fill="rgba(2, 6, 23, 0.62)"
              mask="url(#avatar-crop-circle-mask)"
            />
            <!-- Rule of thirds subtle grid while interacting -->
            <g
              class="transition-opacity duration-200"
              :style="{ opacity: isInteracting ? 0.5 : 0.14 }"
              stroke="rgba(255,255,255,0.65)"
              stroke-width="0.75"
              stroke-dasharray="3 3"
            >
              <line
                :x1="stageSize / 2 - cropDiameter / 6"
                :y1="stageSize / 2 - cropDiameter / 2"
                :x2="stageSize / 2 - cropDiameter / 6"
                :y2="stageSize / 2 + cropDiameter / 2"
              />
              <line
                :x1="stageSize / 2 + cropDiameter / 6"
                :y1="stageSize / 2 - cropDiameter / 2"
                :x2="stageSize / 2 + cropDiameter / 6"
                :y2="stageSize / 2 + cropDiameter / 2"
              />
              <line
                :x1="stageSize / 2 - cropDiameter / 2"
                :y1="stageSize / 2 - cropDiameter / 6"
                :x2="stageSize / 2 + cropDiameter / 2"
                :y2="stageSize / 2 - cropDiameter / 6"
              />
              <line
                :x1="stageSize / 2 - cropDiameter / 2"
                :y1="stageSize / 2 + cropDiameter / 6"
                :x2="stageSize / 2 + cropDiameter / 2"
                :y2="stageSize / 2 + cropDiameter / 6"
              />
            </g>
            <!-- Outer glow & crisp ring -->
            <circle
              :cx="stageSize / 2"
              :cy="stageSize / 2"
              :r="cropDiameter / 2 + 1"
              fill="none"
              stroke="rgba(52, 211, 153, 0.45)"
              stroke-width="3"
            />
            <circle
              :cx="stageSize / 2"
              :cy="stageSize / 2"
              :r="cropDiameter / 2"
              fill="none"
              stroke="rgba(255, 255, 255, 0.92)"
              stroke-width="1.5"
            />
          </svg>

          <!-- Loading / Error states -->
          <div
            v-if="loading"
            class="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 text-emerald-300 text-xs gap-2"
          >
            <div class="w-6 h-6 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
            <span>正在载入图片...</span>
          </div>
          <div
            v-else-if="loadError"
            class="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-rose-300 text-xs text-center p-4 gap-2"
          >
            <span>{{ loadError }}</span>
          </div>
        </div>

        <!-- Zoom Slider -->
        <div class="w-full space-y-2.5">
          <div class="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="缩小"
              class="w-7 h-7 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center text-slate-200 transition active:scale-95 disabled:opacity-40"
              :disabled="loading || !!loadError || zoom <= 1"
              @click="nudgeZoom(-0.15)"
            >
              <ZoomOut class="w-3.5 h-3.5" />
            </button>

            <input
              v-model.number="zoom"
              type="range"
              min="1"
              max="3"
              step="0.02"
              aria-label="缩放比例"
              data-avatar-zoom-slider
              class="crop-slider flex-1 h-1.5 rounded-full appearance-none bg-slate-700 accent-emerald-400 cursor-pointer"
              :disabled="loading || !!loadError"
              @input="onZoomChange"
            />

            <button
              type="button"
              aria-label="放大"
              class="w-7 h-7 rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center text-slate-200 transition active:scale-95 disabled:opacity-40"
              :disabled="loading || !!loadError || zoom >= 3"
              @click="nudgeZoom(0.15)"
            >
              <ZoomIn class="w-3.5 h-3.5" />
            </button>

            <span class="min-w-[38px] text-right text-[11px] font-mono font-semibold text-emerald-300">
              {{ zoom.toFixed(1) }}x
            </span>
          </div>

          <!-- Quick Action Pills -->
          <div class="flex items-center justify-center gap-2">
            <button
              type="button"
              data-avatar-rotate
              class="px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-medium text-slate-100 flex items-center gap-1.5 transition active:scale-95 disabled:opacity-40"
              :disabled="loading || !!loadError"
              @click="rotate90"
            >
              <RotateCw class="w-3.5 h-3.5 text-emerald-300" />
              旋转 90°
            </button>
            <button
              type="button"
              data-avatar-reset
              class="px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-medium text-slate-100 flex items-center gap-1.5 transition active:scale-95 disabled:opacity-40"
              :disabled="loading || !!loadError"
              @click="resetTransform"
            >
              <RotateCcw class="w-3.5 h-3.5 text-amber-300" />
              重置
            </button>
            <label
              class="px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-[11px] font-medium text-slate-100 flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
            >
              <ImagePlus class="w-3.5 h-3.5 text-sky-300" />
              换一张
              <input type="file" accept="image/*" class="hidden" @change="onReselectFile" />
            </label>
          </div>
        </div>
      </div>

      <!-- Footer: Live Mini Preview + Cancel / Confirm -->
      <footer class="px-5 py-3.5 bg-black/30 border-t border-white/10 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2 shrink-0">
          <canvas
            ref="previewCanvasRef"
            width="80"
            height="80"
            class="w-10 h-10 rounded-full border-2 border-emerald-400/70 shadow-md bg-slate-950"
          />
          <span class="text-[11px] text-slate-400 hidden sm:inline">预览</span>
        </div>

        <div class="flex items-center gap-2 flex-1 justify-end">
          <button
            type="button"
            class="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 transition active:scale-95"
            @click="$emit('cancel')"
          >
            取消
          </button>
          <button
            type="button"
            data-avatar-crop-confirm
            :disabled="loading || !!loadError || exporting"
            class="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 disabled:opacity-45 text-xs font-bold text-white shadow-lg shadow-emerald-600/30 flex items-center gap-1.5 transition active:scale-95"
            @click="confirmCrop"
          >
            <Check class="w-3.5 h-3.5" />
            {{ exporting ? '处理中...' : '确认裁剪' }}
          </button>
        </div>
      </footer>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { Check, Crop, ImagePlus, RotateCcw, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-vue-next';
import {
  clampCropOffsets,
  drawAvatarToCanvas,
  exportCroppedAvatarDataUrl,
  type CropRotation
} from '@/utils/avatarCrop';
import { useBackHandler } from '@/utils/backButton';

const props = defineProps<{
  imageSrc: string;
}>();

const emit = defineEmits<{
  (e: 'cancel'): void;
  (e: 'confirm', dataUrl: string): void;
  (e: 'reselect', file: File): void;
}>();

const stageSize = ref(typeof window !== 'undefined' && window.innerWidth < 400 ? 256 : 276);
const cropDiameter = ref(stageSize.value - 40);

const canvasRef = ref<HTMLCanvasElement | null>(null);
const previewCanvasRef = ref<HTMLCanvasElement | null>(null);

const loading = ref(true);
const loadError = ref('');
const exporting = ref(false);
const isInteracting = ref(false);

const zoom = ref(1);
const offsetX = ref(0);
const offsetY = ref(0);
const rotation = ref<CropRotation>(0);

let loadedImage: HTMLImageElement | null = null;
let rafId: number | null = null;

// Multi-touch / pointer tracking
const activePointers = new Map<number, { x: number; y: number }>();
let lastPinchDist: number | null = null;
let lastSinglePos: { x: number; y: number } | null = null;

useBackHandler(() => {
  emit('cancel');
  return true;
});

function getImageSize() {
  if (!loadedImage) return { w: 0, h: 0 };
  return {
    w: loadedImage.naturalWidth || loadedImage.width,
    h: loadedImage.naturalHeight || loadedImage.height
  };
}

function clampCurrentOffsets() {
  const { w, h } = getImageSize();
  if (w <= 0 || h <= 0) return;
  const clamped = clampCropOffsets(w, h, cropDiameter.value, {
    zoom: zoom.value,
    offsetX: offsetX.value,
    offsetY: offsetY.value,
    rotation: rotation.value
  });
  offsetX.value = clamped.offsetX;
  offsetY.value = clamped.offsetY;
}

function renderFrame() {
  rafId = null;
  const canvas = canvasRef.value;
  if (!canvas || !loadedImage) return;

  const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const targetPx = Math.round(stageSize.value * dpr);
  if (canvas.width !== targetPx || canvas.height !== targetPx) {
    canvas.width = targetPx;
    canvas.height = targetPx;
  }

  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawAvatarToCanvas(
      ctx,
      loadedImage,
      stageSize.value,
      cropDiameter.value,
      {
        zoom: zoom.value,
        offsetX: offsetX.value,
        offsetY: offsetY.value,
        rotation: rotation.value
      },
      1
    );
  }

  const preview = previewCanvasRef.value;
  if (preview) {
    const pCtx = preview.getContext('2d');
    if (pCtx) {
      drawAvatarToCanvas(
        pCtx,
        loadedImage,
        preview.width,
        cropDiameter.value,
        {
          zoom: zoom.value,
          offsetX: offsetX.value,
          offsetY: offsetY.value,
          rotation: rotation.value
        },
        preview.width / cropDiameter.value
      );
    }
  }
}

function scheduleRender() {
  if (rafId !== null) return;
  rafId = requestAnimationFrame(renderFrame);
}

function resetTransform() {
  zoom.value = 1;
  offsetX.value = 0;
  offsetY.value = 0;
  rotation.value = 0;
  scheduleRender();
}

function rotate90() {
  rotation.value = ((rotation.value + 90) % 360) as CropRotation;
  clampCurrentOffsets();
  scheduleRender();
}

function setZoom(nextZoom: number) {
  zoom.value = Math.min(3, Math.max(1, Number(nextZoom.toFixed(2))));
  clampCurrentOffsets();
  scheduleRender();
}

function nudgeZoom(delta: number) {
  setZoom(zoom.value + delta);
}

function onZoomChange() {
  clampCurrentOffsets();
  scheduleRender();
}

function loadSourceImage(src: string) {
  loading.value = true;
  loadError.value = '';
  loadedImage = null;

  const img = new Image();
  img.onload = () => {
    loadedImage = img;
    loading.value = false;
    zoom.value = 1;
    offsetX.value = 0;
    offsetY.value = 0;
    rotation.value = 0;
    scheduleRender();
  };
  img.onerror = () => {
    loading.value = false;
    loadError.value = '无法读取该图片，请重新选择有效的 JPG / PNG / WebP 图片';
  };
  img.src = src;
}

watch(
  () => props.imageSrc,
  (src) => {
    if (src) loadSourceImage(src);
  },
  { immediate: true }
);

function getPinchDistance(): number | null {
  if (activePointers.size < 2) return null;
  const pts = Array.from(activePointers.values());
  const dx = pts[0].x - pts[1].x;
  const dy = pts[0].y - pts[1].y;
  return Math.hypot(dx, dy);
}

function onPointerDown(ev: PointerEvent) {
  if (loading.value || loadError.value) return;
  (ev.currentTarget as HTMLElement)?.setPointerCapture?.(ev.pointerId);
  activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  isInteracting.value = true;

  if (activePointers.size === 1) {
    lastSinglePos = { x: ev.clientX, y: ev.clientY };
    lastPinchDist = null;
  } else if (activePointers.size === 2) {
    lastPinchDist = getPinchDistance();
    lastSinglePos = null;
  }
}

function onPointerMove(ev: PointerEvent) {
  if (!activePointers.has(ev.pointerId) || !loadedImage) return;
  activePointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

  if (activePointers.size === 2) {
    const dist = getPinchDistance();
    if (dist !== null && lastPinchDist !== null && lastPinchDist > 0) {
      const ratio = dist / lastPinchDist;
      setZoom(zoom.value * ratio);
    }
    lastPinchDist = dist;
    return;
  }

  if (activePointers.size === 1 && lastSinglePos) {
    const dx = ev.clientX - lastSinglePos.x;
    const dy = ev.clientY - lastSinglePos.y;
    lastSinglePos = { x: ev.clientX, y: ev.clientY };
    offsetX.value += dx;
    offsetY.value += dy;
    clampCurrentOffsets();
    scheduleRender();
  }
}

function onPointerUp(ev: PointerEvent) {
  activePointers.delete(ev.pointerId);
  if (activePointers.size === 1) {
    const remaining = Array.from(activePointers.values())[0];
    lastSinglePos = { x: remaining.x, y: remaining.y };
    lastPinchDist = null;
  } else if (activePointers.size === 0) {
    lastSinglePos = null;
    lastPinchDist = null;
    isInteracting.value = false;
  }
}

function onWheel(ev: WheelEvent) {
  if (loading.value || loadError.value) return;
  const delta = ev.deltaY < 0 ? 0.12 : -0.12;
  setZoom(zoom.value + delta);
}

function onReselectFile(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) {
    emit('reselect', file);
  }
}

function confirmCrop() {
  if (!loadedImage || exporting.value) return;
  exporting.value = true;
  try {
    const dataUrl = exportCroppedAvatarDataUrl(loadedImage, cropDiameter.value, {
      zoom: zoom.value,
      offsetX: offsetX.value,
      offsetY: offsetY.value,
      rotation: rotation.value
    });
    emit('confirm', dataUrl);
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : '头像导出失败，请重试';
  } finally {
    exporting.value = false;
  }
}

function handleResize() {
  const next = window.innerWidth < 400 ? 256 : 276;
  if (next !== stageSize.value) {
    stageSize.value = next;
    cropDiameter.value = next - 40;
    clampCurrentOffsets();
    scheduleRender();
  }
}

onMounted(() => {
  window.addEventListener('resize', handleResize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleResize);
  if (rafId !== null) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
});
</script>

<style scoped>
.crop-slider::-webkit-slider-thumb {
  appearance: none;
  width: 16px;
  height: 16px;
  border-radius: 9999px;
  background: linear-gradient(135deg, #34d399, #0d9488);
  border: 2px solid #ffffff;
  box-shadow: 0 2px 6px rgba(16, 185, 129, 0.5);
  cursor: pointer;
}

.crop-slider::-moz-range-thumb {
  width: 16px;
  height: 16px;
  border-radius: 9999px;
  background: linear-gradient(135deg, #34d399, #0d9488);
  border: 2px solid #ffffff;
  box-shadow: 0 2px 6px rgba(16, 185, 129, 0.5);
  cursor: pointer;
}
</style>
