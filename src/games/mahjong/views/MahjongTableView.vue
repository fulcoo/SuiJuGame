<template>
  <div
    class="fixed inset-0 text-white flex flex-col justify-between overflow-hidden transition-colors duration-300"
    :class="[themeBgClass, isCssLandscape ? (cssRotateDeg === 90 ? 'mahjong-css-landscape-cw' : 'mahjong-css-landscape-ccw') : 'safe-area-pad']"
    :style="rootStageStyle"
    :data-table-theme="tableTheme"
    :data-css-landscape="isCssLandscape ? 'true' : undefined"
  >
    <!-- Portrait Orientation Guard (Blocks portrait play) -->
    <div
      v-if="showPortraitGuard"
      data-mahjong-portrait-guard
      class="fixed inset-0 z-[60] flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-emerald-950 via-slate-950 to-emerald-950"
    >
      <div class="w-full max-w-xs rounded-3xl border border-amber-400/40 bg-black/50 backdrop-blur-md p-6 shadow-2xl space-y-4 animate-pop-in">
        <!-- Animated Rotate Phone SVG -->
        <div class="mx-auto w-20 h-20 rounded-2xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center">
          <svg viewBox="0 0 64 64" class="w-12 h-12 text-amber-300 animate-rotate-hint">
            <rect
              x="20"
              y="10"
              width="24"
              height="44"
              rx="4"
              fill="none"
              stroke="currentColor"
              stroke-width="2.6"
            />
            <circle cx="32" cy="48" r="2" fill="currentColor" />
            <path
              d="M11 26 A 22 22 0 0 1 28 10"
              fill="none"
              stroke="#34d399"
              stroke-width="2.4"
              stroke-linecap="round"
            />
            <polygon points="10,29 7,22 14,23" fill="#34d399" />
          </svg>
        </div>

        <div class="space-y-1.5">
          <h2 class="text-lg font-black text-amber-200 tracking-wide">请横屏游玩红中麻将</h2>
          <p class="text-xs text-emerald-100/80 leading-relaxed">
            横屏视野更佳，请横握手机或直接进入。
          </p>
        </div>

        <div class="space-y-2 pt-1">
          <button
            type="button"
            class="w-full py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-black shadow-lg active:scale-95 transition"
            @click="tryForceLandscape"
          >
            横屏进入
          </button>
          <button
            type="button"
            class="w-full py-2 rounded-2xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 transition"
            @click="confirmExitDirect"
          >
            退出并返回大厅
          </button>
        </div>
      </div>
    </div>

    <!-- Landscape Table UI -->
    <template v-else>
      <!-- Ultra-Compact Top HUD -->
      <header class="flex items-center justify-between px-2.5 py-1 bg-black/35 border-b border-amber-400/20 text-[11px] z-40 shrink-0">
        <div class="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            class="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 flex items-center gap-1 shrink-0"
            @click="requestExit"
          >
            <ArrowLeft class="w-3.5 h-3.5" />
            <span>退出</span>
          </button>

          <div class="flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-black/40 border border-amber-400/30 truncate">
            <span class="text-amber-300 font-bold">第{{ view.roundNumber }}/{{ view.totalRounds }}局</span>
            <span class="text-white/25">|</span>
            <span class="text-emerald-200 font-semibold">余 {{ view.wallRemaining }} 张</span>
            <span class="text-white/25">|</span>
            <span class="text-amber-200/90">
              {{ view.birdCount === 0 ? '不抓鸟' : `抓${view.birdCount}鸟(${config.birdScore}分)` }}
            </span>
            <span class="hidden sm:inline text-white/25">|</span>
            <span class="hidden sm:inline text-slate-300">
              {{ config.maxMultiplier === 0 ? '不封顶' : `${config.maxMultiplier}倍封顶` }}
            </span>
          </div>
        </div>

        <div class="flex items-center gap-1 shrink-0">
          <span class="hidden md:inline px-2 py-0.5 rounded-full text-[10px] font-medium" :class="connectionBadgeClass">
            {{ connectionText }}
          </span>
          <button
            type="button"
            class="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 flex items-center gap-1"
            title="切换牌桌主题"
            @click="cycleTheme"
          >
            <Palette class="w-3.5 h-3.5 text-amber-300" />
            <span class="hidden sm:inline">{{ themeLabel }}</span>
          </button>
          <button
            type="button"
            class="px-2 py-0.5 rounded-lg text-[11px] font-medium transition"
            :class="view.trusteeSeats[mySeat] ? 'bg-amber-400 text-slate-950 font-bold' : 'bg-white/10 hover:bg-white/20'"
            @click="toggleTrustee"
          >
            {{ view.trusteeSeats[mySeat] ? '托管中' : '托管' }}
          </button>
          <button
            type="button"
            class="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 flex items-center gap-1"
            title="战绩明细"
            @click="showStatsModal = true"
          >
            <BarChart3 class="w-3.5 h-3.5 text-amber-300" />
            <span class="hidden sm:inline">战绩</span>
          </button>
          <button
            v-if="isCssLandscape"
            type="button"
            class="px-2 py-0.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/40 flex items-center gap-1 text-amber-200"
            title="翻转横屏方向"
            @click="flipCssLandscape"
          >
            <RotateCw class="w-3.5 h-3.5" />
            <span class="hidden sm:inline">翻转</span>
          </button>
          <GameChatControl variant="dark-table" compact />
          <BgmControl variant="dark-table" compact />
          <button
            type="button"
            class="p-1 rounded-lg bg-white/10 hover:bg-white/20"
            title="音效开关"
            @click="toggleSfx"
          >
            <Volume2 v-if="appStore.settings.sfxEnabled" class="w-3.5 h-3.5" />
            <VolumeX v-else class="w-3.5 h-3.5 text-slate-400" />
          </button>
          <button
            type="button"
            class="p-1 rounded-lg bg-white/10 hover:bg-white/20"
            title="房间规则"
            @click="showRulesModal = true"
          >
            <Info class="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <!-- Main Landscape 4-Seat Table -->
      <main
        data-mahjong-table
        class="relative flex-1 flex flex-col justify-between px-2.5 sm:px-4 py-1 min-h-0"
      >
        <!-- Subtle inner gold rail frame -->
        <div class="pointer-events-none absolute inset-1.5 sm:inset-2.5 rounded-3xl border border-amber-400/15" />

        <!-- TOP SEAT (Opposite) -->
        <section
          class="relative flex items-center justify-center gap-2 sm:gap-3 shrink-0 pt-0.5"
          :class="roomStore.activeSeatBubbles[topSeat] ? 'z-30' : 'z-10'"
        >
          <div
            class="relative flex items-center gap-1.5 px-2 py-0.5 rounded-xl border backdrop-blur-sm transition"
            :class="seatCardClass(topSeat)"
          >
            <SeatChatBubble :seat-index="topSeat" placement="below" />
            <AvatarBadge :avatar-id="seatInfo(topSeat).avatar" :size="20" />
            <div class="flex items-center gap-1 text-[10px]">
              <span class="px-1 rounded bg-white/10 text-emerald-200 font-bold">{{ windLabel(topSeat) }}</span>
              <span class="font-semibold max-w-[68px] truncate">{{ seatInfo(topSeat).nickname }}</span>
              <span v-if="view.dealer === topSeat" class="px-1 rounded bg-amber-400 text-slate-950 text-[9px] font-black">{{ config.enableDealerDouble ? '庄×2' : '庄' }}</span>
              <span class="font-mono font-bold text-amber-200">{{ view.cumulativeScores[topSeat] }}</span>
              <span class="text-emerald-200/80">{{ view.handCounts[topSeat] }}张</span>
            </div>
            <span v-if="gangPopups[topSeat]" class="gang-float-badge">{{ gangPopups[topSeat] }}</span>
          </div>

          <!-- Top Standing Face-down Tiles -->
          <div class="flex items-center gap-[1px]">
            <MahjongTile
              v-for="n in Math.min(view.handCounts[topSeat], 14)"
              :key="`top-back-${n}`"
              face-down
              size="xxs"
            />
          </div>

          <!-- Top Melds -->
          <div v-if="view.melds[topSeat].length > 0" class="flex items-center gap-1">
            <div
              v-for="(meld, idx) in view.melds[topSeat]"
              :key="idx"
              class="flex items-center gap-[1px] px-1 py-0.5 rounded-lg bg-black/35 border border-white/10"
            >
              <MahjongTile
                v-for="i in meldTileCount(meld)"
                :key="i"
                :tile="meld.faceDown ? undefined : meld.tiles[i - 1]"
                :face-down="meld.faceDown"
                variant="meld"
                size="xxs"
                :same-highlight="!meld.faceDown && isSameAsSelected(meld.tiles[i - 1]?.code)"
              />
            </div>
          </div>
        </section>

        <!-- MIDDLE ARENA: Left Seat + Center Rivers & Compass + Right Seat -->
        <section
          class="relative flex-1 grid grid-cols-[minmax(130px,1fr)_auto_minmax(130px,1fr)] items-center gap-2 sm:gap-4 min-h-0 my-0.5"
          :class="roomStore.activeSeatBubbles[leftSeat] || roomStore.activeSeatBubbles[rightSeat] ? 'z-30' : 'z-10'"
        >
          <!-- LEFT SEAT + LEFT RIVER -->
          <div class="flex items-center gap-1.5 sm:gap-2 min-w-0 h-full">
            <div
              class="relative w-[60px] sm:w-[74px] shrink-0 flex flex-col items-center p-1 rounded-xl border backdrop-blur-sm transition"
              :class="[seatCardClass(leftSeat), roomStore.activeSeatBubbles[leftSeat] ? 'z-30' : '']"
            >
              <SeatChatBubble :seat-index="leftSeat" placement="right" />
              <div class="relative">
                <AvatarBadge :avatar-id="seatInfo(leftSeat).avatar" :size="22" />
                <span
                  v-if="view.dealer === leftSeat"
                  class="absolute -top-1 -right-2 px-1 rounded bg-amber-400 text-slate-950 text-[8px] font-black leading-tight"
                >
                  {{ config.enableDealerDouble ? '庄×2' : '庄' }}
                </span>
              </div>
              <div class="text-[10px] font-semibold mt-0.5 truncate max-w-full">{{ seatInfo(leftSeat).nickname }}</div>
              <div class="text-[10px] font-mono font-bold text-amber-200">{{ view.cumulativeScores[leftSeat] }}</div>
              <div class="text-[9px] text-emerald-200/80">{{ windLabel(leftSeat) }} · {{ view.handCounts[leftSeat] }}张</div>
              <span v-if="gangPopups[leftSeat]" class="gang-float-badge">{{ gangPopups[leftSeat] }}</span>
            </div>

            <div class="flex flex-col justify-center gap-1 min-w-0 flex-1">
              <div v-if="view.melds[leftSeat].length > 0" class="flex flex-wrap gap-1">
                <div
                  v-for="(meld, idx) in view.melds[leftSeat]"
                  :key="idx"
                  class="flex items-center gap-[1px] px-1 py-0.5 rounded bg-black/30"
                >
                  <MahjongTile
                    v-for="i in meldTileCount(meld)"
                    :key="i"
                    :tile="meld.faceDown ? undefined : meld.tiles[i - 1]"
                    :face-down="meld.faceDown"
                    variant="meld"
                    size="xxs"
                    :same-highlight="!meld.faceDown && isSameAsSelected(meld.tiles[i - 1]?.code)"
                  />
                </div>
              </div>
              <div class="flex flex-wrap gap-0.5 max-h-[116px] overflow-hidden">
                <div v-for="t in view.discards[leftSeat]" :key="t.id" class="relative">
                  <MahjongTile
                    :tile="t"
                    variant="river"
                    size="xs"
                    :highlighted="isLastDiscardTile(leftSeat, t.id)"
                    :same-highlight="isSameAsSelected(t.code)"
                  />
                  <span v-if="isLastDiscardTile(leftSeat, t.id)" class="latest-discard-dot" />
                </div>
              </div>
            </div>
          </div>

          <!-- CENTER COLUMN: Top River + Carved Compass + My River -->
          <div class="flex flex-col items-center justify-between gap-1 h-full py-0.5 min-w-[200px] sm:min-w-[280px]">
            <!-- Top River -->
            <div class="flex flex-wrap justify-center gap-0.5 max-w-[260px] sm:max-w-[330px] min-h-[32px]">
              <div v-for="t in view.discards[topSeat]" :key="t.id" class="relative">
                <MahjongTile
                  :tile="t"
                  variant="river"
                  size="xs"
                  :highlighted="isLastDiscardTile(topSeat, t.id)"
                  :same-highlight="isSameAsSelected(t.code)"
                />
                <span v-if="isLastDiscardTile(topSeat, t.id)" class="latest-discard-dot" />
              </div>
            </div>

            <!-- Carved Compass + Spotlight -->
            <div class="flex items-center justify-center gap-2.5">
              <div class="relative w-[84px] h-[84px] sm:w-[98px] sm:h-[98px] rounded-2xl bg-gradient-to-br from-black/70 via-emerald-950/90 to-black/80 border-2 border-amber-400/45 shadow-2xl flex flex-col items-center justify-center">
                <span
                  class="absolute top-0.5 left-1/2 -translate-x-1/2 text-[9px] font-bold px-1.5 rounded"
                  :class="view.currentTurn === topSeat ? 'bg-amber-400 text-slate-950 animate-pulse' : 'text-emerald-300/50'"
                >
                  {{ windLabel(topSeat) }}
                </span>
                <span
                  class="absolute bottom-0.5 left-1/2 -translate-x-1/2 text-[9px] font-bold px-1.5 rounded"
                  :class="view.currentTurn === mySeat ? 'bg-amber-400 text-slate-950 animate-pulse' : 'text-emerald-300/50'"
                >
                  {{ windLabel(mySeat) }}
                </span>
                <span
                  class="absolute left-0.5 top-1/2 -translate-y-1/2 text-[9px] font-bold px-1 rounded"
                  :class="view.currentTurn === leftSeat ? 'bg-amber-400 text-slate-950 animate-pulse' : 'text-emerald-300/50'"
                >
                  {{ windLabel(leftSeat) }}
                </span>
                <span
                  class="absolute right-0.5 top-1/2 -translate-y-1/2 text-[9px] font-bold px-1 rounded"
                  :class="view.currentTurn === rightSeat ? 'bg-amber-400 text-slate-950 animate-pulse' : 'text-emerald-300/50'"
                >
                  {{ windLabel(rightSeat) }}
                </span>

                <div class="text-center">
                  <div class="text-[9px] text-amber-300/80 font-semibold leading-none">余牌</div>
                  <div class="text-lg sm:text-2xl font-black font-mono text-amber-200 leading-tight">
                    {{ view.wallRemaining }}
                  </div>
                  <div class="text-[9px] text-emerald-200/85 truncate max-w-[66px] leading-none">
                    {{ centerStatusText }}
                  </div>
                </div>
              </div>

              <!-- Active Target / Last Discard Spotlight -->
              <div
                v-if="spotlightTile"
                class="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-black/60 border border-amber-400/45 shadow-lg animate-pop-in"
              >
                <MahjongTile :tile="spotlightTile.tile" variant="river" size="sm" highlighted />
                <div class="text-[10px] leading-tight pr-0.5">
                  <div class="font-bold text-amber-200 max-w-[74px] truncate">{{ spotlightTile.label }}</div>
                  <div class="text-slate-200 font-semibold">{{ getTileName(spotlightTile.tile.code) }}</div>
                </div>
              </div>
            </div>

            <!-- My River -->
            <div class="flex flex-wrap justify-center gap-0.5 max-w-[260px] sm:max-w-[330px] min-h-[32px]">
              <div v-for="t in view.discards[mySeat]" :key="t.id" class="relative">
                <MahjongTile
                  :tile="t"
                  variant="river"
                  size="xs"
                  :highlighted="isLastDiscardTile(mySeat, t.id)"
                  :same-highlight="isSameAsSelected(t.code)"
                />
                <span v-if="isLastDiscardTile(mySeat, t.id)" class="latest-discard-dot" />
              </div>
            </div>
          </div>

          <!-- RIGHT SEAT + RIGHT RIVER -->
          <div class="flex items-center justify-end gap-1.5 sm:gap-2 min-w-0 h-full">
            <div class="flex flex-col items-end justify-center gap-1 min-w-0 flex-1">
              <div v-if="view.melds[rightSeat].length > 0" class="flex flex-wrap justify-end gap-1">
                <div
                  v-for="(meld, idx) in view.melds[rightSeat]"
                  :key="idx"
                  class="flex items-center gap-[1px] px-1 py-0.5 rounded bg-black/30"
                >
                  <MahjongTile
                    v-for="i in meldTileCount(meld)"
                    :key="i"
                    :tile="meld.faceDown ? undefined : meld.tiles[i - 1]"
                    :face-down="meld.faceDown"
                    variant="meld"
                    size="xxs"
                    :same-highlight="!meld.faceDown && isSameAsSelected(meld.tiles[i - 1]?.code)"
                  />
                </div>
              </div>
              <div class="flex flex-wrap justify-end gap-0.5 max-h-[116px] overflow-hidden">
                <div v-for="t in view.discards[rightSeat]" :key="t.id" class="relative">
                  <MahjongTile
                    :tile="t"
                    variant="river"
                    size="xs"
                    :highlighted="isLastDiscardTile(rightSeat, t.id)"
                    :same-highlight="isSameAsSelected(t.code)"
                  />
                  <span v-if="isLastDiscardTile(rightSeat, t.id)" class="latest-discard-dot" />
                </div>
              </div>
            </div>

            <div
              class="relative w-[60px] sm:w-[74px] shrink-0 flex flex-col items-center p-1 rounded-xl border backdrop-blur-sm transition"
              :class="[seatCardClass(rightSeat), roomStore.activeSeatBubbles[rightSeat] ? 'z-30' : '']"
            >
              <SeatChatBubble :seat-index="rightSeat" placement="left" />
              <div class="relative">
                <AvatarBadge :avatar-id="seatInfo(rightSeat).avatar" :size="22" />
                <span
                  v-if="view.dealer === rightSeat"
                  class="absolute -top-1 -right-2 px-1 rounded bg-amber-400 text-slate-950 text-[8px] font-black leading-tight"
                >
                  {{ config.enableDealerDouble ? '庄×2' : '庄' }}
                </span>
              </div>
              <div class="text-[10px] font-semibold mt-0.5 truncate max-w-full">{{ seatInfo(rightSeat).nickname }}</div>
              <div class="text-[10px] font-mono font-bold text-amber-200">{{ view.cumulativeScores[rightSeat] }}</div>
              <div class="text-[9px] text-emerald-200/80">{{ windLabel(rightSeat) }} · {{ view.handCounts[rightSeat] }}张</div>
              <span v-if="gangPopups[rightSeat]" class="gang-float-badge">{{ gangPopups[rightSeat] }}</span>
            </div>
          </div>
        </section>

        <!-- BOTTOM SELF ZONE -->
        <section
          class="relative flex flex-col items-center gap-1 shrink-0 pb-0.5"
          :class="roomStore.activeSeatBubbles[mySeat] ? 'z-30' : 'z-10'"
        >
          <!-- Floating Action & Ting Preview Layer -->
          <div class="flex flex-wrap items-center justify-center gap-2 min-h-[28px]">
            <!-- Persistent My Turn Indicator -->
            <span
              v-if="isMyActionTurn"
              class="px-2.5 py-0.5 rounded-full text-[10px] font-black shadow-lg animate-pulse shrink-0"
              :class="avail.canHu || avail.canQiangGangHu ? 'bg-rose-500 text-white border border-amber-200' : 'bg-amber-400 text-slate-950 border border-white/70'"
            >
              {{ myTurnChipText }}
            </span>
            <!-- Ting Preview Strip -->
            <div
              v-if="activeWaits.length > 0"
              class="flex items-center gap-1.5 px-2.5 py-1 rounded-2xl bg-black/80 border border-amber-400/55 shadow-xl max-w-[92%] overflow-x-auto animate-pop-in"
            >
              <span class="text-[10px] font-bold text-amber-300 shrink-0">
                {{ selectedTileWaits ? '打出可听：' : '听牌中：' }}
              </span>
              <div class="flex items-center gap-1 shrink-0">
                <div
                  v-for="w in activeWaits"
                  :key="w.code"
                  class="flex items-center gap-1 px-1 py-0.5 rounded-lg bg-white/10 border border-white/15"
                >
                  <MahjongTile :code="w.code" variant="river" size="xxs" :show-wild-badge="false" />
                  <div class="text-[9px] leading-tight">
                    <div class="font-bold text-amber-200">×{{ w.multiplier }}</div>
                    <div class="text-slate-300">剩{{ remainingTileCount(w.code) }}</div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Multi-Gang Picker -->
            <div
              v-if="showGangPicker && allGangOptions.length > 1"
              class="flex items-center gap-1.5 px-2.5 py-1 rounded-2xl bg-black/85 border border-amber-400/60 shadow-xl animate-pop-in"
            >
              <span class="text-[10px] font-bold text-amber-200">选杠：</span>
              <button
                v-for="opt in allGangOptions"
                :key="`${opt.kind}_${opt.code}`"
                type="button"
                class="flex items-center gap-1 px-2 py-0.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40"
                @click="executeGangOption(opt)"
              >
                <MahjongTile :code="opt.code" variant="meld" size="xxs" />
                <span class="text-[10px] font-bold text-amber-100">{{ opt.kind === 'an_gang' ? '暗杠' : '补杠' }}</span>
              </button>
              <button
                type="button"
                class="text-[10px] text-slate-400 hover:text-white px-1"
                @click="showGangPicker = false"
              >
                取消
              </button>
            </div>

            <!-- Golden Seal Action Buttons -->
            <div v-if="hasAnyActionButton" class="flex items-center gap-1.5">
              <button
                v-if="avail.canHu || avail.canQiangGangHu"
                type="button"
                class="px-4 py-1.5 rounded-2xl bg-gradient-to-r from-rose-500 via-red-500 to-amber-500 text-white text-xs sm:text-sm font-black shadow-xl shadow-rose-600/45 border border-amber-300 animate-pulse hover:brightness-110 active:scale-95 transition"
                @click="handleHu"
              >
                {{ avail.canQiangGangHu ? '抢杠胡' : '胡' }}
                <span v-if="activeHuPreview" class="ml-1 text-[10px] font-bold text-amber-100">
                  {{ activeHuPreview.tags[0] }} ×{{ activeHuPreview.finalMultiplier }}
                </span>
              </button>

              <button
                v-if="avail.canMingGang || allGangOptions.length > 0"
                type="button"
                class="px-3.5 py-1.5 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs sm:text-sm font-black shadow-lg hover:brightness-105 active:scale-95 transition"
                @click="handleGangClick"
              >
                {{ avail.canMingGang ? '明杠' : '杠' }}
              </button>

              <button
                v-if="avail.canPeng"
                type="button"
                class="px-3.5 py-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs sm:text-sm font-black shadow-lg border border-emerald-300/40 hover:brightness-105 active:scale-95 transition"
                @click="handlePeng"
              >
                碰
              </button>

              <button
                v-if="avail.canPass"
                type="button"
                class="px-3 py-1.5 rounded-2xl bg-slate-700/90 hover:bg-slate-600 text-slate-100 text-xs sm:text-sm font-bold border border-white/15 active:scale-95 transition"
                @click="handlePass"
              >
                过
              </button>

              <button
                v-if="avail.canDiscard && selectedTileId"
                type="button"
                class="px-3.5 py-1.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white text-xs sm:text-sm font-bold shadow-lg active:scale-95 transition"
                @click="discardSelected"
              >
                打出
              </button>
            </div>
          </div>

          <!-- My Badge + Melds + Hand Row -->
          <div class="w-full flex items-end justify-center gap-2 sm:gap-3 px-1">
            <!-- My Badge -->
            <div
              class="relative flex items-center gap-1.5 px-2.5 py-1 rounded-xl border shrink-0 transition"
              :class="[seatCardClass(mySeat), roomStore.activeSeatBubbles[mySeat] ? 'z-30' : '']"
            >
              <SeatChatBubble :seat-index="mySeat" placement="above-start" />
              <AvatarBadge :avatar-id="seatInfo(mySeat).avatar" :size="24" />
              <div class="leading-tight">
                <div class="text-[10px] font-bold flex items-center gap-1">
                  <span class="px-1 rounded bg-white/10 text-emerald-200">{{ windLabel(mySeat) }}</span>
                  <span class="max-w-[68px] truncate">{{ seatInfo(mySeat).nickname }}</span>
                  <span v-if="view.dealer === mySeat" class="px-1 rounded bg-amber-400 text-slate-950 text-[8px] font-black">{{ config.enableDealerDouble ? '庄×2' : '庄' }}</span>
                </div>
                <div class="text-[11px] font-mono font-bold text-amber-200">
                  {{ view.cumulativeScores[mySeat] }} 分
                  <span v-if="view.roundGangDeltas[mySeat] !== 0" class="text-[9px] text-emerald-300">
                    (杠{{ view.roundGangDeltas[mySeat] > 0 ? `+${view.roundGangDeltas[mySeat]}` : view.roundGangDeltas[mySeat] }})
                  </span>
                </div>
              </div>
              <span v-if="gangPopups[mySeat]" class="gang-float-badge">{{ gangPopups[mySeat] }}</span>
            </div>

            <!-- My Melds (My AnGang shows 2 backs + 2 faces for instant readability) -->
            <div v-if="view.melds[mySeat].length > 0" class="flex items-center gap-1 shrink-0">
              <div
                v-for="(meld, idx) in view.melds[mySeat]"
                :key="idx"
                class="flex items-center gap-[1px] px-1 py-0.5 rounded-xl bg-black/35 border border-amber-400/20"
              >
                <MahjongTile
                  v-for="(t, tIdx) in meld.tiles"
                  :key="t.id"
                  :tile="t"
                  :face-down="meld.type === 'an_gang' && (tIdx === 0 || tIdx === 3)"
                  variant="meld"
                  size="sm"
                  :same-highlight="!(meld.type === 'an_gang' && (tIdx === 0 || tIdx === 3)) && isSameAsSelected(t.code)"
                />
              </div>
            </div>

            <!-- My Hand + Separated Drawn Tile -->
            <div data-mahjong-hand class="flex items-end gap-[2px] sm:gap-1 shrink-0 pt-2.5">
              <MahjongTile
                v-for="t in mainHandTiles"
                :key="t.id"
                :tile="t"
                variant="hand"
                size="md"
                clickable
                :selected="selectedTileId === t.id"
                :ting-hint="avail.canDiscard && tingSuggestionMap.has(t.code)"
                @click="onTileClick(t)"
              />

              <div v-if="drawnTile" class="pl-2 sm:pl-3 flex items-end">
                <MahjongTile
                  :tile="drawnTile"
                  variant="hand"
                  size="md"
                  clickable
                  highlighted
                  is-new
                  :selected="selectedTileId === drawnTile.id"
                  :ting-hint="avail.canDiscard && tingSuggestionMap.has(drawnTile.code)"
                  @click="onTileClick(drawnTile)"
                />
              </div>
            </div>
          </div>
        </section>
      </main>
    </template>

    <!-- Turn Alert (inside rotated root container) -->
    <TurnAlert
      :active="isMyActionTurn"
      :title="turnAlertTitle"
      :subtitle="turnAlertSubtitle"
      :accent="turnAlertAccent"
      :trigger-key="turnAlertKey"
    />

    <!-- Center Event Stamp Banner -->
    <div
      v-if="tableBanner && !showPortraitGuard"
      role="status"
      class="pointer-events-none fixed inset-0 z-30 flex items-center justify-center p-4"
    >
      <div class="px-7 py-3.5 rounded-3xl bg-gradient-to-br from-black/85 to-emerald-950/90 border-2 border-amber-400/70 text-center shadow-2xl animate-pop-in">
        <div class="text-xl sm:text-2xl font-black text-amber-300 tracking-widest">{{ tableBanner.title }}</div>
        <div v-if="tableBanner.sub" class="text-xs text-emerald-100 mt-0.5">{{ tableBanner.sub }}</div>
      </div>
    </div>

    <!-- Exit Confirmation Modal (prevents accidental tap mid-game) -->
    <div
      v-if="showExitConfirm"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      @click.self="showExitConfirm = false"
    >
      <div class="w-full max-w-xs rounded-3xl bg-slate-900 border border-amber-400/35 p-4 text-white space-y-3 text-center">
        <h3 class="text-sm font-bold text-amber-200">确认退出对局？</h3>
        <p class="text-xs text-slate-300">当前牌局尚未结束，退出后将返回游戏大厅。</p>
        <div class="flex gap-2">
          <button
            type="button"
            class="flex-1 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-200"
            @click="showExitConfirm = false"
          >
            继续牌局
          </button>
          <button
            type="button"
            class="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white"
            @click="confirmExitDirect"
          >
            确认退出
          </button>
        </div>
      </div>
    </div>

    <!-- Round / Match Settlement Modal -->
    <MahjongSettlementModal
      v-if="!showPortraitGuard && view.lastRoundSettlement && (view.phase === 'ROUND_END' || view.phase === 'MATCH_END')"
      :settlement="view.lastRoundSettlement"
      :seats="seats"
      :my-seat="mySeat"
      :is-host="roomStore.isHost"
      :is-match-end="view.phase === 'MATCH_END'"
      @next-round="sendAction({ type: 'NEXT_ROUND' })"
      @exit="confirmExitDirect"
    />

    <!-- Stats & Round History Modal -->
    <div
      v-if="showStatsModal && !showPortraitGuard"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      @click.self="showStatsModal = false"
    >
      <div class="w-full max-w-lg rounded-3xl bg-slate-900 border border-amber-400/30 p-4 text-white space-y-3 max-h-[86%] overflow-y-auto">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-amber-200">本场实时战绩</h3>
          <button type="button" class="text-xs text-slate-400 hover:text-white" @click="showStatsModal = false">关闭</button>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <div
            v-for="s in [0, 1, 2, 3]"
            :key="s"
            class="flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 text-xs"
          >
            <div class="flex items-center gap-2 min-w-0">
              <AvatarBadge :avatar-id="seatInfo(s).avatar" :size="24" />
              <div class="min-w-0">
                <div class="font-semibold truncate">{{ seatInfo(s).nickname }}</div>
                <div class="text-[10px] text-slate-400">
                  胡 {{ view.matchStats[s].winCount }} · 杠 {{ view.matchStats[s].mingGangCount + view.matchStats[s].anGangCount + view.matchStats[s].buGangCount }}
                </div>
              </div>
            </div>
            <div class="text-right font-mono shrink-0">
              <div class="font-bold text-amber-300">{{ view.cumulativeScores[s] }}</div>
              <div class="text-[10px] text-slate-400">
                本局杠 {{ view.roundGangDeltas[s] > 0 ? `+${view.roundGangDeltas[s]}` : view.roundGangDeltas[s] }}
              </div>
            </div>
          </div>
        </div>

        <div v-if="view.roundHistory.length > 0" class="space-y-1.5 pt-1 border-t border-white/10">
          <div class="text-xs font-semibold text-slate-300">历史单局明细</div>
          <div
            v-for="h in view.roundHistory"
            :key="h.roundNumber"
            class="px-2.5 py-1.5 rounded-xl bg-black/30 text-[11px] flex items-center justify-between"
          >
            <span>
              第{{ h.roundNumber }}局 ·
              {{ h.resultType === 'draw' ? '流局' : h.resultType === 'qiang_gang' ? '抢杠胡' : '自摸' }}
            </span>
            <span class="font-mono text-[10px] text-slate-300">
              {{ h.roundDeltas.map((d) => (d > 0 ? `+${d}` : d)).join(' / ') }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Rules Reference Modal -->
    <div
      v-if="showRulesModal && !showPortraitGuard"
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      @click.self="showRulesModal = false"
    >
      <div class="w-full max-w-lg rounded-3xl bg-slate-900 border border-amber-400/30 p-4 text-white space-y-3 max-h-[86%] overflow-y-auto">
        <div class="flex items-center justify-between">
          <h3 class="text-sm font-bold text-amber-200">红中麻将房间规则</h3>
          <button type="button" class="text-xs text-slate-400 hover:text-white" @click="showRulesModal = false">关闭</button>
        </div>

        <div class="grid grid-cols-3 gap-2 text-xs">
          <div class="p-2 rounded-xl bg-white/5">局数：<b>{{ config.totalRounds }}局</b></div>
          <div class="p-2 rounded-xl bg-white/5">红中：<b>{{ config.hongzhongCount }}张</b></div>
          <div class="p-2 rounded-xl bg-white/5">底分：<b>{{ config.baseScore }}分</b></div>
          <div class="p-2 rounded-xl bg-white/5">抓鸟：<b>{{ config.birdCount }}鸟({{ config.birdScore }}分)</b></div>
          <div class="p-2 rounded-xl bg-white/5">封顶：<b>{{ config.maxMultiplier === 0 ? '不封顶' : `${config.maxMultiplier}倍` }}</b></div>
          <div class="p-2 rounded-xl bg-white/5">金鸟：<b>{{ config.enableGoldenBird ? '开启' : '关闭' }}</b></div>
          <div class="p-2 rounded-xl bg-white/5 col-span-3">庄家奖惩：<b>{{ config.enableDealerDouble ? '开启（×2）' : '关闭' }}</b></div>
        </div>

        <div class="text-[11px] text-slate-300 space-y-1 leading-relaxed bg-black/30 p-3 rounded-2xl">
          <p>• 红中为万能牌，不可碰/杠，打出不可被获取；仅自摸胡（抢杠胡除外）。</p>
          <p>• 四红中×4、平胡×1、碰碰胡×2、七对×2（豪华×4/双豪华×8/三豪华×16）。</p>
          <p>• 附加倍率：无红中×2、杠上开花×2、清一色×4（可叠加，天胡×8/地胡×4单独择优）。</p>
          <p>• 庄家奖惩：{{ config.enableDealerDouble ? '庄家胡牌三家付双倍，闲家胡牌庄家付双倍。' : '未开启。' }}</p>
          <p>• 杠分：明杠放杠付3分、暗杠各付2分(共6)、补杠各付1分(共3)。</p>
          <p>• 中鸟牌：一五九万筒条及红中；{{ config.keepGangScoreOnDraw ? '流局荒庄不荒杠' : '流局不计杠分' }}。</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ArrowLeft, BarChart3, Info, Palette, RotateCw, Volume2, VolumeX } from 'lucide-vue-next';
