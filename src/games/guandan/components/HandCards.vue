<template>
  <div
    ref="containerRef"
    class="w-full select-none touch-none px-2"
    @pointerdown="onPointerDown"
    @pointermove="onPointerMove"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
  >
    <!-- Column Grouped View (Fits 100% of width in both portrait & landscape) -->
    <div v-if="layoutMode === 'columns'" class="w-full flex justify-center pb-1">
      <div
        class="relative"
        :style="{ width: `${columnsTotalWidth}px`, height: `${columnsTotalHeight}px` }"
      >
        <div
          v-for="(col, colIdx) in columns"
          :key="col.key"
          class="absolute top-0 flex flex-col items-center"
          :style="{
            left: `${colIdx * columnStep}px`,
            width: `${columnCardWidth}px`,
            zIndex: colIdx + 1
          }"
        >
          <div
            class="relative"
            :style="{
              height: `${columnCardHeight + Math.max(0, col.cards.length - 1) * verticalStep}px`,
              width: `${columnCardWidth}px`
            }"
          >
            <div
              v-for="(card, idx) in col.cards"
              :key="card.id"
              :data-hand-card-id="card.id"
              :data-col-idx="colIdx"
              :data-item-idx="idx"
              class="absolute left-0"
              :style="{ top: `${idx * verticalStep}px`, zIndex: idx + 1 }"
            >
              <PokerCard
                :card="card"
                :level-rank="levelRank"
                :selected="selectedSet.has(card.id)"
                :preview="previewSet.has(card.id)"
                stacked
                compact
              />
            </div>
          </div>
          <button
            v-if="col.key.startsWith('group-')"
            class="mt-0.5 bg-teal-600 text-white rounded-full text-[10px] px-1 leading-4"
            @pointerdown.stop
            @click="emit('set-selected', groups![Number(col.label) - 1])"
          >组{{ col.label }}</button>
          <span
            v-else-if="col.isBomb || col.isWildGroup"
            class="mt-0.5 px-1 py-0.5 rounded-full text-[9px] font-bold leading-none whitespace-nowrap"
            :class="col.isWildGroup ? 'bg-amber-400 text-slate-950' : 'bg-rose-500/90 text-white'"
          >
            {{ col.isWildGroup ? '癞子' : `${col.cards.length}炸` }}
          </span>
        </div>
      </div>
    </div>

    <!-- Flat Overlapping Row View (Auto-splits into 2 rows on portrait so all 27 cards stay visible) -->
    <div v-else class="w-full flex flex-col items-center gap-1 pb-1">
      <div
        v-for="(row, rowIdx) in fanRows"
        :key="rowIdx"
        class="relative pt-3.5"
        :style="{
          width: `${rowWidth(row.length)}px`,
          height: `${fanCardHeight + 16}px`
        }"
      >
        <div
          v-for="(card, idx) in row"
          :key="card.id"
          :data-hand-card-id="card.id"
          :data-row-idx="rowIdx"
          :data-group="arranged.numbers.get(card.id)"
          :data-item-idx="idx"
          class="absolute top-3.5"
          :style="{ left: `${idx * fanStepForRow(row.length)}px`, zIndex: idx + 1 }"
        >
          <span v-if="arranged.numbers.has(card.id)"
            class="absolute bottom-0 left-0 z-10 rounded bg-teal-600 text-white text-[10px] px-1 pointer-events-none"
            :class="{ '-translate-y-3.5': selectedSet.has(card.id) }">{{ arranged.numbers.get(card.id) }}</span>
          <PokerCard
            :card="card"
            :level-rank="levelRank"
            :selected="selectedSet.has(card.id)"
            :preview="previewSet.has(card.id)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { buildHandColumns, sortHand, type CardColumn, type SortMode } from '../engine/sorter';
import type { Card, LevelRank } from '../types';
import PokerCard from './PokerCard.vue';

const props = defineProps<{
  cards: Card[];
  groups?: string[][];
  selectedIds: string[];
  levelRank: LevelRank;
  sortMode: SortMode;
  layoutMode: 'columns' | 'fan';
}>();

