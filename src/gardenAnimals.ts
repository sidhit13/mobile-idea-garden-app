import type { TimeOfDay, Weather } from "./weather";

/** Animals that pass through the garden one at a time. */
export type Visitor = "butterfly" | "bee" | "bird" | "rabbit" | "snail" | "cat" | "owl";

/** A new visitor comes by this often, so there's usually something moving through the garden. */
export const VISITOR_INTERVAL_MS = 9 * 1000;
/** The first visitor comes right after the garden opens, so there's something to see right away. */
export const FIRST_VISITOR_DELAY_MS = 800;
const FIREFLY_COUNT = 9;
const SEED_COUNT = 7;

/** Which animals fit the weather and time of day. */
export function visitorsFor(weather: Weather, timeOfDay: TimeOfDay): Visitor[] {
  const isNight = timeOfDay === "night";
  const isBright = weather === "sunny" || weather === "partlyCloudy";
  const visitors: Visitor[] = [];
  if (!isNight && isBright) {
    visitors.push("butterfly", "bee");
  }
  if (!isNight && weather !== "rain") {
    visitors.push("bird", "rabbit");
  }
  if (weather === "overcast" || weather === "rain") {
    visitors.push("snail");
  }
  if (isNight && weather !== "rain") {
    visitors.push("cat", "owl");
  }
  return visitors;
}

/** A cat curls up for a nap on sunny afternoons. */
export function catNapsNow(weather: Weather, timeOfDay: TimeOfDay): boolean {
  return weather === "sunny" && timeOfDay === "afternoon";
}

export function firefliesOutNow(timeOfDay: TimeOfDay): boolean {
  return timeOfDay === "night";
}

/** Dandelion seeds drift by during the day, unless rain has grounded them. */
export function seedsDriftNow(weather: Weather, timeOfDay: TimeOfDay): boolean {
  return timeOfDay !== "night" && weather !== "rain";
}

/**
 * Adds the garden's animals to `scene`: fireflies, drifting seeds, and a napping cat that stay while
 * the conditions last, and a visitor every 9 seconds chosen to fit the current weather and time of
 * day. Animals let taps pass through to the plants underneath.
 */
export function addAnimals(scene: HTMLElement, sky: HTMLElement, ground: HTMLElement): { update: () => void } {
  const fireflies = document.createElement("div");
  fireflies.className = "fireflies";
  fireflies.setAttribute("aria-hidden", "true");
  for (let index = 0; index < FIREFLY_COUNT; index++) {
    const firefly = document.createElement("i");
    firefly.style.setProperty("--x", `${8 + ((index * 41) % 84)}%`);
    firefly.style.setProperty("--y", `${15 + ((index * 29) % 75)}%`);
    firefly.style.setProperty("--delay", `${-((index * 1.7) % 6).toFixed(1)}s`);
    fireflies.append(firefly);
  }
  ground.append(fireflies);

  const seeds = document.createElement("div");
  seeds.className = "drifting-seeds";
  seeds.setAttribute("aria-hidden", "true");
  for (let index = 0; index < SEED_COUNT; index++) {
    const seed = document.createElement("i");
    // Spread out in height, speed, and timing so they never drift by in a line.
    seed.style.setProperty("--y", `${10 + ((index * 37) % 70)}%`);
    seed.style.setProperty("--speed", `${14 + ((index * 5) % 9)}s`);
    seed.style.setProperty("--delay", `${-((index * 3.3) % 18).toFixed(1)}s`);
    seeds.append(seed);
  }
  ground.append(seeds);

  let nappingCat: HTMLElement | undefined;

  const update = () => {
    const weather = scene.dataset.weather as Weather;
    const timeOfDay = scene.dataset.time as TimeOfDay;
    fireflies.hidden = !firefliesOutNow(timeOfDay);
    seeds.hidden = !seedsDriftNow(weather, timeOfDay);
    if (catNapsNow(weather, timeOfDay)) {
      nappingCat ??= createNappingCat(ground);
    } else {
      nappingCat?.remove();
      nappingCat = undefined;
    }
  };

  const sendVisitor = () => {
    const choices = visitorsFor(scene.dataset.weather as Weather, scene.dataset.time as TimeOfDay);
    if (choices.length === 0 || prefersReducedMotion()) {
      return;
    }
    const kind = choices[Math.floor(Math.random() * choices.length)];
    const visitor = createVisitor(kind);
    // Birds and owls fly across the sky; everything else crosses the garden.
    (kind === "bird" || kind === "owl" ? sky : ground).append(visitor);
    // The visitor's trip is a CSS animation; once it has left the garden, take it away.
    visitor.addEventListener("animationend", (event) => {
      if (event.target === visitor) {
        visitor.remove();
      }
    });
  };

  const firstVisit = setTimeout(sendVisitor, FIRST_VISITOR_DELAY_MS);
  const timer = setInterval(() => {
    // Stop once this garden has been replaced by another screen.
    if (scene.isConnected) {
      sendVisitor();
    } else {
      clearTimeout(firstVisit);
      clearInterval(timer);
    }
  }, VISITOR_INTERVAL_MS);

  return { update };
}