import AvatarBadge from '@/components/AvatarBadge.vue';
import BgmControl from '@/components/BgmControl.vue';
import GameChatControl from '@/components/GameChatControl.vue';
import SeatChatBubble from '@/components/SeatChatBubble.vue';
import TurnAlert from '@/components/TurnAlert.vue';
import type { RoomSeat } from '@/core/room/types';
import { getPlatformAdapter } from '@/platform';
import { useAppStore } from '@/stores/app';
import { useRoomStore } from '@/stores/room';
import { soundEngine } from '@/utils/sound';
import MahjongSettlementModal from '../components/MahjongSettlementModal.vue';
import MahjongTile from '../components/MahjongTile.vue';
import { getTileName } from '../engine/deck';
import { getDiscardTingSuggestions, getWaitingTiles } from '../engine/evaluator';
import { normalizeMahjongConfig } from '../rules/config';
import type { MahjongAction, MahjongPlayerView, Meld, PublicMeld, Tile, TileCode } from '../types';

type MahjongTheme = 'jade' | 'crimson' | 'obsidian';

const router = useRouter();
const appStore = useAppStore();
const roomStore = useRoomStore();

const view = computed(() => roomStore.gameView as MahjongPlayerView);
const config = computed(() => normalizeMahjongConfig(roomStore.room?.config));
const seats = computed<RoomSeat[]>(() => roomStore.room?.seats ?? []);
const mySeat = computed(() => view.value.mySeat);