const emit = defineEmits<{
  (e: 'toggle-card', cardId: string): void;
  (e: 'set-selected', cardIds: string[]): void;
}>();

const containerRef = ref<HTMLElement | null>(null);
const containerWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 390);
const containerHeight = ref(typeof window !== 'undefined' ? window.innerHeight : 844);

let resizeObserver: ResizeObserver | null = null;

function syncBounds() {
  if (containerRef.value && containerRef.value.clientWidth > 0) {
    containerWidth.value = containerRef.value.clientWidth;
  } else if (typeof window !== 'undefined') {
    containerWidth.value = window.innerWidth;
  }
  if (typeof window !== 'undefined') {
    containerHeight.value = window.innerHeight;
  }
}

onMounted(() => {
  syncBounds();
  if (typeof ResizeObserver !== 'undefined' && containerRef.value) {
    resizeObserver = new ResizeObserver(() => syncBounds());
    resizeObserver.observe(containerRef.value);
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', syncBounds);
  }
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', syncBounds);
  }
});

const selectedSet = computed(() => new Set(props.selectedIds));
const arranged = computed(() => {
  const remaining = new Map(props.cards.map(c => [c.id, c]));
  const pinned: CardColumn[] = [];
  const numbers = new Map<string, number>();
  for (const [index, ids] of (props.groups ?? []).entries()) {
    const cards: Card[] = [];
    for (const id of ids) {
      const card = remaining.get(id);
      if (!card) continue;
      cards.push(card);
      numbers.set(id, index + 1);
      remaining.delete(id);
    }
    // Split large groups so a long selection cannot push controls off the table.
    for (let i = 0; i < cards.length; i += 5) {
      pinned.push({ key: 'group-' + index + '-' + i, label: String(index + 1),
        cards: cards.slice(i, i + 5), isBomb: false, isWildGroup: false });
    }
  }
  return { pinned, numbers, loose: [...remaining.values()] };
});
const columns = computed(() => [
  ...arranged.value.pinned, ...buildHandColumns(arranged.value.loose, props.sortMode, props.levelRank)
]);
const flatSorted = computed(() => [
  ...arranged.value.pinned.flatMap(col => col.cards), ...sortHand(arranged.value.loose, props.sortMode, props.levelRank)
]);

const availableWidth = computed(() => Math.max(240, containerWidth.value - 16));
const isWideViewport = computed(() => containerWidth.value >= 640);

// Column layout metrics (matches PokerCard compact dimensions: w-11 h-16 / sm:w-12 sm:h-[68px])
const columnCardWidth = computed(() => (isWideViewport.value ? 48 : 44));
const columnCardHeight = computed(() => (isWideViewport.value ? 68 : 64));

const maxColumnLen = computed(() => Math.max(1, ...columns.value.map((c) => c.cards.length)));

const verticalStep = computed(() => {
  if (!isWideViewport.value) {
    return maxColumnLen.value >= 6 ? 21 : 24;
  }
  return containerHeight.value < 430 && maxColumnLen.value >= 5 ? 17 : 20;
});

const columnStep = computed(() => {
  const n = columns.value.length;
  if (n <= 1) return columnCardWidth.value;
  if (n * columnCardWidth.value + (n - 1) * 4 <= availableWidth.value) {
    return columnCardWidth.value + 4;
  }
  return Math.max(8, Math.floor((availableWidth.value - columnCardWidth.value) / (n - 1)));
});

const columnsTotalWidth = computed(() => {
  const n = columns.value.length;
  if (n === 0) return 0;
  return (n - 1) * columnStep.value + columnCardWidth.value;
});

const hasColumnBadges = computed(() => arranged.value.pinned.length > 0 || columns.value.some((c) => c.isBomb || c.isWildGroup));

const columnsTotalHeight = computed(() => {
  if (columns.value.length === 0) return columnCardHeight.value;
  const maxStack = columnCardHeight.value + Math.max(0, maxColumnLen.value - 1) * verticalStep.value;
  return maxStack + (hasColumnBadges.value ? 18 : 2);
});

