<template>
  <div
    v-if="view && room"
    class="uno-room fixed inset-0 text-white flex flex-col justify-between overflow-hidden safe-area-pad"
    :data-room-theme="tableTheme"
    :class="{ 'animate-bomb-shake': shakeActive }"
  >
    <!-- Dynamic Active Color Ambient Glow -->
    <div
      class="pointer-events-none absolute inset-0 transition-all duration-500"
      :style="{
        background: `radial-gradient(circle at 50% 44%, ${activeColorMeta.glow} 0%, transparent 56%)`
      }"
    />

    <!-- Compact Glassmorphic Top HUD -->
    <header class="uno-hud relative z-40 flex items-center justify-between px-2.5 sm:px-4 py-1.5 bg-black/30 backdrop-blur-md border-b border-white/10 text-xs shrink-0">
      <div class="flex items-center gap-1.5 sm:gap-2 min-w-0">
        <button
          type="button"
          class="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 flex items-center gap-1 transition"
          aria-label="退出对局"
          @click="dialog = 'leave'"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          <span class="hidden sm:inline">退出</span>
        </button>

        <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-black/30 border border-white/10 min-w-0">
          <span class="font-black tracking-wider text-amber-300">UNO</span>
          <span class="text-white/30">·</span>
          <span class="text-[11px] text-white/85 truncate">{{ ruleSummary }}</span>
        </div>
      </div>

      <div class="flex items-center gap-1.5 shrink-0">
        <span
          class="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold"
          :class="connectionBadgeClass"
        >
          {{ connectionText }}
        </span>
        <button
          type="button"
          class="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 transition"
          :aria-label="`切换牌桌皮肤（当前：${themeLabel}）`"
          :title="`牌桌皮肤：${themeLabel}`"
          @click="cycleTheme"
        >
          <Palette class="w-3.5 h-3.5" />
        </button>
        <GameChatControl variant="dark-table" compact />
        <BgmControl variant="dark-table" compact />
        <button
          type="button"
          class="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 transition"
          aria-label="音效开关"
          @click="toggleSfx"
        >
          <Volume2 v-if="appStore.settings.sfxEnabled" class="w-3.5 h-3.5" />
          <VolumeX v-else class="w-3.5 h-3.5 text-slate-400" />
        </button>
        <button
          type="button"
          class="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 transition"
          aria-label="玩法规则"
          @click="dialog = 'rules'"
        >
          <CircleHelp class="w-3.5 h-3.5" />
        </button>
      </div>
    </header>

    <!-- Main Table Area -->
    <main class="uno-main relative z-10 flex-1 flex flex-col justify-between px-2 sm:px-5 py-1.5 min-h-0">
      <!-- Top Opponents Row (2P: 1 top, 3P: 2 top, 4P: 1 top + left/right in middle) -->
      <div
        class="uno-top-row flex items-start justify-center gap-3 sm:gap-8 shrink-0"
        :class="view.playerCount === 3 ? 'justify-around sm:justify-center sm:gap-16' : ''"
      >
        <div
          v-for="(seat, idx) in topSeats"
          :key="seat"
          class="uno-opponent-card flex flex-col items-center gap-1"
          :class="roomStore.activeSeatBubbles[seat] ? 'relative z-30' : ''"
        >
          <div
            class="relative flex items-center gap-2 px-2.5 py-1.5 rounded-2xl border backdrop-blur-md transition-all duration-300"
            :class="
              view.currentTurn === seat && view.phase === 'PLAYING'
                ? 'bg-amber-500/20 border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.35)]'
                : 'bg-black/35 border-white/12'
            "
          >
            <SeatChatBubble
              :seat-index="seat"
              :placement="topSeats.length === 1 ? 'below' : idx === 0 ? 'below-start' : 'below-end'"
            />
            <AvatarBadge :avatar-id="seatMeta(seat).avatar" :size="26" />
            <div class="min-w-0">
              <div class="flex items-center gap-1">
                <span class="text-[11px] font-bold max-w-[78px] truncate">{{ seatMeta(seat).nickname }}</span>
                <span
                  v-if="view.cardCounts[seat] === 1 && view.unoCalled[seat]"
                  class="px-1.5 py-0.5 rounded-full bg-gradient-to-r from-red-500 to-amber-500 text-[9px] font-black tracking-wider shadow"
                >
                  UNO!
                </span>
              </div>
              <div class="flex items-center gap-1.5 mt-0.5">
                <div class="flex items-center">
                  <span
                    v-for="n in Math.min(6, view.cardCounts[seat])"
                    :key="n"
                    class="w-2.5 h-3.5 rounded-[2px] bg-gradient-to-br from-rose-600 to-slate-900 border border-white/70 shadow-sm"
                    :style="{ marginLeft: n === 1 ? '0px' : '-4px' }"
                  />
                </div>
                <span class="text-[10px] font-bold text-amber-200">{{ view.cardCounts[seat] }}张</span>
                <span v-if="!seatMeta(seat).online && !seatMeta(seat).isAi" class="text-[9px] text-rose-300">离线</span>
              </div>
            </div>
            <button
              v-if="view.canCatchUno && view.unoVulnerableSeat === seat"
              type="button"
              class="ml-1 px-2 py-1 rounded-xl bg-rose-600 hover:bg-rose-500 text-[10px] font-black shadow-lg animate-pulse"
              @click="catchUno(seat)"
            >
              举报 +2
            </button>
          </div>
          <span
            v-if="seatActionLabel(seat)"
            class="px-2 py-0.5 rounded-full bg-black/45 border border-white/10 text-[10px] text-slate-200 max-w-[150px] truncate"
          >
            {{ seatActionLabel(seat) }}
          </span>
        </div>
      </div>

      <!-- Middle Row: Left Opponent (4P) + Center Arena + Right Opponent (4P) -->
      <div class="flex-1 flex items-center justify-between gap-1 sm:gap-4 min-h-0 my-1">
        <!-- Left Seat (4P only) -->
        <div v-if="leftSeat !== null" class="uno-side-seat w-[78px] sm:w-[116px] shrink-0 flex flex-col items-center gap-1">
          <div
            class="relative w-full flex flex-col items-center p-1.5 sm:p-2 rounded-2xl border backdrop-blur-md transition-all duration-300"
            :class="[
              view.currentTurn === leftSeat && view.phase === 'PLAYING'
                ? 'bg-amber-500/20 border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.35)]'
                : 'bg-black/35 border-white/12',
              roomStore.activeSeatBubbles[leftSeat] ? 'z-30' : ''
            ]"
          >
            <SeatChatBubble :seat-index="leftSeat" placement="right" />
            <AvatarBadge :avatar-id="seatMeta(leftSeat).avatar" :size="26" />
            <div class="text-[11px] font-bold truncate max-w-full mt-1">{{ seatMeta(leftSeat).nickname }}</div>
            <div class="flex items-center gap-1 mt-0.5">
              <div class="hidden sm:flex items-center">
                <span
                  v-for="n in Math.min(5, view.cardCounts[leftSeat])"
                  :key="n"
                  class="w-2 h-3 rounded-[2px] bg-gradient-to-br from-rose-600 to-slate-900 border border-white/70"
                  :style="{ marginLeft: n === 1 ? '0px' : '-4px' }"
                />
              </div>
              <span class="text-[10px] font-bold text-amber-200">{{ view.cardCounts[leftSeat] }}张</span>
            </div>
            <span
              v-if="view.cardCounts[leftSeat] === 1 && view.unoCalled[leftSeat]"
              class="mt-1 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-red-500 to-amber-500 text-[9px] font-black"
            >
              UNO!
            </span>
            <button
              v-if="view.canCatchUno && view.unoVulnerableSeat === leftSeat"
              type="button"
              class="mt-1 px-2 py-0.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-[10px] font-black animate-pulse"
              @click="catchUno(leftSeat)"
            >
              举报 +2
            </button>
          </div>
          <span
            v-if="seatActionLabel(leftSeat)"
            class="px-1.5 py-0.5 rounded-full bg-black/45 text-[9px] text-slate-200 max-w-full truncate"
          >
            {{ seatActionLabel(leftSeat) }}
          </span>
        </div>

        <!-- Center Arena: Rotating Direction Ring + Draw Pile + Discard Pile -->
        <div
          data-uno-arena
          class="relative flex-1 flex flex-col items-center justify-center min-h-0 h-full"
        >
          <!-- Active Color & Direction Pill -->
          <div
            data-uno-color
            class="mb-2 sm:mb-3 flex items-center gap-2 px-3 py-1 rounded-full bg-black/40 backdrop-blur-md border border-white/15 shadow-lg text-[11px] font-bold"
          >
            <span
              class="w-3 h-3 rounded-full ring-2 ring-white/80 shadow"
              :style="{ backgroundColor: activeColorMeta.hex }"
            />
            <span>当前颜色：{{ activeColorMeta.label }}</span>
            <span class="text-white/35">|</span>
            <span class="flex items-center gap-1 text-amber-200">
              <RotateCw v-if="view.direction === 1" class="w-3.5 h-3.5" />
              <RotateCcw v-else class="w-3.5 h-3.5" />
              {{ view.direction === 1 ? '顺时针' : '逆时针' }}
            </span>
          </div>

          <!-- Center Stage with Rotating Orbit Ring -->
          <div class="relative flex items-center justify-center gap-4 sm:gap-8 px-6 py-3 sm:px-10 sm:py-5">
            <!-- SVG Dynamic Direction Ring -->
            <svg
              viewBox="0 0 260 150"
              class="pointer-events-none absolute inset-0 w-full h-full opacity-70"
              aria-hidden="true"
            >
              <g :class="view.direction === 1 ? 'uno-orbit-cw' : 'uno-orbit-ccw'">
                <ellipse
                  cx="130"
                  cy="75"
                  rx="118"
                  ry="64"
                  fill="none"
                  :stroke="activeColorMeta.ring"
                  stroke-width="2"
                  stroke-dasharray="10 8"
                />
              </g>
            </svg>

            <!-- 3D Stacked Draw Pile -->
            <button
              type="button"
              data-uno-draw-pile
              :disabled="!view.canDraw || sending"
              class="relative z-10 group focus:outline-none transition-transform duration-150"
              :class="
                view.canDraw
                  ? 'cursor-pointer hover:-translate-y-1 active:scale-95'
                  : 'cursor-default opacity-90'
              "
              @click="handleDrawClick"
            >
              <!-- Stack Layers -->
              <div class="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-2xl bg-slate-950/70 border border-white/20" />
              <div class="absolute inset-0 translate-x-0.5 translate-y-0.5 rounded-2xl bg-slate-900/90 border border-white/25" />
              <UnoCard
                face-down
                :size="arenaCardSize"
                :highlighted="view.canDraw && view.playableCardIds.length === 0"
              />
              <!-- Remaining Count Badge -->
              <span class="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-slate-950/90 border border-white/25 text-[10px] font-extrabold text-white shadow whitespace-nowrap">
                牌库 {{ view.drawPileCount }}
              </span>
              <!-- Draw Prompt Badge -->
              <span
                v-if="view.canDraw && (view.pendingDraw > 0 || view.playableCardIds.length === 0)"
                class="absolute -top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full text-[10px] font-black shadow-lg whitespace-nowrap animate-bounce"
                :class="view.pendingDraw > 0 ? 'bg-rose-600 text-white' : 'bg-amber-400 text-slate-950'"
              >
                {{ view.pendingDraw > 0 ? `受罚 +${view.pendingDraw}` : '点击摸牌' }}
              </span>
            </button>

            <!-- Fanned Discard Pile -->
            <div data-uno-discard-pile class="relative z-10 flex items-center justify-center">
              <div
                v-for="(card, idx) in underDiscards"
                :key="card.id"
                class="pointer-events-none absolute inset-0"
                :style="{ transform: `rotate(${discardRotation(idx)}deg) translate(${idx * 2 - 3}px, ${idx - 2}px)` }"
              >
                <UnoCard :card="card" :size="arenaCardSize" />
              </div>
              <div :key="view.discardTop.id" class="relative animate-pop-in">
                <UnoCard :card="view.discardTop" :size="arenaCardSize" />
              </div>
            </div>
          </div>

          <!-- Pending Stack Draw Warning -->
          <div
            v-if="view.pendingDraw > 0"
            class="mt-2 px-3 py-1 rounded-full bg-rose-600/90 border border-rose-300/60 text-[11px] font-black shadow-lg animate-pulse"
          >
            叠加惩罚 +{{ view.pendingDraw }}！可出 {{ view.pendingDrawKind === 'wild4' ? '+4' : '+2 / +4' }} 叠加或点牌库摸牌
          </div>
        </div>

        <!-- Right Seat (4P only) -->
        <div v-if="rightSeat !== null" class="uno-side-seat w-[78px] sm:w-[116px] shrink-0 flex flex-col items-center gap-1">
          <div
            class="relative w-full flex flex-col items-center p-1.5 sm:p-2 rounded-2xl border backdrop-blur-md transition-all duration-300"
            :class="[
              view.currentTurn === rightSeat && view.phase === 'PLAYING'
                ? 'bg-amber-500/20 border-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.35)]'
                : 'bg-black/35 border-white/12',
              roomStore.activeSeatBubbles[rightSeat] ? 'z-30' : ''
            ]"
          >
            <SeatChatBubble :seat-index="rightSeat" placement="left" />
            <AvatarBadge :avatar-id="seatMeta(rightSeat).avatar" :size="26" />
            <div class="text-[11px] font-bold truncate max-w-full mt-1">{{ seatMeta(rightSeat).nickname }}</div>
            <div class="flex items-center gap-1 mt-0.5">
              <div class="hidden sm:flex items-center">
                <span
                  v-for="n in Math.min(5, view.cardCounts[rightSeat])"
                  :key="n"
                  class="w-2 h-3 rounded-[2px] bg-gradient-to-br from-rose-600 to-slate-900 border border-white/70"
                  :style="{ marginLeft: n === 1 ? '0px' : '-4px' }"
                />
              </div>
              <span class="text-[10px] font-bold text-amber-200">{{ view.cardCounts[rightSeat] }}张</span>
            </div>
            <span
              v-if="view.cardCounts[rightSeat] === 1 && view.unoCalled[rightSeat]"
              class="mt-1 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-red-500 to-amber-500 text-[9px] font-black"
            >
              UNO!
            </span>
            <button
              v-if="view.canCatchUno && view.unoVulnerableSeat === rightSeat"
              type="button"
              class="mt-1 px-2 py-0.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-[10px] font-black animate-pulse"
              @click="catchUno(rightSeat)"
            >
              举报 +2
            </button>
          </div>
          <span
            v-if="seatActionLabel(rightSeat)"
            class="px-1.5 py-0.5 rounded-full bg-black/45 text-[9px] text-slate-200 max-w-full truncate"
          >
            {{ seatActionLabel(rightSeat) }}
          </span>
        </div>
      </div>

      <!-- Bottom Player Console + Fanned Hand -->
      <section
        class="uno-bottom-dock relative shrink-0 space-y-1.5 pt-1"
        :class="roomStore.activeSeatBubbles[mySeat] ? 'z-30' : ''"
      >
        <SeatChatBubble :seat-index="mySeat" placement="above" />
        <!-- Context Action Bar -->
        <div class="flex flex-wrap items-center justify-between gap-2 px-1">
          <!-- Left Status Pill -->
          <div class="flex items-center gap-2 min-w-0">
            <div
              class="flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold backdrop-blur-md transition"
              :class="
                isMyTurn
                  ? 'bg-amber-400 text-slate-950 border-amber-200 ring-2 ring-amber-300/75 shadow-lg shadow-amber-500/35'
                  : 'bg-black/40 text-slate-200 border-white/12'
              "
            >
              <span
                class="w-2 h-2 rounded-full"
                :class="isMyTurn ? 'bg-slate-950 animate-ping' : 'bg-slate-400'"
              />
              <span class="truncate">{{ turnStatusText }}</span>
            </div>

            <span
              v-if="view.myHand.length === 1 && view.unoCalled[mySeat]"
              class="px-2 py-0.5 rounded-full bg-gradient-to-r from-red-500 to-amber-500 text-[10px] font-black shadow"
            >
              已喊 UNO!
            </span>
          </div>

          <!-- Right Action Buttons -->
          <div class="flex items-center gap-1.5 flex-wrap justify-end">
            <!-- Drawn playable card decision -->
            <template v-if="view.canKeepDrawn && drawnCardObj">
              <button
                type="button"
                :disabled="sending"
                class="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shadow-lg transition"
                @click="tryPlayCard(drawnCardObj)"
              >
                打出刚摸之牌
              </button>
              <button
                type="button"
                :disabled="sending"
                class="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-xs font-bold transition"
                @click="sendAction({ type: 'KEEP_DRAWN' })"
              >
                保留过牌
              </button>
            </template>

            <!-- Draw button -->
            <button
              v-else-if="view.canDraw"
              type="button"
              :disabled="sending"
              class="px-3 py-1.5 rounded-xl text-xs font-black shadow-lg transition"
              :class="
                view.pendingDraw > 0
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : view.playableCardIds.length === 0
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                    : 'bg-white/15 hover:bg-white/25 border border-white/20 text-white'
              "
              @click="handleDrawClick"
            >
              {{ view.pendingDraw > 0 ? `受罚摸 ${view.pendingDraw} 张` : '摸一张' }}
            </button>

            <!-- UNO Call / Pre-Arm Button -->
            <button
              v-if="showUnoButton"
              type="button"
              :disabled="sending"
              class="px-3.5 py-1.5 rounded-xl text-xs font-black tracking-wider shadow-lg transition"
              :class="
                unoArmed || (view.myHand.length === 1 && !view.unoCalled[mySeat])
                  ? 'bg-gradient-to-r from-red-500 via-orange-500 to-amber-400 text-white ring-2 ring-amber-200 animate-pulse'
                  : 'bg-rose-600/90 hover:bg-rose-500 text-white border border-rose-300/40'
              "
              @click="handleUnoButton"
            >
              {{ unoArmed ? 'UNO 已就绪!' : 'UNO!' }}
            </button>

            <!-- Catch UNO Button -->
            <button
              v-if="view.canCatchUno"
              type="button"
              :disabled="sending"
              class="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black shadow-lg animate-bounce"
              @click="catchUno()"
            >
              抓忘喊 UNO (+2)
            </button>

            <!-- Sort & Trustee -->
            <button
              type="button"
              class="px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition"
              :class="autoSort ? 'bg-white/20 border-white/35 text-white' : 'bg-black/30 border-white/15 text-slate-300'"
              @click="autoSort = !autoSort"
            >
              {{ autoSort ? '已理牌' : '理牌' }}
            </button>
            <button
              type="button"
              class="px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition"
              :class="isTrustee ? 'bg-amber-500/30 border-amber-400 text-amber-200' : 'bg-black/30 border-white/15 text-slate-300'"
              @click="toggleTrustee"
            >
              {{ isTrustee ? '取消托管' : '托管' }}
            </button>
          </div>
        </div>

        <!-- Fanned Hand Tray -->
        <div
          data-uno-hand
          class="uno-hand-tray relative flex items-end justify-start sm:justify-center overflow-x-auto overflow-y-visible pt-4 pb-1.5 px-3 min-h-[106px] sm:min-h-[126px]"
        >
          <div class="flex items-end mx-auto">
            <div
              v-for="(card, idx) in displayedHand"
              :key="card.id"
              class="transition-all duration-200"
              :style="{
                marginLeft: idx === 0 ? '0px' : `${handOverlapPx}px`,
                transform: `rotate(${handTiltDeg(idx)}deg) translateY(${handArcOffsetPx(idx)}px)`,
                zIndex: idx + 1
              }"
            >
              <UnoCard
                :card="card"
                :size="handCardSize"
                interactive
                :playable="playableSet.has(card.id)"
                :dimmed="isMyTurn && !playableSet.has(card.id)"
                :highlighted="view.drawnPlayableCardId === card.id"
                :disabled="!playableSet.has(card.id) || sending"
                @click="tryPlayCard(card)"
              />
            </div>
          </div>
        </div>
      </section>
    </main>

    <TurnAlert
      :active="myActionTurn"
      title="轮到你了"
      :subtitle="turnStatusText"
      :accent="view.pendingDraw > 0 ? 'rose' : 'amber'"
      :trigger-key="turnAlertKey"
    />

    <!-- Center Floating Effect Banner -->
    <div
      v-if="effectBanner"
      role="status"
      aria-live="polite"
      class="pointer-events-none fixed inset-0 z-30 flex items-center justify-center"
    >
      <div
        class="px-6 py-3 rounded-3xl bg-slate-950/85 border-2 border-amber-300/70 text-white shadow-2xl text-center animate-pop-in"
      >
        <div class="text-xl sm:text-2xl font-black tracking-wider text-amber-300">
          {{ effectBanner.title }}
        </div>
        <div v-if="effectBanner.sub" class="text-xs text-slate-200 mt-0.5">
          {{ effectBanner.sub }}
        </div>
      </div>
    </div>

    <!-- Wild Color Picker Modal -->
    <WildColorPicker
      v-if="pendingWildCard"
      :card="pendingWildCard"
      :hand="view.myHand"
      @select="confirmWildColor"
      @cancel="pendingWildCard = null"
    />

    <!-- Rules Modal -->
    <div
      v-if="dialog === 'rules'"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <section class="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 p-5 shadow-2xl space-y-4 animate-pop-in">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-black">UNO 规则与牌桌设置</h2>
          <button type="button" class="text-xs text-orange-600 font-semibold underline" @click="cycleTheme">
            皮肤：{{ themeLabel }}
          </button>
        </div>
        <UnoRulesForm :model-value="rules" readonly />
        <button
          type="button"
          class="w-full py-2.5 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold"
          @click="dialog = null"
        >
          知道了
        </button>
      </section>
    </div>

    <!-- Leave Confirmation Modal -->
    <div
      v-if="dialog === 'leave'"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
    >
      <section class="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 p-5 shadow-2xl space-y-3 animate-pop-in">
        <h2 class="text-base font-black">{{ roomStore.isHost ? '退出并关闭房间？' : '退出当前对局？' }}</h2>
        <p class="text-xs text-slate-500 dark:text-slate-400">退出后将返回随聚游戏大厅。</p>
        <div class="flex gap-2.5 pt-1">
          <button
            type="button"
            class="flex-1 py-2.5 rounded-2xl bg-orange-600 text-white text-xs font-bold"
            @click="dialog = null"
          >
            继续游戏
          </button>
          <button
            type="button"
            class="flex-1 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold"
            @click="leaveGame"
          >
            确认退出
          </button>
        </div>
      </section>
    </div>

    <!-- Settlement Modal -->
    <UnoSettlementModal
      v-if="view.phase === 'GAME_OVER' && settlement"
      :settlement="settlement"
      :seats="room.seats"
      :my-seat="mySeat"
      :is-host="roomStore.isHost"
      :restarting="restarting"
      @restart="restartGame"
      @leave="leaveGame"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, CircleHelp, Palette, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import BgmControl from '@/components/BgmControl.vue';