const rightSeat = computed(() => (mySeat.value + 1) % 4);
const topSeat = computed(() => (mySeat.value + 2) % 4);
const leftSeat = computed(() => (mySeat.value + 3) % 4);

const tableTheme = ref<MahjongTheme>('jade');
function readViewport() {
  if (typeof window === 'undefined') return { w: 1024, h: 768 };
  return {
    w: window.visualViewport?.width ?? window.innerWidth,
    h: window.visualViewport?.height ?? window.innerHeight
  };
}

const initialVp = readViewport();
const vpWidth = ref(initialVp.w);
const vpHeight = ref(initialVp.h);
const forceCssLandscape = ref(false);
const cssRotateDeg = ref<90 | -90>(90);

const isPortrait = computed(() => vpWidth.value < vpHeight.value);
const isCssLandscape = computed(() => isPortrait.value && forceCssLandscape.value);
const showPortraitGuard = computed(() => isPortrait.value && !forceCssLandscape.value);

const rootStageStyle = computed(() => {
  if (!isCssLandscape.value) return undefined;
  return {
    width: `${Math.round(vpHeight.value)}px`,
    height: `${Math.round(vpWidth.value)}px`,
    top: '50%',
    left: '50%',
    right: 'auto',
    bottom: 'auto',
    transform: `translate(-50%, -50%) rotate(${cssRotateDeg.value}deg)`,
    transformOrigin: 'center center'
  };
});

