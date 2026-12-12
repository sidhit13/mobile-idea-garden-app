import type { GardenPlant } from "./ideaStore";

/** After this many waterings a plant stops adding new pieces and only grows a little larger. */
export const FULL_GROWTH_WATERINGS = 8;
const MAX_EXTRA_SCALE = 0.2;
const BASE_X = 60;
const BASE_Y = 108;

/** Draws a plant as SVG markup. Each watering adds a bloom, spike, or acorn. */
export function plantSvg(kind: GardenPlant, waterings: number, label: string): string {
  const pieces = Math.min(waterings, FULL_GROWTH_WATERINGS);
  return `<svg class="plant plant-${kind}" viewBox="0 0 120 120" role="img" aria-label="${escapeAttribute(label)}">
    <ellipse class="soil" cx="${BASE_X}" cy="${BASE_Y + 2}" rx="30" ry="6" />
    <g transform="translate(${BASE_X} ${BASE_Y}) scale(${plantScale(waterings)})">${drawPlant(kind, pieces)}</g>
  </svg>`;
}

/** How large the plant is drawn: it fills out over the first waterings, then keeps growing slowly. */
export function plantScale(waterings: number): number {
  const visible = Math.min(waterings, FULL_GROWTH_WATERINGS);
  const extra = Math.min(Math.max(waterings - FULL_GROWTH_WATERINGS, 0) * 0.02, MAX_EXTRA_SCALE);
  return round(0.75 + (0.25 * visible) / FULL_GROWTH_WATERINGS + extra);
}

function drawPlant(kind: GardenPlant, pieces: number): string {
  switch (kind) {
    case "violet":
      return violet(pieces);
    case "coneflower":
      return coneflower(pieces);
    case "blazingStar":
      return blazingStar(pieces);
    case "burOak":
      return burOak(pieces);
    case "wildflower":
      return wildflowers(pieces);
  }
}

/** Spreads pieces out from the middle: 0, then left, right, further left, further right… */
function fanOffset(index: number, spacing: number): number {
  if (index === 0) {
    return 0;
  }
  const side = index % 2 === 1 ? -1 : 1;
  return side * Math.ceil(index / 2) * spacing;
}

// Common violet: a low rosette of heart-shaped leaves, with one small violet flower per watering.

const HEART_LEAF = "M0 0 C -9 -4 -11 -15 -5 -17 C -2 -18 0 -15 0 -13 C 0 -15 2 -18 5 -17 C 11 -15 9 -4 0 0 Z";
const VIOLET_LEAF_ANGLES = [-62, -30, 0, 30, 62];

function violet(pieces: number): string {
  const leafCount = pieces === 0 ? 2 : Math.min(3 + Math.ceil(pieces / 2), VIOLET_LEAF_ANGLES.length);
  const leaves = VIOLET_LEAF_ANGLES.slice(0, leafCount)
    .sort((a, b) => Math.abs(b) - Math.abs(a))
    .map((angle) => {
      const length = 12 - Math.abs(angle) * 0.06;
      return `<g transform="rotate(${angle})">
        <path class="stem thin" d="M0 0 L0 ${round(-length)}" />
        <path class="leaf heart-leaf" d="${HEART_LEAF}" transform="translate(0 ${round(-length + 4)})" />
      </g>`;
    });
  const flowers: string[] = [];
  for (let index = 0; index < pieces; index++) {
    const x = fanOffset(index, 9);
    const y = -(34 - Math.abs(x) * 0.25 + (index % 3) * 3);
    flowers.push(
      `<path class="stem thin" d="M0 0 Q ${round(x * 0.4)} ${round(y * 0.7)} ${x} ${y}" />`,
      `<g class="violet-flower" transform="translate(${x} ${y}) rotate(${fanOffset(index, 6)})">
        <ellipse class="violet-petal" cx="-3.4" cy="-4.2" rx="3.4" ry="5" transform="rotate(-22 -3.4 -4.2)" />
        <ellipse class="violet-petal" cx="3.4" cy="-4.2" rx="3.4" ry="5" transform="rotate(22 3.4 -4.2)" />
        <ellipse class="violet-petal" cx="-5" cy="0.6" rx="2.8" ry="4.4" transform="rotate(-72 -5 0.6)" />
        <ellipse class="violet-petal" cx="5" cy="0.6" rx="2.8" ry="4.4" transform="rotate(72 5 0.6)" />
        <ellipse class="violet-petal violet-lip" cx="0" cy="4" rx="4" ry="4.4" />
        <circle class="violet-eye" r="1.8" /><circle class="flower-center" r="0.9" />
      </g>`,
    );
  }
  return leaves.join("") + flowers.join("");
}