import GameChatControl from '@/components/GameChatControl.vue';
import SeatChatBubble from '@/components/SeatChatBubble.vue';
import TurnAlert from '@/components/TurnAlert.vue';
import { useAppStore } from '@/stores/app';
import { useRoomStore } from '@/stores/room';
import { soundEngine } from '@/utils/sound';
import UnoCard from '../components/UnoCard.vue';
import UnoRulesForm from '../components/UnoRulesForm.vue';
import UnoSettlementModal from '../components/UnoSettlementModal.vue';
import WildColorPicker from '../components/WildColorPicker.vue';
import { formatColorLabel, sortUnoHand } from '../engine/deck';
import { normalizeUnoConfig, UNO_COLOR_META } from '../rules/config';
import type { UnoAction, UnoCard as UnoCardModel, UnoColor, UnoPlayerView, UnoSettlement } from '../types';

type TableTheme = 'velvet' | 'emerald' | 'sunset';

const THEME_LABELS: Record<TableTheme, string> = {
  velvet: '星夜霓虹',
  emerald: '经典绿绒',
  sunset: '暖棕酒廊'
};

const THEME_ORDER: TableTheme[] = ['velvet', 'emerald', 'sunset'];

const router = useRouter();
const appStore = useAppStore();
const roomStore = useRoomStore();