const selectedTileId = ref<string | null>(null);
const showGangPicker = ref(false);
const showStatsModal = ref(false);
const showRulesModal = ref(false);
const showExitConfirm = ref(false);
const tableBanner = ref<{ title: string; sub?: string } | null>(null);
const gangPopups = ref<Record<number, string>>({});
let bannerTimer: ReturnType<typeof setTimeout> | null = null;
let gangPopupTimer: ReturnType<typeof setTimeout> | null = null;
const recordedMatchRoundKey = ref<string>('');

const themeBgClass = computed(() => {
  if (tableTheme.value === 'crimson') return 'mahjong-felt-crimson';
  if (tableTheme.value === 'obsidian') return 'mahjong-felt-obsidian';
  return 'mahjong-felt-jade';
});

const themeLabel = computed(() => {
  if (tableTheme.value === 'crimson') return '紫檀';
  if (tableTheme.value === 'obsidian') return '玄玉';
  return '翠玉';
});

function cycleTheme() {
  const order: MahjongTheme[] = ['jade', 'crimson', 'obsidian'];
  const idx = order.indexOf(tableTheme.value);
  tableTheme.value = order[(idx + 1) % order.length];
  soundEngine.playTileClick();
}

function updateOrientationState() {
  if (typeof window === 'undefined') return;
  const vp = readViewport();
  vpWidth.value = vp.w;
  vpHeight.value = vp.h;
}