// Fan layout metrics (matches PokerCard normal dimensions: w-12 h-[70px] / sm:w-14 sm:h-20)
const fanCardWidth = computed(() => (isWideViewport.value ? 56 : 48));
const fanCardHeight = computed(() => (isWideViewport.value ? 80 : 70));

const fanRows = computed(() => {
  const all = flatSorted.value;
  if (containerWidth.value < 560 && all.length > 13) {
    const mid = Math.ceil(all.length / 2);
    return [all.slice(0, mid), all.slice(mid)];
  }
  return [all];
});

function fanStepForRow(len: number): number {
  if (len <= 1) return fanCardWidth.value;
  const ideal = fanCardWidth.value - 8;
  const fitted = Math.floor((availableWidth.value - fanCardWidth.value) / (len - 1));
  return Math.max(18, Math.min(ideal, fitted));
}

function rowWidth(len: number): number {
  if (len <= 0) return 0;
  return (len - 1) * fanStepForRow(len) + fanCardWidth.value;
}

// Press-and-slide multi-select state
interface CachedCardRect {
  id: string;
  rowIdx: number;
  colIdx: number;
  itemIdx: number;
  // Full card DOM rect
  rectLeft: number;
  rectRight: number;
  rectTop: number;
  rectBottom: number;
  // Exposed visual hit rect (never occluded by overlapping neighbor/lower cards)
  hitLeft: number;
  hitRight: number;
  hitTop: number;
  hitBottom: number;
}

const activePointerId = ref<number | null>(null);
const dragTargetSelect = ref(true);
const previewSet = ref<Set<string>>(new Set());
let dragStartX = 0;
let dragStartY = 0;
let startCard: CachedCardRect | null = null;
let cachedRects: CachedCardRect[] = [];

function buildCachedCardRects(): CachedCardRect[] {
  const root = containerRef.value;
  if (!root) return [];
  const els = Array.from(root.querySelectorAll<HTMLElement>('[data-hand-card-id]'));
  const raw = els.map((el) => {
    const r = el.getBoundingClientRect();
    return {
      id: el.dataset.handCardId || '',
      rowIdx: Number(el.dataset.rowIdx ?? -1),
      colIdx: Number(el.dataset.colIdx ?? -1),
      itemIdx: Number(el.dataset.itemIdx ?? 0),
      rectLeft: r.left,
      rectRight: r.right,
      rectTop: r.top,
      rectBottom: r.bottom,
      hitLeft: r.left,
      hitRight: r.right,
      hitTop: r.top,
      hitBottom: r.bottom
    };
  });

  if (props.layoutMode === 'columns') {
    const byCol = new Map<number, CachedCardRect[]>();
    for (const item of raw) {
      const arr = byCol.get(item.colIdx) ?? [];
      arr.push(item);
      byCol.set(item.colIdx, arr);
    }
    const sortedCols = Array.from(byCol.keys()).sort((a, b) => a - b);
    for (let i = 0; i < sortedCols.length; i++) {
      const colItems = byCol.get(sortedCols[i])!.sort((a, b) => a.itemIdx - b.itemIdx);
      const nextColItems = i + 1 < sortedCols.length ? byCol.get(sortedCols[i + 1]) : null;
      const nextColLeft = nextColItems && nextColItems.length > 0 ? nextColItems[0].rectLeft : Infinity;

      for (let j = 0; j < colItems.length; j++) {
        const cur = colItems[j];
        cur.hitRight = Math.min(cur.rectRight, nextColLeft);
        if (j + 1 < colItems.length) {
          cur.hitBottom = Math.min(cur.rectBottom, colItems[j + 1].rectTop);
        }
      }
    }
  } else {
    const byRow = new Map<number, CachedCardRect[]>();
    for (const item of raw) {
      const arr = byRow.get(item.rowIdx) ?? [];
      arr.push(item);
      byRow.set(item.rowIdx, arr);
    }
    for (const rowItems of byRow.values()) {
      rowItems.sort((a, b) => a.itemIdx - b.itemIdx);
      for (let j = 0; j < rowItems.length - 1; j++) {
        rowItems[j].hitRight = Math.min(rowItems[j].rectRight, rowItems[j + 1].rectLeft);
      }
    }
  }

  return raw;
}