const room = computed(() => roomStore.room);
const view = computed(() => roomStore.gameView as UnoPlayerView | null);
const mySeat = computed(() => view.value?.mySeat ?? roomStore.mySeat ?? 0);
const rules = computed(() => normalizeUnoConfig(room.value?.config));
const settlement = computed(() => roomStore.settlement as UnoSettlement | null);

const tableTheme = ref<TableTheme>('velvet');
const themeLabel = computed(() => THEME_LABELS[tableTheme.value]);
const autoSort = ref(true);
const unoArmed = ref(false);
const pendingWildCard = ref<UnoCardModel | null>(null);
const dialog = ref<'rules' | 'leave' | null>(null);
const sending = ref(false);
const restarting = ref(false);
const shakeActive = ref(false);
const effectBanner = ref<{ title: string; sub?: string } | null>(null);
const viewportHeight = ref(typeof window !== 'undefined' ? window.innerHeight : 800);

let effectTimer: ReturnType<typeof setTimeout> | null = null;
let lastHandledSerial = 0;
let recordedMatchKey = '';

function updateViewportHeight() {
  if (typeof window !== 'undefined') {
    viewportHeight.value = window.innerHeight;
  }
}

onMounted(() => {
  window.addEventListener('resize', updateViewportHeight);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateViewportHeight);
  if (effectTimer) clearTimeout(effectTimer);
});