function flipCssLandscape() {
  cssRotateDeg.value = cssRotateDeg.value === 90 ? -90 : 90;
  soundEngine.playTileClick();
}

async function tryForceLandscape() {
  const platform = getPlatformAdapter();
  if (!appStore.capabilities.isIosBrowser) {
    try {
      if (typeof document !== 'undefined' && document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen().catch(() => {});
      }
      await platform.setOrientation('landscape').catch(() => {});
    } catch {
      // Ignore when browser disallows orientation lock
    }
    await new Promise((resolve) => setTimeout(resolve, 120));
    updateOrientationState();
  }
  if (isPortrait.value) {
    // Fallback to CSS virtual landscape immediately on iOS Safari or locked-portrait devices
    forceCssLandscape.value = true;
  }
}

onMounted(() => {
  updateOrientationState();
  window.addEventListener('resize', updateOrientationState);
  window.addEventListener('orientationchange', updateOrientationState);
  window.visualViewport?.addEventListener('resize', updateOrientationState);
  const platform = getPlatformAdapter();
  void platform.setOrientation('landscape').catch(() => {});
  void platform.setKeepScreenOn(true).catch(() => {});
});

onUnmounted(() => {
  window.removeEventListener('resize', updateOrientationState);
  window.removeEventListener('orientationchange', updateOrientationState);
  window.visualViewport?.removeEventListener('resize', updateOrientationState);
  if (bannerTimer) clearTimeout(bannerTimer);
  if (gangPopupTimer) clearTimeout(gangPopupTimer);
  const platform = getPlatformAdapter();
  const restoreMode = platform.capabilities.isNativeApp ? 'portrait' : 'unspecified';
  void platform.setOrientation(restoreMode).catch(() => {});
  void platform.setKeepScreenOn(false).catch(() => {});
});

