"use client";

import type { BoxKey, CrossSlot } from "@/lib/quests/silentWitness";

/**
 * Exact 100x100 SVG viewBox windows carved from a 300x300 master Copperplate engraving.
 * When the 5 straight-cut square cards are laid edge-to-edge in a Cross, every compass arc,
 * architectural line, crosshatch, dotted trail, and seam diamond locks together seamlessly.
 */
export const CROSS_SLOT_VIEWBOX: Record<CrossSlot, string> = {
  top: "100 0 100 100",
  left: "0 100 100 100",
  center: "100 100 100 100",
  right: "200 100 100 100",
  bottom: "100 200 100 100"
};

interface MapPalette {
  ink: string;
  sepia: string;
  accent: string;
  paperTint: string;
  accentWash: string;
}

const PALETTES: Record<BoxKey, MapPalette> = {
  alpha: {
    ink: "#231710",
    sepia: "#6c4d35",
    accent: "#8c2320",
    paperTint: "#f5ead6",
    accentWash: "#e8c6be"
  },
  beta: {
    ink: "#1c1814",
    sepia: "#5d4a38",
    accent: "#1d4b75",
    paperTint: "#f3ead9",
    accentWash: "#c5d8e8"
  },
  gamma: {
    ink: "#211912",
    sepia: "#695035",
    accent: "#915b10",
    paperTint: "#f6ecd8",
    accentWash: "#ebd5ad"
  }
};

/**
 * Shared Antique Cartographer outer cross frame, concentric compass rings,
 * latitude/longitude arcs, and 4 alignment seam diamonds spanning the exact
 * boundaries at x=100, x=200, y=100, y=200.
 */
function SharedCopperplateFrame({ p, idPrefix }: { p: MapPalette; idPrefix: string }) {
  return (
    <g>
      <defs>
        <pattern
          id={idPrefix + "-hatch"}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(35)"
        >
          <line x1="0" y1="0" x2="0" y2="6" stroke={p.sepia} strokeOpacity="0.16" strokeWidth="0.7" />
        </pattern>
        <pattern
          id={idPrefix + "-crosshatch"}
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
        >
          <path d="M0 7L7 0M-1 1L1 -1M6 8L8 6" stroke={p.sepia} strokeOpacity="0.14" strokeWidth="0.65" />
          <path d="M0 0L7 7" stroke={p.sepia} strokeOpacity="0.09" strokeWidth="0.5" />
        </pattern>
      </defs>

      {/* Warm antique parchment base */}
      <rect x="0" y="0" width="300" height="300" fill={p.paperTint} />

      {/* Subtle antique cartographic grid & concentric compass astrolabe rings spanning all 5 cards */}
      <g fill="none" stroke={p.sepia} strokeOpacity="0.28">
        <circle cx="150" cy="150" r="126" strokeWidth="0.9" strokeDasharray="4 3" />
        <circle cx="150" cy="150" r="108" strokeWidth="1.2" />
        <circle cx="150" cy="150" r="76" strokeWidth="0.8" strokeDasharray="2.5 2.5" />
        <circle cx="150" cy="150" r="44" strokeWidth="0.7" strokeOpacity="0.35" />
        {/* Cardinal & diagonal astrolabe lines */}
        <line x1="150" y1="12" x2="150" y2="288" strokeWidth="0.7" strokeDasharray="3 4" />
        <line x1="12" y1="150" x2="288" y2="150" strokeWidth="0.7" strokeDasharray="3 4" />
        <line x1="60" y1="60" x2="240" y2="240" strokeWidth="0.55" strokeOpacity="0.22" />
        <line x1="240" y1="60" x2="60" y2="240" strokeWidth="0.55" strokeOpacity="0.22" />
      </g>

      {/* Continuous outer engraved border tracing the perimeter of the 5-card Cross */}
      <path
        d="M106 6 H194 V106 H294 V194 H194 V294 H106 V194 H6 V106 H106 Z"
        fill="none"
        stroke={p.ink}
        strokeWidth="1.8"
      />
      <path
        d="M110 10 H190 V110 H290 V190 H190 V290 H110 V190 H10 V110 H110 Z"
        fill="none"
        stroke={p.sepia}
        strokeWidth="0.75"
        strokeDasharray="3 2"
      />

      {/* 4 Seam Alignment Diamonds centered directly on the 4 cut seams (y=100, y=200, x=100, x=200) */}
      {/* Top seam (150, 100) */}
      <g transform="translate(150, 100)">
        <polygon points="0,-7 7,0 0,7 -7,0" fill={p.paperTint} stroke={p.accent} strokeWidth="1.3" />
        <circle cx="0" cy="0" r="2" fill={p.accent} />
      </g>
      {/* Bottom seam (150, 200) */}
      <g transform="translate(150, 200)">
        <polygon points="0,-7 7,0 0,7 -7,0" fill={p.paperTint} stroke={p.accent} strokeWidth="1.3" />
        <circle cx="0" cy="0" r="2" fill={p.accent} />
      </g>
      {/* Left seam (100, 150) */}
      <g transform="translate(100, 150)">
        <polygon points="0,-7 7,0 0,7 -7,0" fill={p.paperTint} stroke={p.accent} strokeWidth="1.3" />
        <circle cx="0" cy="0" r="2" fill={p.accent} />
      </g>
      {/* Right seam (200, 150) */}
      <g transform="translate(200, 150)">
        <polygon points="0,-7 7,0 0,7 -7,0" fill={p.paperTint} stroke={p.accent} strokeWidth="1.3" />
        <circle cx="0" cy="0" r="2" fill={p.accent} />
      </g>
    </g>
  );
}