const isCompactLandscape = computed(() => viewportHeight.value <= 480);
const arenaCardSize = computed<'sm' | 'md' | 'lg'>(() => (isCompactLandscape.value ? 'sm' : 'lg'));
const handCardSize = computed<'sm' | 'md'>(() => (isCompactLandscape.value ? 'sm' : 'md'));

const activeColorMeta = computed(() => UNO_COLOR_META[view.value?.activeColor ?? 'red']);

const ruleSummary = computed(() => {
  const parts = [`${rules.value.playerCount}人`];
  if (rules.value.stackDrawCards) parts.push('叠加');
  if (rules.value.drawUntilPlayable) parts.push('连摸');
  return parts.join(' · ');
});

const connectionText = computed(() => {
  if (roomStore.hostNetworkMode === 'solo') return '单人练习';
  if (roomStore.connectionState === 'connected') return '联机在线';
  return '重连中...';
});

const connectionBadgeClass = computed(() =>
  roomStore.hostNetworkMode === 'solo' || roomStore.connectionState === 'connected'
    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
    : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
);

const topSeats = computed(() => {
  const v = view.value;
  if (!v) return [];
  const n = v.playerCount;
  if (n === 2) return [(mySeat.value + 1) % 2];
  if (n === 3) return [(mySeat.value + 1) % 3, (mySeat.value + 2) % 3];
  return [(mySeat.value + 2) % 4];
});

