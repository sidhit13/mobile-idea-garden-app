/** Clumps of grass along the front of the garden. */
const GRASS_COUNT = 18;
/** The grass's height when there are no plants to measure against, and the most it can grow. */
const DEFAULT_GRASS_HEIGHT = 70;
const MAX_GRASS_HEIGHT = 240;
/** Room left between the lowest plant and the tops of the grass. */
const GRASS_CLEARANCE = 6;

/**
 * Frames the garden with native plants that aren't ideas: a black willow at each edge of the sky,
 * and tall little bluestem along the front of the ground, as if close to the viewer. The left
 * willow has an owl on its inner limb, shown only at night (another owl flies by as a visitor). Nothing here can be tapped. The grass stands in
 * front of the boxes but stops below the front box's plants.
 */
export function addScenery(sky: HTMLElement, ground: HTMLElement): void {
  const willows = ["left", "right"].map((side) => {
    const willow = document.createElement("div");
    willow.className = `willow willow-${side}`;
    willow.setAttribute("aria-hidden", "true");
    // The owl sits on top of the tree rather than inside its drawing, so the night dimming that
    // darkens the tree leaves its eyes bright.
    willow.innerHTML = WILLOW_ART + (side === "left" ? OWL_ART : "");
    return willow;
  });
  // In front of the clouds, but behind the rain and the overcast haze.
  const rain = sky.querySelector(".rain");
  willows.forEach((willow) => sky.insertBefore(willow, rain));

  const grass = document.createElement("div");
  grass.className = "meadow-grass";
  grass.setAttribute("aria-hidden", "true");
  for (let index = 0; index < GRASS_COUNT; index++) {
    grass.append(grassClump(((index + 0.5) * 100) / GRASS_COUNT, index));
  }
  ground.append(grass);
  fitGrassBelowPlants(grass, ground);
}

/**
 * Grows the grass from the bottom of the garden up to just below the lowest plant or box label, so
 * it always reaches the front box without hiding any idea. Measured again whenever the garden changes size.
 */
function fitGrassBelowPlants(grass: HTMLElement, ground: HTMLElement): void {
  const fit = () => {
    const plantBottoms = [...ground.querySelectorAll(".scene-plant svg, .bed-label")].map(restingBottom);
    const room =
      plantBottoms.length === 0
        ? DEFAULT_GRASS_HEIGHT
        : ground.getBoundingClientRect().bottom - Math.max(...plantBottoms) - GRASS_CLEARANCE;
    grass.style.setProperty("--grass-height", `${Math.round(Math.min(Math.max(room, 0), MAX_GRASS_HEIGHT))}px`);
  };
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(fit).observe(ground);
  }
}

function grassClump(percentAcross: number, index: number): HTMLElement {
  const clump = document.createElement("i");
  clump.style.setProperty("--x", `${percentAcross}%`);
  // Clumps of slightly different heights, so the front edge isn't a straight line.
  clump.style.setProperty("--height", `${0.8 + ((index * 7) % 5) * 0.05}`);
  // Uneven timing, so the clumps don't sway in step.
  clump.style.setProperty("--delay", `${-((index * 0.7) % 2.4).toFixed(1)}s`);
  clump.innerHTML = LITTLE_BLUESTEM_ART;
  return clump;
}

/** Where the willow's leaf sprays hang, as circles in the drawing's 100 × 170 grid. */
const WILLOW_CLUSTERS = [
  { x: 30, y: 74, radius: 20 },
  { x: 74, y: 62, radius: 20 },
  { x: 50, y: 44, radius: 24 },
  { x: 22, y: 50, radius: 16 },
  { x: 80, y: 36, radius: 16 },
  { x: 56, y: 20, radius: 16 },
];
const LEAVES_PER_CLUSTER = 22;

/**
 * A black willow's open crown: a dark mass at the heart of each cluster, covered in slim leaves
 * that hang mostly downward. Positions come from a fixed formula, so the tree looks the same every time.
 */
function willowCrown(): string {
  const shade = ["willow-leaves", "willow-leaves-dark", "willow-leaves-light"];
  const parts = WILLOW_CLUSTERS.map(
    ({ x, y, radius }) => `<ellipse class="willow-leaves-dark" cx="${x}" cy="${y}" rx="${radius * 0.7}" ry="${radius * 0.55}" />`,
  );
  WILLOW_CLUSTERS.forEach(({ x, y, radius }, cluster) => {
    for (let leaf = 0; leaf < LEAVES_PER_CLUSTER; leaf++) {
      const step = cluster * LEAVES_PER_CLUSTER + leaf;
      const angle = step * 2.4;
      const distance = radius * Math.sqrt(((leaf * 7) % LEAVES_PER_CLUSTER) / LEAVES_PER_CLUSTER);
      const leafX = (x + Math.cos(angle) * distance).toFixed(1);
      const leafY = (y + Math.sin(angle) * distance * 0.85).toFixed(1);
      const tilt = ((step * 37) % 50) - 25;
      parts.push(
        `<ellipse class="${shade[step % 3]}" cx="${leafX}" cy="${leafY}" rx="1.6" ry="6" transform="rotate(${tilt} ${leafX} ${leafY})" />`,
      );
    }
  });
  return parts.join("");
}

