import { formatDate } from "./formatTime";
import { addAnimals } from "./gardenAnimals";
import { isCompleted, PLANT_NAMES, plantForIdea, UNSORTED_NAME, type Idea, type JournalData } from "./ideaStore";
import { FULL_GROWTH_WATERINGS, plantSvg } from "./plants";
import { addScenery } from "./scenery";
import { describeConditions, timeOfDayAt, weatherAt, type TimeOfDay, type Weather } from "./weather";

/** How often the garden checks whether the weather or time of day has changed. */
const CONDITIONS_CHECK_MS = 30 * 1000;
const CLOUD_COUNT = 5;
const RAINDROP_COUNT = 36;

/** Weather or time of day to show instead of the real ones, for trying out each look. */
export interface FixedConditions {
  weather?: Weather;
  timeOfDay?: TimeOfDay;
}

export interface GardenSceneOptions {
  fixed?: FixedConditions;
  clock?: () => Date;
}

/** Keeps a hover preview from flickering while the pointer moves between neighboring plants. */
const HOVER_CLOSE_DELAY_MS = 150;

const MAX_PLANTS_PER_ROW = 3;
/** Plants grow in one after another, this far apart, but never taking more than a second in all. */
const GROW_STAGGER_MS = 90;
const MAX_GROW_DELAY_MS = 1000;

/**
 * A picture of the whole garden seen at a slant: the sky above, with the sun or moon and clouds,
 * and below it one planter box per tag holding every idea's plant, with no text. Hovering a plant
 * (or tapping it on a phone) shows that idea in a card in the middle of the screen. The light
 * follows the real time of day, and the weather changes every 30 minutes.
 */
export function createGardenScene(journal: JournalData, options: GardenSceneOptions = {}): HTMLElement {
  const { fixed = {}, clock = () => new Date() } = options;
  const scene = document.createElement("div");
  scene.className = "garden-scene";
  const sky = createSky();
  const ground = document.createElement("div");
  ground.className = "ground";
  scene.append(sky, ground);

  // Only finished ideas grow here: one bed of unsorted ideas, then one per tag, leaving out empty beds.
  const completedIdeas = journal.ideas.filter(isCompleted);
  const rows: { name: string; ideas: Idea[] }[] = [
    { name: UNSORTED_NAME, ideas: completedIdeas.filter((idea) => idea.tag === null) },
    ...journal.tags.map((tag) => ({ name: tag.name, ideas: completedIdeas.filter((idea) => idea.tag === tag.name) })),
  ].filter((row) => row.ideas.length > 0);

  if (rows.length === 0) {
    const empty = document.createElement("p");
    empty.className = "scene-empty";
    empty.textContent = "Finished ideas grow here. Mark an idea as complete to plant it in your garden.";
    ground.append(empty);
    addWeatherAndAnimals(scene, sky, ground, fixed, clock);
    return scene;
  }

  let grown = 0;
  rows.forEach(({ name, ideas }, index) => {
    const bed = document.createElement("div");
    bed.className = "scene-bed";
    // How near this box is, from 0 at the back to 1 at the front; farther boxes and plants are drawn smaller.
    bed.style.setProperty("--depth", rows.length === 1 ? "1" : (index / (rows.length - 1)).toFixed(2));
    // Four plants fill two rows of two, rather than a row of three with one left over.
    const plantRows = Math.ceil(ideas.length / MAX_PLANTS_PER_ROW);
    bed.style.setProperty("--plants-per-row", String(Math.ceil(ideas.length / plantRows)));
    const label = document.createElement("span");
    label.className = "bed-label";
    label.textContent = name;
    const plants = document.createElement("div");
    plants.className = "bed-plants";
    plants.append(
      ...ideas.map((idea) => {
        const button = plantButton(idea, journal);
        button.style.setProperty("--grow-delay", `${Math.min(grown++ * GROW_STAGGER_MS, MAX_GROW_DELAY_MS)}ms`);
        return button;
      }),
    );
    bed.append(plants, label);
    ground.append(bed);
  });
  addWeatherAndAnimals(scene, sky, ground, fixed, clock);

  const backdrop = document.createElement("div");
  backdrop.className = "card-backdrop";
  backdrop.hidden = true;
  const card = document.createElement("div");
  card.className = "idea-card";
  card.id = "idea-card";
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", "Idea");
  card.hidden = true;
  scene.append(backdrop, card);

  let shownButton: HTMLButtonElement | undefined;
  let pinned = false;
  let closeTimer: ReturnType<typeof setTimeout> | undefined;

  function show(button: HTMLButtonElement, pin: boolean): void {
    clearTimeout(closeTimer);
    if (shownButton !== button) {
      shownButton?.setAttribute("aria-expanded", "false");
      fillCard(card, journal, findIdea(journal, button.dataset.ideaId));
      shownButton = button;
      button.setAttribute("aria-expanded", "true");
      card.hidden = false;
    }
    pinned = pin;
    // Dim the garden only when the card stays open, so a quick hover doesn't flash the screen.
    backdrop.hidden = !pin;
    // A hover preview lets clicks pass through it, since it can sit right on top of the plant being hovered.
    card.classList.toggle("preview", !pin);
  }

  function hide(): void {
    clearTimeout(closeTimer);
    shownButton?.setAttribute("aria-expanded", "false");
    shownButton = undefined;
    pinned = false;
    card.hidden = true;
    backdrop.hidden = true;
  }

  function closeAndReturnFocus(): void {
    const button = shownButton;
    hide();
    button?.focus();
  }

  scene.addEventListener("pointerover", (event) => {
    if (event.pointerType !== "mouse" || pinned) {
      return;
    }
    const button = (event.target as Element).closest<HTMLButtonElement>(".scene-plant");
    if (button !== null) {
      show(button, false);
    }
  });
  scene.addEventListener("pointerout", (event) => {
    const leftFor = event.relatedTarget as Node | null;
    const stillOnPlant = leftFor !== null && shownButton?.contains(leftFor) === true;
    if (event.pointerType === "mouse" && !pinned && !stillOnPlant) {
      clearTimeout(closeTimer);
      closeTimer = setTimeout(hide, HOVER_CLOSE_DELAY_MS);
    }
  });
  scene.addEventListener("click", (event) => {
    const target = event.target as Element;
    const button = target.closest<HTMLButtonElement>(".scene-plant");
    if (button !== null) {
      wiggle(button);
      // A tap or click keeps the card open until it's closed; tapping the same plant again closes it.
      if (pinned && shownButton === button) {
        hide();
      } else {
        show(button, true);
      }
    } else if (target === backdrop || target.closest("[data-action='close-card']") !== null) {
      closeAndReturnFocus();
    }
  });
  scene.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && shownButton !== undefined) {
      closeAndReturnFocus();
    }
  });

  return scene;
}