function findCardAtPoint(x: number, y: number): CachedCardRect | null {
  // Check frontmost/topmost rendered card first (reverse order matches higher z-index)
  for (let i = cachedRects.length - 1; i >= 0; i--) {
    const c = cachedRects[i];
    if (x >= c.rectLeft && x <= c.rectRight && y >= c.rectTop && y <= c.rectBottom) {
      return c;
    }
  }
  return null;
}

function onPointerDown(e: PointerEvent) {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  cachedRects = buildCachedCardRects();
  const hit = findCardAtPoint(e.clientX, e.clientY);
  if (!hit) return;

  activePointerId.value = e.pointerId;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  startCard = hit;
  dragTargetSelect.value = !selectedSet.value.has(hit.id);
  previewSet.value = new Set([hit.id]);

  try {
    containerRef.value?.setPointerCapture(e.pointerId);
  } catch {
    // ignore if pointer capture is unsupported in synthetic tests
  }
}

function onPointerMove(e: PointerEvent) {
  if (activePointerId.value !== e.pointerId || !startCard) return;

  const curX = e.clientX;
  const curY = e.clientY;
  const next = new Set<string>([startCard.id]);

  if (props.layoutMode === 'fan') {
    const rowItems = cachedRects
      .filter((c) => c.rowIdx === startCard!.rowIdx)
      .sort((a, b) => a.itemIdx - b.itemIdx);
    if (rowItems.length > 0) {
      let curIdx = startCard.itemIdx;
      if (curX <= rowItems[0].hitLeft) {
        curIdx = rowItems[0].itemIdx;
      } else if (curX >= rowItems[rowItems.length - 1].hitRight) {
        curIdx = rowItems[rowItems.length - 1].itemIdx;
      } else {
        const matched = rowItems.find((c) => curX >= c.hitLeft && curX <= c.hitRight);
        if (matched) curIdx = matched.itemIdx;
      }
      const lo = Math.min(startCard.itemIdx, curIdx);
      const hi = Math.max(startCard.itemIdx, curIdx);
      for (const item of rowItems) {
        if (item.itemIdx >= lo && item.itemIdx <= hi) {
          next.add(item.id);
        }
      }
    }
  } else {
    const boxLeft = Math.min(dragStartX, curX);
    const boxRight = Math.max(dragStartX, curX);
    const boxTop = Math.min(dragStartY, curY);
    const boxBottom = Math.max(dragStartY, curY);

    for (const c of cachedRects) {
      const overlapsX = c.hitRight >= boxLeft && c.hitLeft <= boxRight;
      const overlapsY = c.hitBottom >= boxTop && c.hitTop <= boxBottom;
      if (overlapsX && overlapsY) {
        next.add(c.id);
      }
    }
  }

  previewSet.value = next;
}

function resetGesture() {
  activePointerId.value = null;
  startCard = null;
  cachedRects = [];
  previewSet.value = new Set();
}

function onPointerUp(e: PointerEvent) {
  if (activePointerId.value !== e.pointerId) return;
  try {
    if (containerRef.value?.hasPointerCapture?.(e.pointerId)) {
      containerRef.value.releasePointerCapture(e.pointerId);
    }
  } catch {
    // ignore
  }

  const nextSelected = new Set(props.selectedIds);
  for (const id of previewSet.value) {
    if (dragTargetSelect.value) {
      nextSelected.add(id);
    } else {
      nextSelected.delete(id);
    }
  }
  resetGesture();
  emit('set-selected', Array.from(nextSelected));
}

function onPointerCancel(e: PointerEvent) {
  if (activePointerId.value !== e.pointerId) return;
  resetGesture();
}
</script>
