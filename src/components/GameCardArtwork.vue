<template>
  <div class="absolute inset-0 pointer-events-none overflow-hidden select-none" :data-game-artwork="gameId" aria-hidden="true">
    <!-- Subtle dark scrim on bottom-left to guarantee crisp text contrast -->
    <div class="absolute inset-0 bg-gradient-to-tr from-black/35 via-black/10 to-transparent z-[1]" />

    <!-- Guandan: Fanned Poker Cards -->
    <svg
      v-if="gameId === 'guandan'"
      viewBox="0 0 200 150"
      class="absolute -right-3 -bottom-2 w-[78%] h-[88%] opacity-[0.26]"
    >
      <g transform="translate(115 90) rotate(-18)">
        <rect x="-26" y="-40" width="52" height="74" rx="8" fill="white" fill-opacity="0.22" stroke="white" stroke-width="2" />
        <text x="-15" y="-18" font-size="16" font-weight="900" fill="white">K</text>
        <path d="M0 -4 C-8 -14 -14 -4 0 10 C14 -4 8 -14 0 -4Z" fill="white" opacity="0.85" />
      </g>
      <g transform="translate(142 84) rotate(8)">
        <rect x="-26" y="-40" width="52" height="74" rx="8" fill="white" fill-opacity="0.32" stroke="white" stroke-width="2.2" />
        <text x="-15" y="-18" font-size="16" font-weight="900" fill="white">A</text>
        <path d="M0 -6 L-10 8 H10 Z" fill="white" />
        <circle cx="-4" cy="7" r="5" fill="white" />
        <circle cx="4" cy="7" r="5" fill="white" />
        <rect x="-2" y="10" width="4" height="7" fill="white" />
      </g>
    </svg>

    <!-- Flight: Jet Trail & Dice -->
    <svg
      v-else-if="gameId === 'flight'"
      viewBox="0 0 200 150"
      class="absolute -right-2 -bottom-1 w-[82%] h-[90%] opacity-[0.26]"
    >
      <path
        d="M15 130 Q 85 110 150 38"
        fill="none"
        stroke="white"
        stroke-width="2.6"
        stroke-dasharray="6 6"
        stroke-linecap="round"
      />
      <circle cx="152" cy="36" r="24" fill="white" fill-opacity="0.16" />
      <g transform="translate(148 40) rotate(38)">
        <path
          d="M0 -22 Q4 -20 4 -9 L19 2 Q21 4 19 8 L4 4 L3 12 L10 17 V20 L0 18 L-10 20 V17 L-3 12 L-4 4 L-19 8 Q-21 4 -19 2 L-4 -9 Q-4 -20 0 -22Z"
          fill="white"
        />
      </g>
      <g transform="translate(148 112) rotate(-12)">
        <rect x="-15" y="-15" width="30" height="30" rx="7" fill="white" fill-opacity="0.22" stroke="white" stroke-width="2" />
        <circle cx="-6" cy="-6" r="2.5" fill="white" />
        <circle cx="6" cy="6" r="2.5" fill="white" />
        <circle cx="0" cy="0" r="2.5" fill="white" />
      </g>
    </svg>

    <!-- Gomoku: Grid & Five-in-a-Row Stones -->
    <svg
      v-else-if="gameId === 'gomoku'"
      viewBox="0 0 200 150"
      class="absolute -right-2 -bottom-2 w-[82%] h-[90%] opacity-[0.28]"
    >
      <g stroke="white" stroke-width="1.3" opacity="0.72">
        <line x1="65" y1="22" x2="195" y2="22" />
        <line x1="65" y1="50" x2="195" y2="50" />
        <line x1="65" y1="78" x2="195" y2="78" />
        <line x1="65" y1="106" x2="195" y2="106" />
        <line x1="65" y1="134" x2="195" y2="134" />
        <line x1="82" y1="12" x2="82" y2="144" />
        <line x1="110" y1="12" x2="110" y2="144" />
        <line x1="138" y1="12" x2="138" y2="144" />
        <line x1="166" y1="12" x2="166" y2="144" />
      </g>
      <line x1="82" y1="106" x2="166" y2="22" stroke="#fde68a" stroke-width="4" stroke-linecap="round" opacity="0.85" />
      <circle cx="82" cy="106" r="9.5" fill="#0f172a" stroke="white" stroke-width="1.6" />
      <circle cx="110" cy="78" r="9.5" fill="#0f172a" stroke="white" stroke-width="1.6" />
      <circle cx="138" cy="50" r="9.5" fill="#0f172a" stroke="white" stroke-width="1.6" />
      <circle cx="166" cy="22" r="9.5" fill="#0f172a" stroke="white" stroke-width="1.6" />
      <circle cx="138" cy="106" r="9.5" fill="white" />
      <circle cx="110" cy="50" r="9.5" fill="white" />
    </svg>

    <!-- Checkers: Hexagram Star & Hopping Marbles -->
    <svg
      v-else-if="gameId === 'checkers'"
      viewBox="0 0 200 150"
      class="absolute -right-2 -bottom-1 w-[82%] h-[90%] opacity-[0.27]"
    >
      <g transform="translate(136 80)">
        <polygon
          points="0,-58 17,-29 50,-29 34,0 50,29 17,29 0,58 -17,29 -50,29 -34,0 -50,-29 -17,-29"
          fill="white"
          fill-opacity="0.14"
          stroke="white"
          stroke-width="2"
          stroke-linejoin="round"
        />
        <path
          d="M -26 24 Q -6 -10 18 -34"
          fill="none"
          stroke="#fde68a"
          stroke-width="2.4"
          stroke-dasharray="4 4"
          stroke-linecap="round"
        />
        <circle cx="0" cy="-42" r="5.5" fill="white" />
        <circle cx="-8" cy="-28" r="5.5" fill="white" />
        <circle cx="8" cy="-28" r="5.5" fill="white" />
        <circle cx="18" cy="-34" r="6" fill="#fde68a" />
        <circle cx="-26" cy="24" r="6" fill="white" fill-opacity="0.7" />
        <circle cx="0" cy="42" r="5.5" fill="white" />
        <circle cx="8" cy="28" r="5.5" fill="white" />
      </g>
    </svg>

    <!-- UNO: Fanned Color Cards & Tilted Oval Emblem -->
    <svg
      v-else-if="gameId === 'uno'"
      viewBox="0 0 200 150"
      class="absolute -right-2 -bottom-2 w-[82%] h-[90%] opacity-[0.30]"
    >
      <g transform="translate(114 92) rotate(-20)">
        <rect x="-25" y="-38" width="50" height="72" rx="9" fill="white" fill-opacity="0.2" stroke="white" stroke-width="2" />
        <text x="-15" y="-16" font-size="14" font-weight="900" font-style="italic" fill="white">+4</text>
        <ellipse cx="0" cy="4" rx="16" ry="24" fill="white" fill-opacity="0.16" stroke="white" stroke-width="1.8" transform="rotate(-18)" />
      </g>
      <g transform="translate(148 82) rotate(10)">
        <rect x="-26" y="-40" width="52" height="76" rx="9" fill="white" fill-opacity="0.28" stroke="white" stroke-width="2.2" />
        <ellipse cx="0" cy="0" rx="19" ry="28" fill="white" fill-opacity="0.18" stroke="white" stroke-width="2" transform="rotate(-22)" />
        <text
          x="0"
          y="6"
          text-anchor="middle"
          font-size="15"
          font-weight="900"
          font-style="italic"
          letter-spacing="1"
          fill="#fde047"
          transform="rotate(-22)"
        >
          UNO
        </text>
      </g>
    </svg>

    <!-- Mahjong: Fanned Ivory Tiles with Crimson Hongzhong -->
    <svg
      v-else-if="gameId === 'mahjong'"
      viewBox="0 0 200 150"
      class="absolute -right-2 -bottom-2 w-[82%] h-[90%] opacity-[0.30]"
    >
      <g transform="translate(112 94) rotate(-18)">
        <rect x="-22" y="-34" width="44" height="62" rx="7" fill="white" fill-opacity="0.22" stroke="white" stroke-width="2" />
        <circle cx="0" cy="-10" r="7" fill="white" fill-opacity="0.85" />
        <circle cx="0" cy="10" r="7" fill="white" fill-opacity="0.55" />
      </g>
      <g transform="translate(148 82) rotate(9)">
        <rect x="-24" y="-36" width="48" height="68" rx="8" fill="white" fill-opacity="0.34" stroke="white" stroke-width="2.2" />
        <rect x="-17" y="-29" width="34" height="54" rx="4" fill="none" stroke="white" stroke-opacity="0.35" stroke-width="1.3" />
        <text
          x="0"
          y="10"
          text-anchor="middle"
          font-size="30"
          font-weight="900"
          fill="#fecdd3"
          font-family="'STKaiti', 'KaiTi', serif"
        >
          中
        </text>
      </g>
    </svg>

    <!-- Generic Fallback Artwork -->
    <svg
      v-else
      viewBox="0 0 200 150"
      class="absolute -right-2 -bottom-2 w-[78%] h-[86%] opacity-[0.22]"
    >
      <circle cx="145" cy="85" r="46" fill="none" stroke="white" stroke-width="2.5" stroke-dasharray="6 6" />
      <circle cx="145" cy="85" r="24" fill="white" fill-opacity="0.25" />
    </svg>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  gameId: string;
}>();
</script>
