<template>
  <div class="inline-flex">
    <!-- Trigger Button -->
    <button
      type="button"
      data-chat-trigger
      aria-label="对局聊天"
      title="互动聊天"
      class="relative inline-flex items-center justify-center transition active:scale-95"
      :class="triggerClass"
      @click="openPanel"
    >
      <MessageCircle :class="iconClass" />
      <span v-if="variant === 'room'" class="ml-1 text-xs font-semibold">聊天</span>
      <span
        v-if="roomStore.unreadChatCount > 0"
        data-chat-unread
        class="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-gradient-to-r from-rose-500 to-pink-500 text-white text-[10px] font-black leading-none flex items-center justify-center shadow-[0_0_8px_rgba(244,63,94,0.75)] border border-white/80"
      >
        {{ roomStore.unreadChatCount > 9 ? '9+' : roomStore.unreadChatCount }}
      </span>
    </button>

    <!-- Fallback Live Chat Bubbles (only for messages without a seatIndex; seated bubbles anchor to each seat) -->
    <div
      v-if="roomStore.activeFallbackBubbles.length > 0"
      aria-live="polite"
      class="pointer-events-none fixed top-[calc(var(--safe-top)_+_3.25rem)] right-2.5 sm:right-4 z-[38] flex flex-col items-end gap-2 max-w-[min(82vw,300px)]"
    >
      <TransitionGroup name="chat-bubble">
        <div
          v-for="b in roomStore.activeFallbackBubbles"
          :key="b.id"
          data-chat-bubble
          class="flex items-center gap-2.5 rounded-2xl bg-slate-900/86 text-white backdrop-blur-md border px-3 py-2 shadow-[0_10px_30px_rgba(0,0,0,0.45)]"
          :class="b.playerId === appStore.profile.playerId ? 'border-emerald-400/65' : 'border-white/20'"
        >
          <AvatarBadge :avatar-id="b.avatar" :size="28" />
          <div class="min-w-0">
            <div class="text-[10px] font-bold tracking-wide truncate max-w-[160px]" :class="b.playerId === appStore.profile.playerId ? 'text-emerald-300' : 'text-amber-200'">
              {{ b.playerId === appStore.profile.playerId ? '我' : b.nickname }}
            </div>

            <div v-if="b.kind === 'emoji'" class="flex items-center gap-1.5 mt-0.5">
              <span class="text-2xl leading-none animate-emoji-pop">{{ b.content }}</span>
              <span v-if="emojiLabel(b.emojiId)" class="text-[11px] font-semibold text-white/90 px-1.5 py-0.5 rounded-md bg-white/10">
                {{ emojiLabel(b.emojiId) }}
              </span>
            </div>

            <div v-else-if="b.kind === 'quick'" class="flex items-center gap-1 mt-0.5 text-xs font-semibold text-white leading-snug">
              <Sparkles class="w-3 h-3 text-amber-300 shrink-0" />
              <span class="break-words">{{ b.content }}</span>
            </div>

            <div v-else class="mt-0.5 text-xs text-white/95 leading-snug break-words">
              {{ b.content }}
            </div>
          </div>
        </div>
      </TransitionGroup>
    </div>

    <!-- Interactive Tabbed Chat Drawer (inline overlay, no Teleport) -->
    <div
      v-if="open"
      class="fixed inset-0 z-[56] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-2 sm:p-4"
      @click.self="closePanel"
    >
      <section
        data-chat-panel
        role="dialog"
        aria-modal="true"
        aria-label="对局互动聊天"
        class="w-full max-w-md max-h-[86%] flex flex-col rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700/80 shadow-[0_24px_64px_rgba(0,0,0,0.45)] overflow-hidden animate-pop-in"
      >
        <!-- Header -->
        <header class="px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent flex items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 min-w-0">
            <div class="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <MessageCircle class="w-4 h-4" />
            </div>
            <h2 class="text-sm font-extrabold tracking-tight truncate">互动聊天</h2>
          </div>

          <!-- Segmented Pill Tabs -->
          <div class="flex items-center gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold">
            <button
              type="button"
              class="px-2.5 py-1 rounded-lg transition"
              :class="activeTab === 'emoji' ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'"
              @click="activeTab = 'emoji'"
            >
              表情
            </button>
            <button
              type="button"
              class="px-2.5 py-1 rounded-lg transition"
              :class="activeTab === 'quick' ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'"
              @click="activeTab = 'quick'"
            >
              短语
            </button>
            <button
              type="button"
              class="px-2.5 py-1 rounded-lg transition flex items-center gap-1"
              :class="activeTab === 'history' ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-200'"
              @click="switchToHistory"
            >
              <span>消息</span>
              <span
                v-if="roomStore.chatMessages.length > 0"
                class="px-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold"
              >
                {{ roomStore.chatMessages.length > 99 ? '99+' : roomStore.chatMessages.length }}
              </span>
            </button>
          </div>

          <button
            type="button"
            aria-label="关闭聊天面板"
            class="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition shrink-0"
            @click="closePanel"
          >
            <X class="w-4 h-4" />
          </button>
        </header>

        <!-- Scrollable Body -->
        <div ref="bodyRef" class="flex-1 min-h-0 overflow-y-auto p-3">
          <!-- Tab 1: Emojis -->
          <div v-if="activeTab === 'emoji'" class="grid grid-cols-4 sm:grid-cols-6 gap-2">
            <button
              v-for="item in CHAT_EMOJIS"
              :key="item.id"
              type="button"
              :data-chat-emoji="item.id"
              :disabled="sending"
              class="flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl border bg-gradient-to-br hover:scale-[1.06] active:scale-95 transition disabled:opacity-50"
              :class="item.tint"
              @click="sendEmoji(item.id, item.emoji)"
            >
              <span class="text-2xl leading-none">{{ item.emoji }}</span>
              <span class="text-[10px] font-semibold text-slate-700 dark:text-slate-200">{{ item.label }}</span>
            </button>
          </div>

          <!-- Tab 2: Quick Phrases -->
          <div v-else-if="activeTab === 'quick'" class="space-y-1.5">
            <button
              v-for="phrase in quickPhrases"
              :key="phrase.id"
              type="button"
              :data-chat-phrase="phrase.id"
              :disabled="sending"
              class="w-full px-3.5 py-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 hover:border-emerald-400 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/35 text-left flex items-center justify-between gap-2 transition active:scale-[0.99] disabled:opacity-50 group"
              @click="sendQuickPhrase(phrase.id, phrase.text)"
            >
              <div class="flex items-center gap-2 min-w-0">
                <span
                  v-if="phrase.tag"
                  class="px-1.5 py-0.5 rounded-md bg-gradient-to-r from-amber-400/25 to-emerald-400/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold shrink-0"
                >
                  {{ phrase.tag }}
                </span>
                <span class="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{{ phrase.text }}</span>
              </div>
              <Send class="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-500 transition shrink-0" />
            </button>
          </div>

          <!-- Tab 3: Chat History -->
          <div v-else ref="historyListRef" class="space-y-2.5 min-h-[160px]">
            <div
              v-if="roomStore.chatMessages.length === 0"
              class="py-10 text-center space-y-1.5"
            >
              <div class="text-2xl">💬</div>
              <p class="text-xs font-semibold text-slate-400">暂无消息</p>
              <p class="text-[11px] text-slate-400/80">发个表情或短语和同桌打个招呼吧</p>
            </div>

            <div
              v-for="msg in roomStore.chatMessages"
              :key="msg.id"
              class="flex items-end gap-2"
              :class="msg.playerId === appStore.profile.playerId ? 'flex-row-reverse' : 'flex-row'"
            >
              <AvatarBadge :avatar-id="msg.avatar" :size="28" />
              <div
                class="max-w-[78%] flex flex-col"
                :class="msg.playerId === appStore.profile.playerId ? 'items-end' : 'items-start'"
              >
                <div class="flex items-center gap-1.5 mb-0.5 px-1 text-[10px] text-slate-400">
                  <span class="font-semibold">{{ msg.playerId === appStore.profile.playerId ? '我' : msg.nickname }}</span>
                  <span class="font-mono">{{ formatTime(msg.timestamp) }}</span>
                </div>
                <div
                  class="rounded-2xl px-3 py-2 text-xs leading-snug shadow-sm"
                  :class="
                    msg.playerId === appStore.profile.playerId
                      ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-br-sm'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-bl-sm'
                  "
                >
                  <div v-if="msg.kind === 'emoji'" class="flex items-center gap-1.5">
                    <span class="text-2xl leading-none">{{ msg.content }}</span>
                    <span v-if="emojiLabel(msg.emojiId)" class="text-[11px] font-semibold opacity-90">
                      {{ emojiLabel(msg.emojiId) }}
                    </span>
                  </div>
                  <div v-else-if="msg.kind === 'quick'" class="flex items-center gap-1 font-semibold">
                    <Sparkles class="w-3 h-3 shrink-0" :class="msg.playerId === appStore.profile.playerId ? 'text-amber-200' : 'text-amber-500'" />
                    <span class="break-words">{{ msg.content }}</span>
                  </div>
                  <div v-else class="break-words">{{ msg.content }}</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Inline Error Tip -->
        <div
          v-if="localError"
          class="px-3.5 py-1.5 bg-rose-50 dark:bg-rose-950/50 border-t border-rose-200 dark:border-rose-800/60 text-[11px] text-rose-600 dark:text-rose-300 font-medium shrink-0"
        >
          {{ localError }}
        </div>

        <!-- Persistent Bottom Text Input Bar -->
        <form
          class="p-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex items-center gap-2 shrink-0"
          @submit.prevent="submitText"
        >
          <input
            v-model="draftText"
            data-chat-input
            type="text"
            maxlength="80"
            placeholder="输入聊天消息..."
            class="flex-1 min-w-0 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 transition"
          />
          <button
            type="submit"
            data-chat-send
            aria-label="发送消息"
            :disabled="!draftText.trim() || sending"
            class="px-3.5 py-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-105 disabled:opacity-45 text-white text-xs font-bold shadow-sm flex items-center gap-1 shrink-0 transition active:scale-95"
          >
            <Send class="w-3.5 h-3.5" />
            <span>发送</span>
          </button>
        </form>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { MessageCircle, Send, Sparkles, X } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import { CHAT_EMOJIS, getQuickPhrasesForGame } from '@/core/chat/presets';