/**
 * BOX α (6A) — BACK BUILDING, INSIDE BESIDE THE BOTTOM STEP
 * Cryptic Copperplate Engraving (zero text, zero floor plan, zero ribbons):
 *  - TOP (100..200, 0..100): 3 tiered silhouettes receding into depth (front two hollow, furthest 3rd inked & shaded) + rear twilight crescent
 *  - CENTER (100..200, 100..200): Narrow rear stone doorway opening into a dramatic ascending woodcut staircase
 *  - RIGHT (200..300, 100..200): Stone basin & falling water droplets (cryptic nod to passing the Hand Wash!) + winding dotted trail
 *  - BOTTOM (100..200, 200..300): Ground-floor stone threshold flagstones & base banister post
 *  - LEFT (0..100, 100..200): Close-up engraving of the bottom-most stair riser + subtle crimson X tucked flush beside the bottom step!
 */
function AlphaBackStairsArtwork({ p, idPrefix }: { p: MapPalette; idPrefix: string }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* TOP ARM: 3 receded architectural roofs (1st & 2nd hollow, 3rd furthest back solidly shaded in accent) */}
      <g>
        {/* Subtle sky hatch & crescent moon */}
        <path d="M114 22 Q150 14 186 22" fill="none" stroke={p.sepia} strokeWidth="0.7" strokeOpacity="0.5" />
        <path d="M174 20 a7 7 0 1 0 6 10 a5.5 5.5 0 1 1 -6 -10 Z" fill={p.sepia} fillOpacity="0.55" />

        {/* Furthest 3rd building (deepest back — emphasized with accent wash + crosshatch) */}
        <rect x="134" y="30" width="38" height="32" fill={p.accentWash} stroke={p.accent} strokeWidth="1.6" />
        <rect x="134" y="30" width="38" height="32" fill={"url(#" + idPrefix + "-crosshatch)"} />
        <path d="M130 31 L153 19 L176 31 Z" fill={p.accent} fillOpacity="0.82" stroke={p.ink} strokeWidth="1.2" />
        {/* Tiny door on 3rd building */}
        <rect x="148" y="47" width="9" height="15" fill={p.paperTint} stroke={p.ink} strokeWidth="1.1" />

        {/* Middle 2nd building (hollow wireframe) */}
        <rect x="122" y="52" width="46" height="24" fill={p.paperTint} stroke={p.sepia} strokeWidth="1.1" strokeDasharray="2.5 1.8" />
        {/* Front 1st large building (hollow wireframe) */}
        <rect x="116" y="70" width="68" height="22" fill={p.paperTint} stroke={p.ink} strokeWidth="1.2" />
        <line x1="150" y1="82" x2="150" y2="92" stroke={p.sepia} strokeWidth="1" />
        {/* Dotted trail arrow going past 1st & 2nd to the 3rd furthest building */}
        <path d="M126 88 C114 70 116 48 134 42" fill="none" stroke={p.accent} strokeWidth="1.5" strokeDasharray="3 2.5" />
      </g>

      {/* CENTER PIECE: Narrow rear doorway opening onto ascending stone stairs */}
      <g>
        {/* Outer stone wall frame */}
        <rect x="114" y="108" width="72" height="84" fill={"url(#" + idPrefix + "-hatch)"} stroke={p.ink} strokeWidth="1.5" />
        {/* Narrow doorway cutout */}
        <rect x="126" y="116" width="48" height="76" fill={p.paperTint} stroke={p.ink} strokeWidth="1.6" />
        {/* Door leaf swung slightly ajar */}
        <polygon points="126,116 138,122 138,186 126,192" fill={p.accentWash} stroke={p.ink} strokeWidth="1.2" />
        <circle cx="135" cy="156" r="1.4" fill={p.ink} />

        {/* Ascending stone stairs inside */}
        <g fill="none" stroke={p.ink} strokeWidth="1.35">
          <path d="M139 184 H174" />
          <path d="M142 175 H174" />
          <path d="M146 166 H174" />
          <path d="M150 158 H174" />
          <path d="M154 150 H174" />
          <path d="M158 143 H174" />
          <path d="M162 136 H174" />
          {/* Handrail diagonal */}
          <path d="M139 162 L168 126" stroke={p.accent} strokeWidth="1.8" />
          <line x1="143" y1="157" x2="143" y2="178" stroke={p.sepia} strokeWidth="1" />
          <line x1="153" y1="145" x2="153" y2="164" stroke={p.sepia} strokeWidth="1" />
          <line x1="163" y1="133" x2="163" y2="148" stroke={p.sepia} strokeWidth="1" />
        </g>

        {/* Continuous dotted trail entering from right seam and leading to left seam */}
        <path d="M198 156 C182 156 172 174 154 186 C136 196 116 174 102 162" fill="none" stroke={p.accent} strokeWidth="1.6" strokeDasharray="3.2 2.6" />
      </g>

      {/* RIGHT ARM: Falling water droplets & stone basin (subtle nod to passing the Hand Wash!) */}
      <g>
        {/* Wall spout & basin */}
        <rect x="252" y="122" width="26" height="44" fill={"url(#" + idPrefix + "-hatch)"} stroke={p.sepia} strokeWidth="1.1" />
        <path d="M252 136 H236 Q233 136 233 140" fill="none" stroke={p.ink} strokeWidth="2.1" />
        {/* Falling water drops */}
        <path d="M233 145 C231 149 231 151 233 151 C235 151 235 149 233 145 Z" fill={p.accent} />
        <path d="M233 155 C231 159 231 161 233 161 C235 161 235 159 233 155 Z" fill={p.accent} fillOpacity="0.8" />
        <path d="M220 166 Q235 178 250 166 Z" fill={p.accentWash} stroke={p.ink} strokeWidth="1.4" />
        {/* Ripple lines in basin */}
        <path d="M225 168 Q235 171 245 168" fill="none" stroke={p.sepia} strokeWidth="0.9" />
        {/* Dotted trail passing the basin leftward toward center seam */}
        <path d="M268 180 C248 186 224 180 202 156" fill="none" stroke={p.accent} strokeWidth="1.6" strokeDasharray="3.2 2.6" />
      </g>

      {/* BOTTOM ARM: Ground-level stone flagstones + vertical newel post (anchors "bottom level") */}
      <g>
        {/* Perspective flagstones */}
        <path d="M114 214 H186 M114 232 H186 M114 252 H186 M114 274 H186" stroke={p.sepia} strokeWidth="0.9" strokeOpacity="0.65" />
        <path d="M132 214 L122 274 M150 214 L150 274 M168 214 L178 274" stroke={p.sepia} strokeWidth="0.9" strokeOpacity="0.65" />
        {/* Carved wooden/stone bottom banister post & down-pointing plumb bob */}
        <rect x="142" y="216" width="16" height="44" fill={p.accentWash} stroke={p.ink} strokeWidth="1.5" />
        <circle cx="150" cy="212" r="6" fill={p.paperTint} stroke={p.ink} strokeWidth="1.4" />
        <path d="M150 264 L145 278 L150 284 L155 278 Z" fill={p.accent} stroke={p.ink} strokeWidth="1" />
      </g>

      {/* LEFT ARM: Zoomed-in engraving of the BOTTOM-MOST STAIR STEP + subtle crimson X flush beside it */}
      <g>
        {/* Stair riser cutaway (3 descending steps ending at floor) */}
        <path
          d="M94 118 H74 V136 H54 V156 H32 V176 H14"
          fill="none"
          stroke={p.ink}
          strokeWidth="2.1"
        />
        <polygon points="94,118 94,176 32,176 32,156 54,156 54,136 74,136 74,118" fill={"url(#" + idPrefix + "-crosshatch)"} />
        {/* Floor line */}
        <line x1="12" y1="176" x2="96" y2="176" stroke={p.ink} strokeWidth="1.6" />
        {/* Subtle engraved X tucked flush beside the bottom-most riser */}
        <g transform="translate(23, 166)">
          <circle cx="0" cy="0" r="8.5" fill={p.accentWash} stroke={p.accent} strokeWidth="1.1" strokeDasharray="2 1.6" />
          <path d="M-4.5 -4.5 L4.5 4.5 M4.5 -4.5 L-4.5 4.5" stroke={p.accent} strokeWidth="2.4" />
        </g>
        {/* Dotted trail arriving from center seam down to the X */}
        <path d="M98 162 C80 170 62 184 36 178 C29 176 26 174 24 172" fill="none" stroke={p.accent} strokeWidth="1.6" strokeDasharray="3.2 2.6" />
      </g>
    </g>
  );
}