/**
 * The willows and grass frame the beds, the weather goes after the beds so its light and shade blend
 * with the garden underneath, and the animals go after the weather so night's tint doesn't dim the
 * fireflies.
 */
function addWeatherAndAnimals(
  scene: HTMLElement,
  sky: HTMLElement,
  ground: HTMLElement,
  fixed: FixedConditions,
  clock: () => Date,
): void {
  addScenery(sky, ground);
  let animals: { update: () => void } | undefined;
  addWeather(scene, ground, fixed, clock, () => animals?.update());
  animals = addAnimals(scene, sky, ground);
  animals.update();
}

/** The sky: sun, moon, stars, and clouds, all shown or hidden by the scene's weather and time. */
function createSky(): HTMLElement {
  const sky = document.createElement("div");
  sky.className = "sky";
  sky.setAttribute("aria-hidden", "true");
  sky.innerHTML = `<div class="stars"></div><div class="sun"></div><div class="moon"></div>`;
  const clouds = document.createElement("div");
  clouds.className = "sky-clouds";
  for (let index = 0; index < CLOUD_COUNT; index++) {
    clouds.append(document.createElement("i"));
  }
  sky.append(clouds, createRain());
  return sky;
}

function createRain(): HTMLElement {
  const rain = document.createElement("div");
  rain.className = "rain";
  for (let index = 0; index < RAINDROP_COUNT; index++) {
    const drop = document.createElement("i");
    // Spread drops across the garden with steady, uneven timing so the rain doesn't fall in rows.
    drop.style.setProperty("--x", `${(index * 37) % 100}%`);
    drop.style.setProperty("--delay", `${-((index * 0.29) % 1.1).toFixed(2)}s`);
    drop.style.setProperty("--speed", `${(0.8 + ((index * 7) % 5) * 0.08).toFixed(2)}s`);
    rain.append(drop);
  }
  return rain;
}