const leftSeat = computed(() => {
  const v = view.value;
  if (!v || v.playerCount !== 4) return null;
  return (mySeat.value + 1) % 4;
});

const rightSeat = computed(() => {
  const v = view.value;
  if (!v || v.playerCount !== 4) return null;
  return (mySeat.value + 3) % 4;
});

const underDiscards = computed(() => {
  const list = view.value?.recentDiscards ?? [];
  return list.slice(0, Math.max(0, list.length - 1));
});

const isMyTurn = computed(() => Boolean(view.value && view.value.phase === 'PLAYING' && view.value.currentTurn === mySeat.value));
const playableSet = computed(() => new Set(view.value?.playableCardIds ?? []));
const displayedHand = computed(() => {
  const hand = view.value?.myHand ?? [];
  return autoSort.value ? sortUnoHand(hand) : hand;
});

const drawnCardObj = computed(() => {
  const id = view.value?.drawnPlayableCardId;
  if (!id || !view.value) return null;
  return view.value.myHand.find((c) => c.id === id) ?? null;
});

const isTrustee = computed(() => Boolean(room.value?.seats[mySeat.value]?.isTrustee));
const myActionTurn = computed(() => isMyTurn.value && !isTrustee.value);
const turnAlertKey = computed(() => {
  const v = view.value;
  if (!v) return '';
  return `${v.currentTurn}-${v.canKeepDrawn}-${v.pendingDraw}-${v.discardTop.id}`;
});