/**
 * BOX β (6B) — SEPARATE SUNDAY SCHOOL BUILDING (INSIDE)
 * Cryptic Copperplate Engraving (zero text, zero floor plan, zero ribbons):
 *  - TOP (100..200, 0..100): Two detached roofs separated by a courtyard gap (front big roof hollow, separate rear hall solidly inked)
 *  - CENTER (100..200, 100..200): Single front-facing hall entrance with open wooden doorway & small chalkboard slate visible inside
 *  - RIGHT (200..300, 100..200): Woodcut teaching slate, piece of chalk, open scroll/book & small benches (unmistakably a classroom, zero words!)
 *  - BOTTOM (100..200, 200..300): Courtyard flagstones leading straight to the single front entrance threshold
 *  - LEFT (0..100, 100..200): Quiet indoor wall corner & floor shadow with subtle cobalt X tucked inside the room
 */
function BetaSundaySchoolArtwork({ p, idPrefix }: { p: MapPalette; idPrefix: string }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* TOP ARM: Two detached buildings — main sanctuary hollow in foreground, separate hall inked behind */}
      <g>
        {/* Separate rear building (emphasized in cobalt wash) */}
        <rect x="128" y="26" width="44" height="28" fill={p.accentWash} stroke={p.accent} strokeWidth="1.6" />
        <rect x="128" y="26" width="44" height="28" fill={"url(#" + idPrefix + "-crosshatch)"} />
        <path d="M123 27 L150 14 L177 27 Z" fill={p.accent} fillOpacity="0.82" stroke={p.ink} strokeWidth="1.2" />
        <rect x="145" y="42" width="10" height="12" fill={p.paperTint} stroke={p.ink} strokeWidth="1.1" />

        {/* Clear courtyard gap separating the two buildings */}
        <line x1="116" y1="60" x2="184" y2="60" stroke={p.sepia} strokeWidth="0.9" strokeDasharray="2 2.5" />

        {/* Main sanctuary roof in foreground (hollow wireframe with subtle spire) */}
        <rect x="116" y="68" width="68" height="24" fill={p.paperTint} stroke={p.ink} strokeWidth="1.2" />
        <path d="M112 68 L150 54 L188 68" fill="none" stroke={p.sepia} strokeWidth="1.1" strokeDasharray="3 2" />
        {/* Dotted trail bypassing the main front building to the separate hall behind */}
        <path d="M118 90 C108 72 110 50 128 42" fill="none" stroke={p.accent} strokeWidth="1.5" strokeDasharray="3 2.5" />
      </g>

      {/* CENTER PIECE: Single front-facing entrance of the detached hall */}
      <g>
        {/* Hall facade */}
        <rect x="112" y="114" width="76" height="74" fill={"url(#" + idPrefix + "-hatch)"} stroke={p.ink} strokeWidth="1.5" />
        {/* Roof eave */}
        <path d="M106 114 L150 102 L194 114 Z" fill={p.accentWash} stroke={p.ink} strokeWidth="1.4" />
        {/* Single centered front doorway */}
        <rect x="136" y="138" width="28" height="50" fill={p.paperTint} stroke={p.ink} strokeWidth="1.8" />
        {/* Double-pane open doors */}
        <path d="M136 138 L143 144 V182 L136 188" fill={p.accentWash} stroke={p.ink} strokeWidth="1.1" />
        <path d="M164 138 L157 144 V182 L164 188" fill={p.accentWash} stroke={p.ink} strokeWidth="1.1" />
        {/* Flanking shuttered classroom windows */}
        <rect x="118" y="142" width="12" height="16" fill={p.paperTint} stroke={p.sepia} strokeWidth="1.1" />
        <line x1="124" y1="142" x2="124" y2="158" stroke={p.sepia} strokeWidth="0.8" />
        <rect x="170" y="142" width="12" height="16" fill={p.paperTint} stroke={p.sepia} strokeWidth="1.1" />
        <line x1="176" y1="142" x2="176" y2="158" stroke={p.sepia} strokeWidth="0.8" />

        {/* Dotted trail entering from bottom threshold and branching inside to left & right */}
        <path d="M150 198 V162 C150 154 136 152 102 152" fill="none" stroke={p.accent} strokeWidth="1.6" strokeDasharray="3.2 2.6" />
        <path d="M150 162 C164 156 180 152 198 152" fill="none" stroke={p.accent} strokeWidth="1.4" strokeDasharray="3 2.6" />
      </g>

      {/* RIGHT ARM: Classroom slate/chalkboard + open book + wooden bench (cryptic Sunday School cue) */}
      <g>
        {/* Framed wooden chalkboard */}
        <rect x="218" y="116" width="60" height="36" rx="1.5" fill={p.accentWash} stroke={p.ink} strokeWidth="1.8" />
        <rect x="223" y="121" width="50" height="26" fill={p.ink} fillOpacity="0.84" />
        {/* Faint chalk geometry/lines on board (zero words!) */}
        <path d="M230 130 H248 M230 136 H262 M230 142 H242" stroke={p.paperTint} strokeWidth="1.1" strokeOpacity="0.7" />
        <circle cx="261" cy="130" r="4" fill="none" stroke={p.paperTint} strokeWidth="1" strokeOpacity="0.75" />
        {/* Chalk ledge & chalk stick */}
        <line x1="216" y1="152" x2="280" y2="152" stroke={p.ink} strokeWidth="2.2" />
        <rect x="256" y="149" width="10" height="2.6" fill={p.paperTint} stroke={p.ink} strokeWidth="0.7" />

        {/* Small wooden classroom bench below */}
        <rect x="222" y="166" width="52" height="6" fill={p.accentWash} stroke={p.ink} strokeWidth="1.3" />
        <line x1="228" y1="172" x2="226" y2="184" stroke={p.ink} strokeWidth="1.6" />
        <line x1="268" y1="172" x2="270" y2="184" stroke={p.ink} strokeWidth="1.6" />
        <path d="M202 152 C210 152 214 162 222 166" fill="none" stroke={p.accent} strokeWidth="1.4" strokeDasharray="3 2.5" />
      </g>

      {/* BOTTOM ARM: Open courtyard approach path leading straight up to the single front door */}
      <g>
        <path d="M132 288 L142 204 M168 288 L158 204" stroke={p.ink} strokeWidth="1.4" />
        <path d="M135 270 H165 M138 250 H162 M140 230 H160 M142 212 H158" stroke={p.sepia} strokeWidth="0.9" strokeOpacity="0.65" />
        {/* Small compass chevron pointing north into the entrance */}
        <path d="M150 278 V204" stroke={p.accent} strokeWidth="1.7" strokeDasharray="3.2 2.6" />
        <path d="M144 222 L150 212 L156 222" fill="none" stroke={p.accent} strokeWidth="1.6" />
      </g>

      {/* LEFT ARM: Quiet indoor room corner with subtle cobalt X tucked on the floor */}
      <g>
        {/* Perspective indoor corner (two walls meeting + floor baseboard) */}
        <line x1="46" y1="112" x2="46" y2="164" stroke={p.ink} strokeWidth="1.6" />
        <line x1="46" y1="164" x2="12" y2="186" stroke={p.ink} strokeWidth="1.5" />
        <line x1="46" y1="164" x2="94" y2="182" stroke={p.ink} strokeWidth="1.5" />
        {/* Shaded left wall */}
        <polygon points="12,112 46,112 46,164 12,186" fill={"url(#" + idPrefix + "-hatch)"} />
        {/* Subtle cobalt X nestled in the indoor corner */}
        <g transform="translate(48, 174)">
          <circle cx="0" cy="0" r="8.5" fill={p.accentWash} stroke={p.accent} strokeWidth="1.1" strokeDasharray="2 1.6" />
          <path d="M-4.5 -4.5 L4.5 4.5 M4.5 -4.5 L-4.5 4.5" stroke={p.accent} strokeWidth="2.4" />
        </g>
        <path d="M98 152 C80 152 68 164 56 172" fill="none" stroke={p.accent} strokeWidth="1.6" strokeDasharray="3.2 2.6" />
      </g>
    </g>
  );
}