const avail = computed(() => view.value.availableActions);

const isMyActionTurn = computed(
  () =>
    !showPortraitGuard.value &&
    !view.value.trusteeSeats[mySeat.value] &&
    (avail.value.canDiscard ||
      avail.value.canHu ||
      avail.value.canPeng ||
      avail.value.canMingGang ||
      avail.value.canQiangGangHu)
);

const turnAlertTitle = computed(() => {
  if (avail.value.canQiangGangHu) return '可抢杠胡！';
  if (avail.value.canHu) return '可自摸胡牌！';
  if (avail.value.canPeng || avail.value.canMingGang) return '轮到你响应';
  return '轮到你出牌';
});

const turnAlertSubtitle = computed(() => {
  if (avail.value.canQiangGangHu) return '可抢杠胡';
  if (avail.value.canHu) return '可自摸胡牌';
  if (avail.value.canPeng || avail.value.canMingGang) return '可碰 / 杠';
  return '请出牌';
});

const turnAlertAccent = computed<'amber' | 'rose'>(() =>
  avail.value.canHu || avail.value.canQiangGangHu ? 'rose' : 'amber'
);

const myTurnChipText = computed(() => {
  if (avail.value.canQiangGangHu) return '可抢杠胡';
  if (avail.value.canHu) return '可自摸胡';
  if (avail.value.canPeng || avail.value.canMingGang) return '请响应碰/杠';
  return '轮到你出牌';
});

const turnAlertKey = computed(
  () =>
    `${view.value.roundNumber}-${view.value.phase}-${view.value.wallRemaining}-${avail.value.canHu}-${avail.value.canPeng}-${avail.value.canMingGang}-${avail.value.canQiangGangHu}`
);

const drawnTile = computed(() => {
  if (!view.value.drawnTileId) return null;
  return view.value.myHand.find((t) => t.id === view.value.drawnTileId) ?? null;
});

const mainHandTiles = computed(() => {
  if (!drawnTile.value) return view.value.myHand;
  return view.value.myHand.filter((t) => t.id !== drawnTile.value!.id);
});