const showUnoButton = computed(() => {
  const v = view.value;
  if (!v || v.phase !== 'PLAYING') return false;
  if (v.canCallUno) return true;
  return isMyTurn.value && v.myHand.length === 2 && v.playableCardIds.length > 0;
});

const turnStatusText = computed(() => {
  const v = view.value;
  if (!v) return '';
  if (v.phase === 'GAME_OVER') return '本局已结束';
  if (isMyTurn.value) {
    if (v.canKeepDrawn) return '刚摸到可出之牌，请选择打出或保留';
    if (v.pendingDraw > 0) return `轮到你 · 应对 +${v.pendingDraw} 惩罚`;
    return v.playableCardIds.length > 0 ? '轮到你出牌' : '无牌可出 · 请点击摸牌';
  }
  return `等待 ${seatMeta(v.currentTurn).nickname} 行动`;
});

const handOverlapPx = computed(() => {
  const len = displayedHand.value.length;
  if (isCompactLandscape.value) {
    if (len >= 12) return -22;
    if (len >= 8) return -16;
    return -8;
  }
  if (len >= 13) return -26;
  if (len >= 9) return -18;
  if (len >= 6) return -10;
  return 4;
});

function handTiltDeg(index: number): number {
  const len = displayedHand.value.length;
  if (isCompactLandscape.value || len <= 3 || len > 11) return 0;
  const mid = (len - 1) / 2;
  return (index - mid) * 1.6;
}