/**
 * BOX γ (6C) — NARROW RIGHT-SIDE GAP OF THE MAIN CHURCH
 * Cryptic Copperplate Engraving (zero text, zero floor plan, zero ribbons):
 *  - TOP (100..200, 0..100): Open sky & clouds framed tightly between two tall parallel roof edges (open-air narrow gap!)
 *  - CENTER (100..200, 100..200): Dramatic one-point perspective tight alley squeezed between the tall church wall & compound wall
 *  - LEFT (0..100, 100..200): Outer wall showing 3 side doors in a row (directly echoing the hand-drawn sketch!)
 *  - RIGHT (200..300, 100..200): Right-hand compass sliver (pointing strictly right of main face) + cobweb & wild weeds (rarely used!)
 *  - BOTTOM (100..200, 200..300): Tight ground-level gap between two wall bases with subtle amber-gold X squeezed in the passage
 */
function GammaRightGapArtwork({ p, idPrefix }: { p: MapPalette; idPrefix: string }) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {/* TOP ARM: Narrow strip of open sky & sunbeams squeezed between two tall wall parapets */}
      <g>
        {/* Left tall church roof parapet */}
        <rect x="108" y="10" width="28" height="86" fill={"url(#" + idPrefix + "-crosshatch)"} stroke={p.ink} strokeWidth="1.5" />
        {/* Right tall compound wall */}
        <rect x="164" y="10" width="28" height="86" fill={"url(#" + idPrefix + "-hatch)"} stroke={p.ink} strokeWidth="1.5" />
        {/* Open sky strip in the narrow center gap */}
        <path d="M140 28 Q150 22 160 28" fill="none" stroke={p.sepia} strokeWidth="1.1" />
        <path d="M138 42 Q146 37 154 42 Q159 39 162 43" fill="none" stroke={p.sepia} strokeWidth="1" />
        {/* Sunbeams angling down into the narrow passage */}
        <line x1="144" y1="48" x2="150" y2="94" stroke={p.accent} strokeWidth="1.1" strokeOpacity="0.65" strokeDasharray="3 2.5" />
        <line x1="156" y1="48" x2="152" y2="94" stroke={p.accent} strokeWidth="1.1" strokeOpacity="0.65" strokeDasharray="3 2.5" />
      </g>

      {/* CENTER PIECE: Dramatic one-point perspective tight alley between two walls */}
      <g>
        {/* Left receding church wall */}
        <polygon points="102,102 140,126 140,178 102,198" fill={"url(#" + idPrefix + "-crosshatch)"} stroke={p.ink} strokeWidth="1.6" />
        {/* Right receding compound wall */}
        <polygon points="198,102 160,126 160,178 198,198" fill={"url(#" + idPrefix + "-hatch)"} stroke={p.ink} strokeWidth="1.6" />
        {/* Masonry lines converging into the narrow gap */}
        <line x1="102" y1="130" x2="140" y2="142" stroke={p.sepia} strokeWidth="0.9" />
        <line x1="102" y1="164" x2="140" y2="160" stroke={p.sepia} strokeWidth="0.9" />
        <line x1="198" y1="130" x2="160" y2="142" stroke={p.sepia} strokeWidth="0.9" />
        <line x1="198" y1="164" x2="160" y2="160" stroke={p.sepia} strokeWidth="0.9" />
        {/* Narrow floor strip & dotted trail going straight down the passage */}
        <polygon points="140,178 160,178 186,198 114,198" fill={p.accentWash} stroke={p.sepia} strokeWidth="1" />
        <path d="M150 132 V198" stroke={p.accent} strokeWidth="1.7" strokeDasharray="3.2 2.6" />
      </g>

      {/* LEFT ARM: Outer church wall elevation showing 3 side doors in a row (matches sketch!) */}
      <g>
        <rect x="14" y="118" width="80" height="62" fill={"url(#" + idPrefix + "-hatch)"} stroke={p.ink} strokeWidth="1.5" />
        {/* 3 matching side doors */}
        {[24, 48, 72].map((dx) => (
          <g key={dx}>
            <rect x={dx} y="146" width="12" height="34" fill={p.paperTint} stroke={p.ink} strokeWidth="1.4" />
            <circle cx={dx + 9} cy="164" r="1.1" fill={p.accent} />
          </g>
        ))}
        {/* Horizontal sill line */}
        <line x1="12" y1="180" x2="96" y2="180" stroke={p.ink} strokeWidth="1.8" />
        {/* Subtle arrow pointing right along the 3-door wall into the narrow gap */}
        <path d="M22 132 H88" stroke={p.accent} strokeWidth="1.5" strokeDasharray="3 2.5" />
        <path d="M81 127 L89 132 L81 137" fill="none" stroke={p.accent} strokeWidth="1.5" />
      </g>

      {/* RIGHT ARM: Cobweb + wild grass tufts (rarely used!) + bold right-pointing compass needle */}
      <g>
        {/* Cobweb tucked into top-right corner (encodes "seldom walked / unused") */}
        <g stroke={p.sepia} strokeWidth="0.85" fill="none" strokeOpacity="0.75">
          <line x1="288" y1="112" x2="246" y2="112" />
          <line x1="288" y1="112" x2="254" y2="132" />
          <line x1="288" y1="112" x2="268" y2="146" />
          <line x1="288" y1="112" x2="288" y2="152" />
          <path d="M274 112 Q276 122 288 126" />
          <path d="M262 112 Q266 128 288 138" />
          <path d="M250 112 Q258 136 288 150" />
        </g>

        {/* Right-pointing compass pointer (encodes "right side") */}
        <g transform="translate(238, 152)">
          <circle cx="0" cy="0" r="16" fill={p.paperTint} stroke={p.sepia} strokeWidth="1" />
          <polygon points="0,-5 18,0 0,5" fill={p.accent} stroke={p.ink} strokeWidth="1" />
          <polygon points="0,-4 -13,0 0,4" fill={p.paperTint} stroke={p.ink} strokeWidth="1" />
          <circle cx="0" cy="0" r="2.2" fill={p.ink} />
        </g>

        {/* Untrodden grass / weed tufts at ground */}
        <path d="M214 184 Q212 174 208 171 M214 184 Q216 172 220 170 M214 184 Q218 176 224 176" fill="none" stroke={p.sepia} strokeWidth="1.2" />
        <path d="M264 184 Q262 174 258 172 M264 184 Q266 172 271 170" fill="none" stroke={p.sepia} strokeWidth="1.2" />
      </g>

      {/* BOTTOM ARM: Tight ground gap between two masonry wall bases + subtle amber-gold X squeezed inside */}
      <g>
        {/* Left & right heavy masonry wall bases squeezing the passage */}
        <rect x="110" y="206" width="24" height="80" fill={"url(#" + idPrefix + "-crosshatch)"} stroke={p.ink} strokeWidth="1.6" />
        <rect x="166" y="206" width="24" height="80" fill={"url(#" + idPrefix + "-hatch)"} stroke={p.ink} strokeWidth="1.6" />
        {/* Dotted trail arriving from center seam down to the X */}
        <path d="M150 202 V252" stroke={p.accent} strokeWidth="1.7" strokeDasharray="3.2 2.6" />
        {/* Subtle X squeezed inside the narrow gap */}
        <g transform="translate(150, 264)">
          <circle cx="0" cy="0" r="9.5" fill={p.accentWash} stroke={p.accent} strokeWidth="1.2" strokeDasharray="2 1.6" />
          <path d="M-5 -5 L5 5 M5 -5 L-5 5" stroke={p.accent} strokeWidth="2.5" />
        </g>
      </g>
    </g>
  );
}