// Purple coneflower: tall stems, each topped with drooping pink-purple petals around a spiky orange cone.

/** Where each bloom sits, in the order they appear, staggered so heads never overlap. */
const CONEFLOWER_SPOTS: [number, number][] = [
  [0, -80], [-16, -68], [16, -72], [-32, -56], [32, -58], [-14, -48], [14, -52], [0, -62],
];

function coneflower(pieces: number): string {
  const basalLeaves = `<ellipse class="leaf" cx="-8" cy="-10" rx="12" ry="3.4" transform="rotate(-50 -8 -10)" />
    <ellipse class="leaf" cx="8" cy="-12" rx="12" ry="3.4" transform="rotate(50 8 -12)" />`;
  if (pieces === 0) {
    return `<path class="stem" d="M0 0 L0 -18" />${basalLeaves}`;
  }
  const stems: string[] = [];
  const heads: string[] = [];
  for (const [x, y] of CONEFLOWER_SPOTS.slice(0, pieces)) {
    const leafX = round(x * 0.3 + (x < 0 ? -3 : 3));
    const leafY = round(y * 0.4);
    stems.push(
      `<path class="stem" d="M0 0 Q ${round(x * 0.15)} ${round(y * 0.5)} ${x} ${y}" />`,
      `<ellipse class="leaf" cx="${leafX}" cy="${leafY}" rx="6" ry="1.9" transform="rotate(${x < 0 ? 35 : -35} ${leafX} ${leafY})" />`,
    );
    heads.push(coneflowerHead(x, y));
  }
  return basalLeaves + stems.join("") + heads.join("");
}

function coneflowerHead(x: number, y: number): string {
  const petals: string[] = [];
  // Petals hang down and outward from the cone, the coneflower's signature droop.
  for (let step = 0; step < 7; step++) {
    const angle = -75 + step * 25;
    const radians = (angle * Math.PI) / 180;
    const cx = round(Math.sin(radians) * 6.5);
    const cy = round(Math.cos(radians) * 6 + 1);
    petals.push(`<ellipse class="coneflower-petal" cx="${cx}" cy="${cy}" rx="2.1" ry="6.2" transform="rotate(${-angle} ${cx} ${cy})" />`);
  }
  return `<g class="coneflower-head" transform="translate(${x} ${y})">
    ${petals.join("")}
    <path class="cone" d="M-5.5 0 Q -5.5 -8 0 -8.5 Q 5.5 -8 5.5 0 Z" />
    <circle class="cone-spike" cx="-2.4" cy="-3" r="0.9" /><circle class="cone-spike" cx="1.6" cy="-5.4" r="0.9" />
    <circle class="cone-spike" cx="2.8" cy="-1.8" r="0.9" /><circle class="cone-spike" cx="-0.6" cy="-6.6" r="0.8" />
  </g>`;
}

// Prairie blazing star: grassy leaves at the base and tall spikes of fluffy purple flowers, one spike per watering.

function blazingStar(pieces: number): string {
  const tuftAngles = pieces === 0 ? [-20, 0, 18] : [-34, -18, -6, 6, 18, 32];
  const tuft = tuftAngles
    .map((angle) => `<path class="grass" d="M0 0 Q ${round(angle * 0.25)} -12 ${round(angle * 0.55)} ${round(-24 + Math.abs(angle) * 0.2)}" />`)
    .join("");
  if (pieces === 0) {
    return `${tuft}<ellipse class="blazing-tuft" cx="0" cy="-27" rx="2.4" ry="3.6" />`;
  }
  const spikes: string[] = [];
  for (let index = 0; index < pieces; index++) {
    const x = fanOffset(index, 9);
    const height = 84 - Math.abs(x) * 0.6 - (index % 2) * 6;
    spikes.push(blazingSpike(x, height));
  }
  return tuft + spikes.join("");
}