const selectedTileCode = computed<TileCode | null>(() => {
  if (!selectedTileId.value) return null;
  return view.value.myHand.find((t) => t.id === selectedTileId.value)?.code ?? null;
});

function isSameAsSelected(code?: TileCode): boolean {
  return selectedTileCode.value !== null && code !== undefined && code === selectedTileCode.value;
}

const myFullMelds = computed<Meld[]>(() =>
  view.value.melds[mySeat.value].map((m) => ({
    type: m.type,
    tileCode: m.tileCode,
    tiles: m.tiles,
    fromSeat: m.fromSeat
  }))
);

const tingSuggestionMap = computed(() => {
  if (!avail.value.canDiscard) return new Map();
  return getDiscardTingSuggestions(view.value.myHand, myFullMelds.value, config.value);
});

const selectedTileWaits = computed(() => {
  if (!selectedTileId.value || !avail.value.canDiscard) return null;
  const tile = view.value.myHand.find((t) => t.id === selectedTileId.value);
  if (!tile) return null;
  const waits = tingSuggestionMap.value.get(tile.code);
  return waits && waits.length > 0 ? waits : null;
});

const current13Waits = computed(() => {
  if (avail.value.canDiscard) return [];
  if (view.value.myHand.length + myFullMelds.value.length * 3 !== 13) return [];
  return getWaitingTiles(view.value.myHand, myFullMelds.value, config.value);
});

const activeWaits = computed(() => selectedTileWaits.value ?? current13Waits.value);

const allGangOptions = computed(() => {
  const opts: Array<{ kind: 'an_gang' | 'bu_gang'; code: TileCode }> = [];
  for (const c of avail.value.canAnGangCodes) opts.push({ kind: 'an_gang', code: c });
  for (const c of avail.value.canBuGangCodes) opts.push({ kind: 'bu_gang', code: c });
  return opts;
});

const activeHuPreview = computed(() => avail.value.qiangGangPreview ?? avail.value.huPreview);

const hasAnyActionButton = computed(
  () =>
    avail.value.canHu ||
    avail.value.canQiangGangHu ||
    avail.value.canMingGang ||
    allGangOptions.value.length > 0 ||
    avail.value.canPeng ||
    avail.value.canPass ||
    (avail.value.canDiscard && Boolean(selectedTileId.value))
);

const spotlightTile = computed(() => {
  if (view.value.pendingTargetTile) {
    const p = view.value.pendingTargetTile;
    return {
      tile: p.tile,
      label:
        p.kind === 'bu_gang'
          ? `${seatInfo(p.fromSeat).nickname} 补杠`
          : `${seatInfo(p.fromSeat).nickname} 打出`
    };
  }
  if (view.value.lastDiscard) {
    return {
      tile: view.value.lastDiscard.tile,
      label: `${seatInfo(view.value.lastDiscard.seatIndex).nickname} 打出`
    };
  }
  return null;
});

const centerStatusText = computed(() => {
  if (view.value.phase === 'CLAIM_WINDOW') return '碰杠判定';
  if (view.value.phase === 'QIANG_GANG_WINDOW') return '抢杠胡判定';
  if (view.value.phase === 'ROUND_END') return '本局已结算';
  if (view.value.phase === 'MATCH_END') return '整场已结束';
  if (view.value.currentTurn === mySeat.value) return '轮到你出牌';
  return `${seatInfo(view.value.currentTurn).nickname.slice(0, 4)} 思考`;
});

const connectionText = computed(() => {
  if (roomStore.hostNetworkMode === 'solo') return '单人练习';
  if (roomStore.connectionState === 'connected') return '联机正常';
  if (roomStore.connectionState === 'reconnecting') return '重连中';
  return '已断开';
});

const connectionBadgeClass = computed(() => {
  if (roomStore.hostNetworkMode === 'solo') return 'bg-emerald-500/20 text-emerald-200';
  if (roomStore.connectionState === 'connected') return 'bg-emerald-500/25 text-emerald-200';
  return 'bg-rose-500/30 text-rose-200';
});

function seatInfo(idx: number): RoomSeat {
  return (
    seats.value[idx] ?? {
      seatIndex: idx,
      playerId: null,
      nickname: `座位${idx + 1}`,
      avatar: 'av1',
      isAi: false,
      isHost: false,
      ready: false,
      online: true,
      isTrustee: false
    }
  );
}

function seatCardClass(idx: number): string {
  const isActive =
    view.value.currentTurn === idx &&
    (view.value.phase === 'PLAYING_TURN' || view.value.phase === 'DISCARD_ONLY');
  return isActive
    ? 'bg-amber-500/25 border-amber-400 shadow-lg shadow-amber-500/25'
    : 'bg-black/40 border-white/15';
}

function windLabel(seatIdx: number): string {
  return ['东', '南', '西', '北'][seatIdx] ?? '东';
}

function meldTileCount(meld: PublicMeld): number {
  if (meld.faceDown) return 4;
  return meld.tiles.length;
}

function isLastDiscardTile(seatIdx: number, tileId: string): boolean {
  return view.value.lastDiscard?.seatIndex === seatIdx && view.value.lastDiscard.tile.id === tileId;
}

function remainingTileCount(code: TileCode): number {
  let seen = 0;
  for (const t of view.value.myHand) if (t.code === code) seen++;
  for (const seatMelds of view.value.melds) {
    for (const m of seatMelds) {
      if (!m.faceDown && m.tileCode === code) seen += m.tiles.length;
    }
  }
  for (const pile of view.value.discards) {
    for (const t of pile) if (t.code === code) seen++;
  }
  const total = code === 27 ? config.value.hongzhongCount : 4;
  return Math.max(0, total - seen);
}

function showBanner(title: string, sub?: string) {
  if (bannerTimer) clearTimeout(bannerTimer);
  tableBanner.value = { title, sub };
  bannerTimer = setTimeout(() => {
    tableBanner.value = null;
  }, 1500);
}

function showGangScoreFloat(seatIndex: number, gangType: string, fromSeat?: number) {
  const map: Record<number, string> = {};
  if (gangType === 'ming_gang' && fromSeat !== undefined) {
    map[seatIndex] = '+3';
    map[fromSeat] = '-3';
  } else if (gangType === 'an_gang') {
    for (let s = 0; s < 4; s++) map[s] = s === seatIndex ? '+6' : '-2';
  } else if (gangType === 'bu_gang') {
    for (let s = 0; s < 4; s++) map[s] = s === seatIndex ? '+3' : '-1';
  }
  gangPopups.value = map;
  if (gangPopupTimer) clearTimeout(gangPopupTimer);
  gangPopupTimer = setTimeout(() => {
    gangPopups.value = {};
  }, 1600);
}

function onTileClick(tile: Tile) {
  if (!avail.value.canDiscard) {
    soundEngine.playTileClick();
    selectedTileId.value = selectedTileId.value === tile.id ? null : tile.id;
    return;
  }
  if (selectedTileId.value === tile.id) {
    void discardTile(tile.id);
  } else {
    soundEngine.playTileClick();
    selectedTileId.value = tile.id;
  }
}

async function discardSelected() {
  if (!selectedTileId.value) return;
  await discardTile(selectedTileId.value);
}