import { useAppStore } from '@/stores/app';
import { useRoomStore } from '@/stores/room';
import { useBackHandler } from '@/utils/backButton';

const props = withDefaults(
  defineProps<{
    variant?: 'dark-table' | 'light-table' | 'flight' | 'room';
    compact?: boolean;
  }>(),
  {
    variant: 'dark-table',
    compact: false
  }
);

const appStore = useAppStore();
const roomStore = useRoomStore();

const open = ref(false);
const activeTab = ref<'emoji' | 'quick' | 'history'>('emoji');
const draftText = ref('');
const sending = ref(false);
const localError = ref('');
const bodyRef = ref<HTMLElement | null>(null);
const historyListRef = ref<HTMLElement | null>(null);

const quickPhrases = computed(() => getQuickPhrasesForGame(roomStore.room?.gameId));

const triggerClass = computed(() => {
  switch (props.variant) {
    case 'room':
      return 'px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-emerald-400 shadow-sm';
    case 'light-table':
      return 'w-9 h-9 rounded-xl bg-white/65 border border-amber-900/15 backdrop-blur-md text-current';
    case 'flight':
      return 'p-2 rounded-full bg-white/70 text-[#226493] hover:bg-white/90';
    case 'dark-table':
    default:
      return props.compact
        ? 'p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white'
        : 'p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white';
  }
});