function createVisitor(kind: Visitor): HTMLElement {
  const visitor = document.createElement("div");
  visitor.className = `visitor visitor-${kind}`;
  visitor.setAttribute("aria-hidden", "true");
  // Each visit takes a slightly different route: either direction, at a varying height.
  if (Math.random() < 0.5) {
    visitor.classList.add("leftward");
  }
  visitor.style.setProperty("--lane", `${Math.round(Math.random() * 100)}%`);
  visitor.innerHTML = `<div class="visitor-body">${VISITOR_ART[kind]}</div>`;
  return visitor;
}

/**
 * Curls a cat up on the grass just in front of the front planter box. It gets its own line in the
 * garden, so however wide the boxes are, it can't be pushed out of view.
 */
function createNappingCat(ground: HTMLElement): HTMLElement {
  const cat = document.createElement("div");
  cat.className = "napping-cat";
  cat.setAttribute("aria-hidden", "true");
  cat.innerHTML = NAPPING_CAT_ART;
  const boxes = ground.querySelectorAll(".scene-bed");
  if (boxes.length > 0) {
    boxes[boxes.length - 1].after(cat);
  } else {
    ground.append(cat);
  }
  return cat;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// The animals are drawn facing right; the "leftward" class flips them.

const VISITOR_ART: Record<Visitor, string> = {
  // A monarch butterfly: orange wings edged in black, with a slim dark body.
  butterfly: `<svg viewBox="0 0 30 24" class="animal">
    <g class="wings">
      <path class="monarch-wing" d="M15 12 C 9 0 1 2 3 9 C 4 13 10 13 15 12 Z" />
      <path class="monarch-wing" d="M15 12 C 21 0 29 2 27 9 C 26 13 20 13 15 12 Z" />
      <path class="monarch-wing" d="M15 13 C 10 20 5 21 6 16 C 7 13 11 13 15 13 Z" />
      <path class="monarch-wing" d="M15 13 C 20 20 25 21 24 16 C 23 13 19 13 15 13 Z" />
    </g>
    <rect class="animal-dark" x="14.2" y="7" width="1.6" height="11" rx="0.8" />
  </svg>`,
  // A honeybee: striped body with clear wings.
  bee: `<svg viewBox="0 0 22 16" class="animal">
    <g class="wings"><ellipse class="bee-wing" cx="9" cy="4" rx="4" ry="3" /><ellipse class="bee-wing" cx="13" cy="4.5" rx="3.5" ry="2.6" /></g>
    <ellipse class="bee-body" cx="11" cy="10" rx="7" ry="4.2" />
    <path class="bee-stripes" d="M8 6.2 v7.6 M11.5 5.9 v8.2 M15 6.6 v6.8" />
    <circle class="animal-dark" cx="18" cy="9.6" r="1.6" />
  </svg>`,
  // A northern cardinal in flight: red body, crest, and flapping wings.
  bird: `<svg viewBox="0 0 40 26" class="animal">
    <path class="cardinal" d="M6 15 C 12 11 24 11 31 13 L 37 12 L 33 15 L 37 17 L 31 17 C 24 20 13 20 6 15 Z" />
    <path class="cardinal" d="M29 12 L 32 6 L 33 12 Z" />
    <path class="cardinal-beak" d="M37 13.5 L 40 14.6 L 37 15.6 Z" />
    <path class="animal-dark" d="M33.5 13 L 36.5 13.6 L 36 16 L 33.5 15.4 Z" />
    <path class="cardinal-wing wings" d="M14 14 C 16 4 22 2 26 6 C 22 8 19 11 18 15 Z" />
    <path class="cardinal" d="M6 15 L 0 12 L 1 17 Z" />
  </svg>`,
  // A barred owl in flight at night: a round brown body and head, an ear tuft, a glowing amber eye,
  // and broad wings that beat slowly.
  owl: `<svg viewBox="0 0 40 28" class="animal">
    <path class="owl-body" d="M5 16 L 0 13 L 1 19 Z" />
    <ellipse class="owl-body" cx="17" cy="16" rx="12" ry="6" />
    <ellipse class="owl-belly" cx="18" cy="18" rx="8" ry="3.2" />
    <circle class="owl-body" cx="30" cy="13.5" r="6" />
    <path class="owl-body" d="M27.5 8.5 L 28.5 4.5 L 31 8 Z" />
    <circle class="owl-disk" cx="32.5" cy="13.5" r="3.2" />
    <circle class="owl-eye" cx="33" cy="13" r="1.8" />
    <circle class="owl-pupils" cx="33.6" cy="13" r="0.9" />
    <path class="owl-beak" d="M35.3 14.6 L 37.2 16 L 35 16.8 Z" />
    <path class="owl-body wings" d="M12 15 C 14 3 22 0 28 5 C 24 7 21 11 20 16 Z" />
  </svg>`,
  // An eastern cottontail: brown body, long ears, and a white tail.
  rabbit: `<svg viewBox="0 0 40 32" class="animal">
    <ellipse class="rabbit-fur" cx="17" cy="21" rx="12" ry="8.5" />
    <circle class="rabbit-tail" cx="5.5" cy="19" r="3.4" />
    <circle class="rabbit-fur" cx="29" cy="15" r="6" />
    <ellipse class="rabbit-fur" cx="27" cy="5" rx="2.2" ry="7" transform="rotate(-12 27 5)" />
    <ellipse class="rabbit-fur" cx="31" cy="5.5" rx="2.2" ry="7" transform="rotate(10 31 5.5)" />
    <circle class="animal-dark" cx="31.5" cy="14" r="1.1" />
    <ellipse class="rabbit-fur" cx="24" cy="28.5" rx="4" ry="2" />
  </svg>`,
  // A garden snail: a spiral shell on a slow, soft body.
  snail: `<svg viewBox="0 0 30 20" class="animal">
    <path class="snail-antennae" d="M27 10 L 29 5 M26 10 L 24.5 5" />
    <path class="snail-body" d="M2 18.5 C 8 16 20 16 25 16 C 28 16 29 13 27 10 C 25 13 20 14 12 14 C 7 14 4 16 2 18.5 Z" />
    <circle class="snail-shell" cx="13" cy="9" r="7" />
    <path class="snail-spiral" d="M13 9 m -1 0 a 1 1 0 1 1 2 0 a 2.5 2.5 0 1 1 -5 0 a 4.5 4.5 0 1 1 9 0" />
  </svg>`,
  // A cat out for a night walk, with glowing eyes.
  cat: `<svg viewBox="0 0 48 32" class="animal">
    <path class="cat-fur" d="M8 14 C 2 12 1 4 6 3 C 4 7 6 11 10 12 Z" />
    <ellipse class="cat-fur" cx="21" cy="17" rx="13" ry="6.5" />
    <rect class="cat-fur legs" x="11" y="20" width="3" height="10" rx="1.5" />
    <rect class="cat-fur legs legs-alt" x="16" y="20" width="3" height="10" rx="1.5" />
    <rect class="cat-fur legs legs-alt" x="25" y="20" width="3" height="10" rx="1.5" />
    <rect class="cat-fur legs" x="30" y="20" width="3" height="10" rx="1.5" />
    <circle class="cat-fur" cx="37" cy="11" r="6" />
    <path class="cat-fur" d="M32.5 7.5 L 33 1 L 37.5 5.5 Z M38 5.5 L 42 1 L 42 7.5 Z" />
    <circle class="cat-eye" cx="39.5" cy="10" r="1.3" />
    <circle class="cat-eye" cx="42.5" cy="10.5" r="1.1" />
  </svg>`,
};

// An orange tabby curled up asleep, with its tail wrapped around and a "z" drifting up.
const NAPPING_CAT_ART = `<svg viewBox="0 0 52 34" class="animal">
  <g class="breathing">
    <ellipse class="tabby" cx="26" cy="23" rx="18" ry="10" />
    <path class="tabby-stripe" d="M18 15 q 2 4 0 8 M24 13.5 q 2 4 0 9 M30 14 q 2 4 0 8" />
    <circle class="tabby" cx="40" cy="20" r="7" />
    <path class="tabby" d="M35 15 L 35.5 9 L 40 13 Z M41 13 L 45.5 9 L 46 15 Z" />
    <path class="sleeping-eye" d="M37 20.5 q 1.5 1.4 3 0 M42 20.5 q 1.5 1.4 3 0" />
    <path class="tabby" d="M9 25 C 5 31 18 34 30 32 C 36 31 38 29 36 28 C 30 30 16 30 9 25 Z" />
  </g>
  <path class="snooze" d="M46 4 h 4 l -4 4 h 4" />
</svg>`;