async function discardTile(tileId: string) {
  selectedTileId.value = null;
  showGangPicker.value = false;
  soundEngine.playTileDiscard();
  await sendAction({ type: 'DISCARD', tileId });
}

async function handleHu() {
  selectedTileId.value = null;
  showGangPicker.value = false;
  soundEngine.playMahjongHu();
  if (avail.value.canQiangGangHu) {
    await sendAction({ type: 'QIANG_GANG_HU' });
  } else {
    await sendAction({ type: 'HU' });
  }
}

async function handlePeng() {
  selectedTileId.value = null;
  showGangPicker.value = false;
  soundEngine.playPengGang();
  await sendAction({ type: 'CLAIM_PENG' });
}

async function handlePass() {
  selectedTileId.value = null;
  showGangPicker.value = false;
  soundEngine.playPass();
  await sendAction({ type: 'CLAIM_PASS' });
}

async function handleGangClick() {
  if (avail.value.canMingGang) {
    soundEngine.playPengGang();
    await sendAction({ type: 'CLAIM_MING_GANG' });
    return;
  }
  if (allGangOptions.value.length === 1) {
    await executeGangOption(allGangOptions.value[0]);
  } else if (allGangOptions.value.length > 1) {
    showGangPicker.value = !showGangPicker.value;
  }
}

async function executeGangOption(opt: { kind: 'an_gang' | 'bu_gang'; code: TileCode }) {
  showGangPicker.value = false;
  selectedTileId.value = null;
  soundEngine.playPengGang();
  await sendAction({
    type: opt.kind === 'an_gang' ? 'AN_GANG' : 'BU_GANG',
    tileCode: opt.code
  });
}

async function toggleTrustee() {
  await sendAction({ type: 'TOGGLE_TRUSTEE', enabled: !view.value.trusteeSeats[mySeat.value] });
}

async function toggleSfx() {
  await appStore.updateSettings({ sfxEnabled: !appStore.settings.sfxEnabled });
}

async function sendAction(action: MahjongAction) {
  try {
    await roomStore.client?.sendRequest('GAME_ACTION', action);
  } catch (err) {
    soundEngine.playError();
    roomStore.errorMessage = err instanceof Error ? err.message : '操作失败';
  }
}

function requestExit() {
  if (view.value.phase === 'ROUND_END' || view.value.phase === 'MATCH_END') {
    void confirmExitDirect();
  } else {
    showExitConfirm.value = true;
  }
}

async function confirmExitDirect() {
  showExitConfirm.value = false;
  await roomStore.leaveRoomCleanup(false);
  await router.push('/');
}

watch(
  () => view.value.myHand,
  (hand) => {
    if (selectedTileId.value && !hand.some((t) => t.id === selectedTileId.value)) {
      selectedTileId.value = null;
    }
    showGangPicker.value = false;
  }
);

watch(
  () => roomStore.lastEvent,
  (ev) => {
    if (!ev) return;
    if (ev.type === 'PENG_PERFORMED') {
      const p = ev.payload as { seatIndex: number; tileCode: TileCode };
      soundEngine.playPengGang();
      showBanner('碰!', `${seatInfo(p.seatIndex).nickname} 碰 ${getTileName(p.tileCode)}`);
    } else if (ev.type === 'GANG_PERFORMED') {
      const p = ev.payload as { seatIndex: number; gangType: string; tileCode?: TileCode; fromSeat?: number };
      soundEngine.playPengGang();
      const label = p.gangType === 'an_gang' ? '暗杠' : p.gangType === 'bu_gang' ? '补杠' : '明杠';
      const tileText = p.tileCode !== undefined && p.tileCode >= 0 ? ` ${getTileName(p.tileCode)}` : '';
      showBanner(`${label}!`, `${seatInfo(p.seatIndex).nickname} ${label}${tileText}`);
      showGangScoreFloat(p.seatIndex, p.gangType, p.fromSeat);
    } else if (ev.type === 'HU_WIN') {
      soundEngine.playMahjongHu();
    } else if (ev.type === 'ROUND_ENDED') {
      const s = view.value.lastRoundSettlement;
      if (s && s.winners.length > 0) {
        soundEngine.playWin();
      }
      if (view.value.phase === 'MATCH_END' && s && roomStore.room) {
        const key = `${roomStore.room.roomId}_${s.roundNumber}`;
        if (recordedMatchRoundKey.value !== key) {
          recordedMatchRoundKey.value = key;
          const myRank = s.rankings.find((r) => r.seatIndex === mySeat.value)?.rank;
          void appStore.recordMatch(
            {
              id: `${roomStore.room.roomId}_${Date.now()}`,
              gameId: 'mahjong',
              gameName: '红中麻将',
              roomId: roomStore.room.roomId,
              timestamp: Date.now(),
              durationMs: s.durationMs,
              players: seats.value.map((st) => ({
                playerId: st.playerId || `seat_${st.seatIndex}`,
                nickname: st.nickname,
                seat: st.seatIndex,
                isAi: st.isAi,
                rank: s.rankings.find((r) => r.seatIndex === st.seatIndex)?.rank
              })),
              winnerSummary: s.summary,
              myResult: myRank === 1 ? 'win' : 'lose'
            },
            { isFirstPlace: myRank === 1 }
          );
        }
      }
    }
  }
);
</script>

<style scoped>
.mahjong-felt-jade {
  background: radial-gradient(circle at 50% 45%, #175c43 0%, #0d3c2b 55%, #062117 100%);
}

.mahjong-felt-crimson {
  background: radial-gradient(circle at 50% 45%, #6b1d2f 0%, #45111d 55%, #23070e 100%);
}

.mahjong-felt-obsidian {
  background: radial-gradient(circle at 50% 45%, #1e293b 0%, #0f172a 55%, #020617 100%);
}

.latest-discard-dot {
  position: absolute;
  top: -3px;
  right: -2px;
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background: #f43f5e;
  border: 1px solid #fff;
  box-shadow: 0 0 6px #f43f5e;
  animation: pulse 1s infinite;
  pointer-events: none;
}

.gang-float-badge {
  position: absolute;
  top: -10px;
  right: -6px;
  z-index: 20;
  padding: 1px 5px;
  border-radius: 9999px;
  background: linear-gradient(135deg, #fbbf24, #d97706);
  color: #0f172a;
  font-size: 10px;
  font-weight: 900;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
  animation: popIn 0.25s ease-out;
  pointer-events: none;
}

@keyframes rotateHint {
  0%, 20% { transform: rotate(0deg); }
  55%, 80% { transform: rotate(-90deg); }
  100% { transform: rotate(0deg); }
}

.animate-rotate-hint {
  animation: rotateHint 2.6s ease-in-out infinite;
}

/* Rotated safe-area mapping for CSS virtual landscape on portrait phones (e.g. iOS Safari) */
.mahjong-css-landscape-cw {
  padding-top: var(--safe-right);
  padding-right: var(--safe-bottom);
  padding-bottom: var(--safe-left);
  padding-left: var(--safe-top);
}

.mahjong-css-landscape-ccw {
  padding-top: var(--safe-left);
  padding-right: var(--safe-top);
  padding-bottom: var(--safe-right);
  padding-left: var(--safe-bottom);
}
</style>