const iconClass = computed(() => {
  if (props.variant === 'flight') return 'w-5 h-5';
  if (props.variant === 'light-table' || props.variant === 'room') return 'w-4 h-4';
  return 'w-3.5 h-3.5';
});

function emojiLabel(id?: string): string {
  if (!id) return '';
  return CHAT_EMOJIS.find((e) => e.id === id)?.label ?? '';
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function scrollHistoryToBottom() {
  void nextTick(() => {
    if (bodyRef.value && activeTab.value === 'history') {
      bodyRef.value.scrollTop = bodyRef.value.scrollHeight;
    }
  });
}

watch(
  () => roomStore.chatMessages.length,
  () => {
    if (open.value && activeTab.value === 'history') {
      scrollHistoryToBottom();
    }
  }
);

function openPanel() {
  localError.value = '';
  activeTab.value = roomStore.unreadChatCount > 0 ? 'history' : 'emoji';
  open.value = true;
  roomStore.setChatPanelOpen(true);
  if (activeTab.value === 'history') {
    scrollHistoryToBottom();
  }
}

function closePanel() {
  open.value = false;
  roomStore.setChatPanelOpen(false);
}

function switchToHistory() {
  activeTab.value = 'history';
  roomStore.markChatRead();
  scrollHistoryToBottom();
}

async function sendEmoji(emojiId: string, emoji: string) {
  if (sending.value) return;
  sending.value = true;
  localError.value = '';
  try {
    await roomStore.sendChatMessage({ kind: 'emoji', content: emoji, emojiId });
    closePanel();
  } catch (err) {
    localError.value = err instanceof Error ? err.message : '发送失败，请稍候重试';
  } finally {
    sending.value = false;
  }
}

async function sendQuickPhrase(phraseId: string, text: string) {
  if (sending.value) return;
  sending.value = true;
  localError.value = '';
  try {
    await roomStore.sendChatMessage({ kind: 'quick', content: text, phraseId });
    closePanel();
  } catch (err) {
    localError.value = err instanceof Error ? err.message : '发送失败，请稍候重试';
  } finally {
    sending.value = false;
  }
}

async function submitText() {
  const content = draftText.value.trim();
  if (!content || sending.value) return;
  sending.value = true;
  localError.value = '';
  try {
    await roomStore.sendChatMessage({ kind: 'text', content });
    draftText.value = '';
    activeTab.value = 'history';
    scrollHistoryToBottom();
  } catch (err) {
    localError.value = err instanceof Error ? err.message : '发送失败，请稍候重试';
  } finally {
    sending.value = false;
  }
}

useBackHandler(() => {
  if (!open.value) return false;
  closePanel();
  return true;
});

onBeforeUnmount(() => {
  if (open.value) {
    roomStore.setChatPanelOpen(false);
  }
});
</script>