/**
 * Adds cloud shadows, rain, and light over the beds in `ground`, and keeps the scene's weather
 * and time of day matched to the clock.
 */
function addWeather(
  scene: HTMLElement,
  ground: HTMLElement,
  fixed: FixedConditions,
  clock: () => Date,
  onChange: () => void,
): void {
  const layer = document.createElement("div");
  layer.className = "weather";
  layer.setAttribute("aria-hidden", "true");
  const clouds = document.createElement("div");
  clouds.className = "cloud-shadows";
  for (let index = 0; index < CLOUD_COUNT; index++) {
    clouds.append(document.createElement("i"));
  }
  const rain = createRain();
  const light = document.createElement("div");
  light.className = "light";
  layer.append(clouds, rain, light);

  const description = document.createElement("p");
  description.className = "visually-hidden";
  description.setAttribute("aria-live", "polite");
  ground.append(layer);
  scene.append(description);

  const applyConditions = () => {
    const now = clock();
    const weather = fixed.weather ?? weatherAt(now.getTime());
    const timeOfDay = fixed.timeOfDay ?? timeOfDayAt(now);
    if (scene.dataset.weather !== weather || scene.dataset.time !== timeOfDay) {
      scene.dataset.weather = weather;
      scene.dataset.time = timeOfDay;
      description.textContent = describeConditions(weather, timeOfDay);
      onChange();
    }
  };
  applyConditions();
  const timer = setInterval(() => {
    // Stop checking once this garden has been replaced by another screen.
    if (scene.isConnected) {
      applyConditions();
    } else {
      clearInterval(timer);
    }
  }, CONDITIONS_CHECK_MS);
}

function plantButton(idea: Idea, journal: JournalData): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "scene-plant";
  button.dataset.ideaId = idea.id;
  button.setAttribute("aria-label", idea.text);
  button.setAttribute("aria-expanded", "false");
  button.setAttribute("aria-controls", "idea-card");
  // A finished idea is fully grown, however many times it was watered.
  button.innerHTML = plantSvg(plantForIdea(journal, idea), FULL_GROWTH_WATERINGS, "");
  button.querySelector("svg")?.setAttribute("aria-hidden", "true");
  return button;
}

function fillCard(card: HTMLElement, journal: JournalData, idea: Idea | undefined): void {
  card.replaceChildren();
  if (idea === undefined) {
    return;
  }
  const tagLine = document.createElement("p");
  tagLine.className = "card-tag-line";
  const tag = document.createElement("span");
  tag.className = "card-tag";
  tag.textContent = idea.tag ?? UNSORTED_NAME;
  const plant = document.createElement("span");
  plant.className = "card-plant";
  plant.textContent = PLANT_NAMES[plantForIdea(journal, idea)];
  tagLine.append(tag, plant);
  const text = document.createElement("p");
  text.className = "card-text";
  text.textContent = idea.text;
  const meta = document.createElement("p");
  meta.className = "card-meta";
  const waterings = idea.waterings.length;
  meta.textContent =
    `Completed ${formatDate(idea.completedAt ?? idea.createdAt)}` +
    (waterings === 0 ? "" : ` · Watered ${waterings === 1 ? "once" : `${waterings} times`}`);
  const actions = document.createElement("div");
  actions.className = "button-row";
  const open = document.createElement("a");
  open.className = "primary card-open";
  open.href = `#/idea/${idea.id}`;
  open.textContent = "Open idea";
  const close = document.createElement("button");
  close.type = "button";
  close.className = "link";
  close.dataset.action = "close-card";
  close.textContent = "Close";
  actions.append(open, close);
  card.append(tagLine, text, meta, actions);
}

/** A quick wiggle when a plant is tapped; it restarts if tapped again mid-wiggle. */
function wiggle(button: HTMLButtonElement): void {
  button.classList.remove("wiggle");
  // Reading the size makes the browser notice the class came off, so adding it back replays it.
  void button.offsetWidth;
  button.classList.add("wiggle");
  const stop = (event: AnimationEvent) => {
    // The plant inside has animations of its own; only the button's wiggle ending counts.
    if (event.target === button) {
      button.classList.remove("wiggle");
      button.removeEventListener("animationend", stop);
    }
  };
  button.addEventListener("animationend", stop);
}

function findIdea(journal: JournalData, id: string | undefined): Idea | undefined {
  return journal.ideas.find((idea) => idea.id === id);
}