function handArcOffsetPx(index: number): number {
  const len = displayedHand.value.length;
  if (isCompactLandscape.value || len <= 3 || len > 11) return 0;
  const mid = (len - 1) / 2;
  const dist = Math.abs(index - mid);
  return Math.round(dist * dist * 0.45);
}

function discardRotation(idx: number): number {
  const angles = [-14, 9, -6];
  return angles[idx % angles.length];
}

function seatMeta(seatIndex: number) {
  return (
    room.value?.seats[seatIndex] ?? {
      seatIndex,
      playerId: null,
      nickname: `${seatIndex + 1} 号位`,
      avatar: 'av1',
      isAi: false,
      isHost: false,
      ready: false,
      online: true,
      isTrustee: false
    }
  );
}

function seatActionLabel(seatIndex: number): string {
  const act = view.value?.lastAction;
  if (!act || act.seatIndex !== seatIndex) return '';
  return act.text;
}

function cycleTheme() {
  const idx = THEME_ORDER.indexOf(tableTheme.value);
  tableTheme.value = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
}

async function toggleSfx() {
  await appStore.updateSettings({ sfxEnabled: !appStore.settings.sfxEnabled });
}

function showEffect(title: string, sub?: string, withShake = false) {
  effectBanner.value = { title, sub };
  if (withShake) {
    shakeActive.value = false;
    requestAnimationFrame(() => {
      shakeActive.value = true;
    });
    setTimeout(() => {
      shakeActive.value = false;
    }, 450);
  }
  if (effectTimer) clearTimeout(effectTimer);
  effectTimer = setTimeout(() => {
    effectBanner.value = null;
  }, 1500);
}

watch(
  () => view.value?.lastAction?.serial,
  (serial) => {
    const act = view.value?.lastAction;
    if (!serial || !act || serial <= lastHandledSerial) return;
    lastHandledSerial = serial;

    if (act.kind === 'UNO') {
      soundEngine.playUnoCall();
      showEffect('UNO!', `${seatMeta(act.seatIndex).nickname} 仅剩 1 张牌`);
      return;
    }

    if (act.kind === 'CATCH_UNO') {
      soundEngine.playPenalty();
      showEffect('举报成功！+2', `${seatMeta(act.targetSeat ?? 0).nickname} 忘喊 UNO 罚摸 2 张`, true);
      return;
    }

    if (act.kind === 'PLAY' && act.card) {
      if (act.card.value === 'draw2' || act.card.value === 'wild4') {
        soundEngine.playPenalty();
        showEffect(
          act.card.value === 'wild4' ? '+4 万能重击!' : '+2 叠加惩罚!',
          act.chosenColor ? `变色为${formatColorLabel(act.chosenColor)}` : undefined,
          true
        );
      } else if (act.card.value === 'reverse') {
        soundEngine.playReverse();
        showEffect('方向反转 ⇄', view.value?.playerCount === 2 ? '二人局视同跳过！' : undefined);
      } else if (act.card.value === 'skip') {
        soundEngine.playCardSnap();
        showEffect('跳过 ⊘', act.skippedSeat !== undefined ? `${seatMeta(act.skippedSeat).nickname} 暂停一轮` : undefined);
      } else if (act.card.value === 'wild') {
        soundEngine.playColorChange();
        if (act.chosenColor) {
          showEffect(`变色 → ${formatColorLabel(act.chosenColor)}`);
        }
      } else {
        soundEngine.playCardSnap();
      }
      return;
    }

    if (act.kind === 'DRAW') {
      soundEngine.playDeal();
    }
  }
);

watch(
  () => [view.value?.phase, view.value?.myHand.length] as const,
  ([phase, handLen]) => {
    if (phase !== 'PLAYING' || (handLen ?? 0) !== 2) {
      unoArmed.value = false;
    }
  }
);