/**
 * Renders either a SINGLE 100x100 jigsaw piece (for a card back) or the FULL 300x300
 * assembled cross map (for the Organizer Preview tab).
 */
export function TreasureMapJigsawSvg({
  boxKey,
  slot,
  className = "w-full h-full block",
  uidSuffix = "main"
}: {
  boxKey: BoxKey;
  /** Omit slot to render the entire 300x300 assembled cross. */
  slot?: CrossSlot;
  className?: string;
  uidSuffix?: string;
}) {
  const palette = PALETTES[boxKey];
  const viewBox = slot ? CROSS_SLOT_VIEWBOX[slot] : "0 0 300 300";
  const idPrefix = "tm-" + boxKey + "-" + (slot ?? "full") + "-" + uidSuffix;

  return (
    <svg
      viewBox={viewBox}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      shapeRendering="geometricPrecision"
    >
      <SharedCopperplateFrame p={palette} idPrefix={idPrefix} />
      {boxKey === "alpha" && <AlphaBackStairsArtwork p={palette} idPrefix={idPrefix} />}
      {boxKey === "beta" && <BetaSundaySchoolArtwork p={palette} idPrefix={idPrefix} />}
      {boxKey === "gamma" && <GammaRightGapArtwork p={palette} idPrefix={idPrefix} />}

      {/* Faint preview-only seam lines when viewing full assembled map */}
      {!slot && (
        <g stroke="#000000" strokeOpacity="0.18" strokeWidth="0.8" strokeDasharray="4 3" fill="none">
          <line x1="100" y1="0" x2="100" y2="300" />
          <line x1="200" y1="0" x2="200" y2="300" />
          <line x1="0" y1="100" x2="300" y2="100" />
          <line x1="0" y1="200" x2="300" y2="200" />
        </g>
      )}
    </svg>
  );
}