function blazingSpike(x: number, height: number): string {
  const tufts: string[] = [];
  // Flowers cover the top half of the spike and open from the top down, so they shrink toward the tip.
  const flowerStart = height * 0.45;
  for (let step = 0; step <= 9; step++) {
    const along = flowerStart + ((height - flowerStart) * step) / 9;
    const pointX = round(x * (along / height));
    const width = round(3.3 - step * 0.2);
    tufts.push(`<ellipse class="blazing-tuft" cx="${pointX}" cy="${round(-along)}" rx="${width}" ry="3" />`);
  }
  return `<g class="spike">
    <path class="stem thin" d="M0 0 L${x} ${round(-height)}" />
    ${tufts.join("")}
  </g>`;
}

// Bur oak: a sturdy trunk under a broad, spreading crown, with one acorn per watering.

/** The crown is wider than it is tall, like an open-grown prairie bur oak. */
const OAK_CROWN: [number, number, number][] = [
  [-36, -40, 11], [36, -42, 11], [-22, -46, 15], [22, -48, 15], [0, -50, 19], [-10, -62, 14], [12, -62, 14],
];
const ACORN_SPOTS: [number, number][] = [
  [-8, -44], [12, -52], [-26, -40], [26, -42], [0, -62], [-16, -56], [36, -38], [6, -40],
];

function burOak(pieces: number): string {
  if (pieces === 0) {
    // A seedling with the bur oak's deeply lobed leaves.
    return `<path class="stem" d="M0 0 L0 -22" />
      <g transform="translate(-1 -18) rotate(-40)">${oakLeaf()}</g>
      <g transform="translate(1 -22) rotate(35)">${oakLeaf()}</g>`;
  }
  const crown = OAK_CROWN.map(([cx, cy, radius]) => `<circle class="oak-crown" cx="${cx}" cy="${cy}" r="${radius}" />`).join("");
  const highlights = `<circle class="oak-highlight" cx="-10" cy="-64" r="7" /><circle class="oak-highlight" cx="-26" cy="-50" r="5" /><circle class="oak-highlight" cx="16" cy="-58" r="5" />`;
  const acorns = ACORN_SPOTS.slice(0, pieces)
    .map(([cx, cy]) => `<g class="acorn" transform="translate(${cx} ${cy})">
        <ellipse class="acorn-nut" cx="0" cy="2" rx="3.4" ry="4.2" />
        <path class="acorn-cap" d="M-4.4 0.6 Q -4.4 -4 0 -4 Q 4.4 -4 4.4 0.6 Z" />
      </g>`)
    .join("");
  return `<path class="trunk" d="M-2 -22 L-24 -38 M2 -22 L24 -40 M0 -24 L0 -46" />
    <path class="trunk-fill" d="M-6 0 Q -4 -12 -3.5 -26 L3.5 -26 Q 4 -12 6 0 Z" />
    ${crown}${highlights}${acorns}`;
}

function oakLeaf(): string {
  // A wavy-edged leaf, wider at the tip like a bur oak leaf.
  return `<path class="leaf" d="M0 0 C -3 -2 -2 -4 -4 -5 C -6 -7 -3 -8 -5 -10 C -7 -13 -3 -14 0 -14 C 3 -14 7 -13 5 -10 C 3 -8 6 -7 4 -5 C 2 -4 3 -2 0 0 Z" />`;
}

// Wildflower, for unsorted ideas: grass blades with thin stems of tiny blooms, one stem per watering.

function grassBlades(): string {
  return `<path class="grass" d="M-4 0 Q -8 -14 -14 -24" />
    <path class="grass" d="M0 0 Q 1 -16 -2 -30" />
    <path class="grass" d="M4 0 Q 8 -12 13 -20" />`;
}

function wildflowers(pieces: number): string {
  const stems: string[] = [];
  for (let index = 0; index < pieces; index++) {
    const side = index % 2 === 0 ? 1 : -1;
    const x = round(side * (4 + Math.ceil(index / 2) * 7));
    const y = -(54 - (index % 3) * 8);
    stems.push(
      `<path class="stem thin" d="M0 0 Q ${round(x * 0.3)} ${round(y * 0.6)} ${x} ${y}" />`,
      `<g class="floret" transform="translate(${x} ${y})">
        <circle cx="0" cy="-3.6" r="3.2" /><circle cx="3.4" cy="0" r="3.2" /><circle cx="-3.4" cy="0" r="3.2" /><circle cx="0" cy="3" r="3.2" />
        <circle class="floret-center" r="1.8" />
      </g>`,
    );
  }
  return grassBlades() + stems.join("");
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function escapeAttribute(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