// A black willow: a dark, furrowed trunk that leans and forks into an open, uneven crown of
// narrow, drooping leaves. Drawn leaning right; the right-hand willow is flipped so both lean inward.
const WILLOW_ART = `<svg viewBox="0 0 100 170" class="willow-art">
  <path class="willow-bark" d="M34 170 C 37 140 36 118 42 98 C 45 86 46 74 42 60 L 46 58 C 51 72 52 84 50 96 C 58 84 66 74 72 60 L 76 62 C 72 78 62 92 54 108 C 50 128 50 148 52 170 Z" />
  <path class="willow-limb" d="M44 88 C 36 80 28 76 22 66 M58 74 C 58 60 56 46 54 30 M47 64 C 46 56 44 50 40 44" />
  <g class="willow-crown">${willowCrown()}</g>
</svg>`;

// A small barred owl: ear tufts, a pale facial disk, round amber eyes that blink, and a striped belly.
// It gazes off toward the garden rather than at the viewer, and turns its head now and then.
const OWL_ART = `<svg viewBox="0 0 24 30" class="willow-owl">
  <ellipse class="owl-body" cx="12" cy="19" rx="8.5" ry="10" />
  <ellipse class="owl-belly" cx="12" cy="21.5" rx="5.2" ry="6.5" />
  <path class="owl-bars" d="M9 19 l1.5 1 1.5 -1 1.5 1 1.5 -1 M9 22.5 l1.5 1 1.5 -1 1.5 1 1.5 -1 M9.5 26 l1.2 .8 1.3 -.8 1.3 .8 1.2 -.8" />
  <path class="owl-feet" d="M9.5 29 l-1 1.2 M10.5 29 v1.4 M13.5 29 v1.4 M14.5 29 l1 1.2" />
  <g class="owl-head">
    <path class="owl-body" d="M4.5 4 L7.5 7.5 L16.5 7.5 L19.5 4 L19.8 13 C 19.8 17 16.5 18.5 12 18.5 C 7.5 18.5 4.2 17 4.2 13 Z" />
    <circle class="owl-disk" cx="8.6" cy="11.5" r="3.6" />
    <circle class="owl-disk" cx="15.4" cy="11.5" r="3.6" />
    <circle class="owl-eye" cx="8.6" cy="11.5" r="2.2" />
    <circle class="owl-eye" cx="15.4" cy="11.5" r="2.2" />
    <g class="owl-pupils"><circle cx="9.6" cy="11.3" r="1.1" /><circle cx="16.4" cy="11.3" r="1.1" /></g>
    <g class="owl-lids"><ellipse cx="8.6" cy="11.5" rx="2.5" ry="2.5" /><ellipse cx="15.4" cy="11.5" rx="2.5" ry="2.5" /></g>
    <path class="owl-beak" d="M11 13.2 L12 15.6 L13 13.2 Z" />
  </g>
</svg>`;

// Little bluestem: upright blue-green blades turning copper in fall, with fluffy silver seed tufts.
// It stretches to whatever height the grass needs, with blades that stay the same thickness.
const LITTLE_BLUESTEM_ART = `<svg viewBox="0 0 30 36" preserveAspectRatio="none" class="bluestem">
  <path class="bluestem-blade" d="M15 36 C 14 26 10 18 6 10 M15 36 C 15 24 15 14 14 4 M15 36 C 17 26 20 18 25 11 M15 36 C 13 30 8 26 2 23 M15 36 C 18 30 23 27 29 25" />
  <path class="bluestem-copper" d="M15 36 C 13 26 12 18 10 8 M15 36 C 17 26 18 16 20 6" />
  <path class="bluestem-seed" d="M10 8 L 9.4 5 M14 4 L 14 1 M20 6 L 20.6 3" />
</svg>`;

/**
 * Where an element's bottom edge sits once it's done moving: plants start lower down while they grow
 * in, and measuring them then would leave the grass too short.
 */
function restingBottom(item: Element): number {
  const [, shiftDown = "0"] = getComputedStyle(item).translate.split(" ");
  return item.getBoundingClientRect().bottom - (parseFloat(shiftDown) || 0);
}