watch(
  () => [view.value?.phase, settlement.value?.winnerSeat] as const,
  ([phase, winnerSeat]) => {
    if (phase !== 'GAME_OVER' || !settlement.value || !room.value) return;
    const key = `${room.value.roomId}_${view.value?.turnCount}_${winnerSeat}`;
    if (recordedMatchKey === key) return;
    recordedMatchKey = key;

    soundEngine.playWin();
    const myResult = winnerSeat === mySeat.value ? 'win' : 'lose';
    void appStore.recordMatch(
      {
        id: `uno_${room.value.roomId}_${Date.now()}`,
        gameId: 'uno',
        gameName: 'UNO',
        roomId: room.value.roomId,
        timestamp: Date.now(),
        durationMs: settlement.value.durationMs,
        players: room.value.seats.slice(0, view.value?.playerCount ?? 4).map((s, idx) => ({
          playerId: s.playerId ?? `seat_${idx}`,
          nickname: s.nickname,
          seat: idx,
          isAi: s.isAi,
          rank: settlement.value!.rankings.find((r) => r.seatIndex === idx)?.rank ?? idx + 1
        })),
        winnerSummary: settlement.value.summary,
        myResult
      },
      { isFirstPlace: myResult === 'win' }
    );
  }
);

async function sendAction(action: UnoAction) {
  if (!roomStore.client || sending.value) return;
  sending.value = true;
  try {
    await roomStore.client.sendRequest('GAME_ACTION', action);
  } catch (err) {
    soundEngine.playError();
    roomStore.errorMessage = err instanceof Error ? err.message : '操作失败';
  } finally {
    sending.value = false;
  }
}

function tryPlayCard(card: UnoCardModel) {
  if (!playableSet.value.has(card.id) || sending.value) return;
  soundEngine.playSelect();
  if (card.color === 'wild') {
    pendingWildCard.value = card;
    return;
  }
  const shouldCallUno = unoArmed.value || (view.value?.myHand.length === 2 && unoArmed.value);
  unoArmed.value = false;
  void sendAction({
    type: 'PLAY_CARD',
    cardId: card.id,
    callUno: shouldCallUno
  });
}

function confirmWildColor(color: UnoColor) {
  const card = pendingWildCard.value;
  if (!card) return;
  pendingWildCard.value = null;
  const shouldCallUno = unoArmed.value;
  unoArmed.value = false;
  void sendAction({
    type: 'PLAY_CARD',
    cardId: card.id,
    chosenColor: color,
    callUno: shouldCallUno
  });
}

function handleDrawClick() {
  if (!view.value?.canDraw || sending.value) return;
  void sendAction({ type: 'DRAW_CARD' });
}

function handleUnoButton() {
  const v = view.value;
  if (!v) return;
  if (v.myHand.length === 1 && !v.unoCalled[mySeat.value]) {
    void sendAction({ type: 'CALL_UNO' });
    return;
  }
  if (v.myHand.length === 2) {
    unoArmed.value = !unoArmed.value;
    if (unoArmed.value) {
      soundEngine.playUnoCall();
    }
  }
}

function catchUno(targetSeat?: number) {
  if (!view.value?.canCatchUno || sending.value) return;
  void sendAction({ type: 'CATCH_UNO', targetSeat });
}

function toggleTrustee() {
  void sendAction({ type: 'TOGGLE_TRUSTEE', enabled: !isTrustee.value });
}

async function restartGame() {
  if (!roomStore.client || restarting.value) return;
  restarting.value = true;
  try {
    recordedMatchKey = '';
    lastHandledSerial = 0;
    await roomStore.client.sendRequest('START_GAME', { autoFillAi: false });
  } catch (err) {
    roomStore.errorMessage = err instanceof Error ? err.message : '无法开始新一局';
  } finally {
    restarting.value = false;
  }
}

async function leaveGame() {
  const shouldRelease = roomStore.isHost && roomStore.localServicesStarted;
  await roomStore.leaveRoomCleanup(shouldRelease);
  await router.replace('/');
}
</script>

<style scoped>
.uno-room {
  background: radial-gradient(circle at 50% 35%, #232046 0%, #141229 52%, #090814 100%);
  transition: background 0.4s ease;
}

.uno-room[data-room-theme='emerald'] {
  background: radial-gradient(circle at 50% 38%, #1b5a42 0%, #0f3929 56%, #071e15 100%);
}

.uno-room[data-room-theme='sunset'] {
  background: radial-gradient(circle at 50% 38%, #5b281c 0%, #351610 56%, #1a0b08 100%);
}

.uno-orbit-cw {
  transform-origin: 130px 75px;
  animation: unoOrbitCw 24s linear infinite;
}

.uno-orbit-ccw {
  transform-origin: 130px 75px;
  animation: unoOrbitCcw 24s linear infinite;
}

@keyframes unoOrbitCw {
  from {
    stroke-dashoffset: 0;
  }
  to {
    stroke-dashoffset: -180;
  }
}

@keyframes unoOrbitCcw {
  from {
    stroke-dashoffset: 0;
  }
  to {
    stroke-dashoffset: 180;
  }
}

.uno-hand-tray {
  scrollbar-width: none;
}

.uno-hand-tray::-webkit-scrollbar {
  display: none;
}

@media (max-height: 480px) {
  .uno-hud {
    padding-top: 2px;
    padding-bottom: 2px;
  }

  .uno-main {
    padding-top: 2px;
    padding-bottom: 2px;
  }

  .uno-hand-tray {
    min-height: 82px;
    padding-top: 10px;
    padding-bottom: 2px;
  }
}
</style>
