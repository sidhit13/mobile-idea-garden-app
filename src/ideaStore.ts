/** Plants a tag can grow as, all native to the Champaign-Urbana prairie. */
export type PlantKind = "violet" | "coneflower" | "blazingStar" | "burOak";

/** Untagged ideas grow as wildflowers, so they stand apart from every tag's plant. */
export type GardenPlant = PlantKind | "wildflower";

export const PLANT_KINDS: PlantKind[] = ["violet", "coneflower", "blazingStar", "burOak"];

export const PLANT_NAMES: Record<GardenPlant, string> = {
  violet: "Common violet",
  coneflower: "Purple coneflower",
  blazingStar: "Prairie blazing star",
  burOak: "Bur oak",
  wildflower: "Wildflower",
};

/** The first garden's plants, each replaced by the native plant closest in shape. */
const RETIRED_PLANTS: Record<string, PlantKind> = {
  fern: "blazingStar",
  flower: "coneflower",
  fruit: "burOak",
};

export interface Tag {
  name: string;
  plant: PlantKind;
}

/** A later note on an idea, added after the idea itself. */
export interface Watering {
  id: string;
  text: string;
  createdAt: number;
  /** When the note's text was last changed. Notes never edited have none. */
  editedAt?: number;
}

export interface Idea {
  id: string;
  text: string;
  /** The tag's name, or null for an idea that hasn't been classified. */
  tag: string | null;
  createdAt: number;
  waterings: Watering[];
  /** When the idea was marked complete. Active ideas don't have this. */
  completedAt?: number;
  /** Pictures added to the idea, as shrunken JPEG data URLs, oldest first. Ideas saved before photos have none. */
  photos?: string[];
}

export interface JournalData {
  version: 3;
  ideas: Idea[];
  tags: Tag[];
}

export const STORAGE_KEY = "idea-journal:v3";
export const GARDEN_STORAGE_KEY = "idea-journal:v2";
export const VERSION_1_STORAGE_KEY = "idea-journal:v1";
/** Tags earlier versions created for everyone. They are removed so every tag is the user's own. */
const BUILT_IN_TAG_NAMES = ["coding", "writing", "class"];
export const MAX_TAG_LENGTH = 24;
/** The garden's name for ideas with no tag, so no tag may use it. */
export const UNSORTED_NAME = "Unsorted";
export const DUPLICATE_TAG_MESSAGE = "This tag already exists.";
export const MAX_PHOTOS = 5;

export function emptyJournal(): JournalData {
  return { version: 3, ideas: [], tags: [] };
}

/**
 * Reads the journal from storage. Data saved by earlier versions is converted so those ideas
 * appear in the garden; the earlier copies are left untouched.
 */
export function loadJournal(storage: Storage): JournalData {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw !== null) {
    return parseJournalData(JSON.parse(raw));
  }
  const gardenRaw = storage.getItem(GARDEN_STORAGE_KEY);
  if (gardenRaw !== null) {
    return migrateGarden(withNativePlants(JSON.parse(gardenRaw)));
  }
  const version1Raw = storage.getItem(VERSION_1_STORAGE_KEY);
  if (version1Raw !== null) {
    return migrateVersion1(JSON.parse(version1Raw));
  }
  return emptyJournal();
}

/** Checks that already-parsed JSON is a journal, updating old plant names, or throws if it isn't one. */
export function parseJournalData(value: unknown): JournalData {
  const parsed = withNativePlants(value);
  if (!isJournalData(parsed)) {
    throw new Error("Saved ideas are in an unexpected format.");
  }
  return parsed;
}

export function saveJournal(storage: Storage, journal: JournalData): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(journal));
}

export function findTag(tags: Tag[], name: string): Tag | undefined {
  const wanted = name.trim().toLowerCase();
  return tags.find((tag) => tag.name.toLowerCase() === wanted);
}

export function findIdea(journal: JournalData, id: string): Idea | undefined {
  return journal.ideas.find((idea) => idea.id === id);
}

/**
 * Returns a new journal with the idea planted at the top, or throws if the input is invalid.
 * Pass null as the tag to leave the idea unclassified.
 */
export function addIdea(
  journal: JournalData,
  text: string,
  tagName: string | null,
  now = Date.now(),
): { journal: JournalData; idea: Idea } {
  const trimmedText = text.trim();
  if (trimmedText === "") {
    throw new Error("Type an idea before planting.");
  }
  const idea: Idea = {
    id: createId(now),
    text: trimmedText,
    tag: resolveTag(journal, tagName),
    createdAt: now,
    waterings: [],
  };
  return { journal: { ...journal, ideas: [idea, ...journal.ideas] }, idea };
}

/** Returns a new journal with the idea moved to another tag, or to no tag. Its text and waterings stay the same. */
export function setIdeaTag(journal: JournalData, ideaId: string, tagName: string | null): JournalData {
  if (findIdea(journal, ideaId) === undefined) {
    throw new Error("That idea couldn't be found.");
  }
  const tag = resolveTag(journal, tagName);
  return { ...journal, ideas: journal.ideas.map((idea) => (idea.id === ideaId ? { ...idea, tag } : idea)) };
}

/** Returns a new journal with a watering added to the idea. The idea's original text is not changed. */
export function waterIdea(journal: JournalData, ideaId: string, text: string, now = Date.now()): JournalData {
  const trimmedText = text.trim();
  if (trimmedText === "") {
    throw new Error("Write what's new before watering.");
  }
  if (findIdea(journal, ideaId) === undefined) {
    throw new Error("That idea couldn't be found.");
  }
  const watering: Watering = { id: createId(now), text: trimmedText, createdAt: now };
  return {
    ...journal,
    ideas: journal.ideas.map((idea) =>
      idea.id === ideaId ? { ...idea, waterings: [...idea.waterings, watering] } : idea,
    ),
  };
}

/** Returns a new journal with the idea's text replaced, or throws if the new text is empty. */
export function editIdeaText(journal: JournalData, ideaId: string, text: string): JournalData {
  const trimmedText = text.trim();
  if (trimmedText === "") {
    throw new Error("An idea needs some words. Type it again, or delete the idea instead.");
  }
  const idea = findIdea(journal, ideaId);
  if (idea === undefined) {
    throw new Error("That idea couldn't be found.");
  }
  return replaceIdea(journal, { ...idea, text: trimmedText });
}

/** Returns a new journal without the idea, along with its photos and waterings. */
export function deleteIdea(journal: JournalData, ideaId: string): JournalData {
  if (findIdea(journal, ideaId) === undefined) {
    throw new Error("That idea couldn't be found.");
  }
  return { ...journal, ideas: journal.ideas.filter((idea) => idea.id !== ideaId) };
}

/** Returns a new journal with a deleted idea back in the place it had, for Undo. */
export function restoreIdea(journal: JournalData, idea: Idea, index: number): JournalData {
  const ideas = journal.ideas.filter((existing) => existing.id !== idea.id);
  ideas.splice(Math.min(Math.max(index, 0), ideas.length), 0, idea);
  return { ...journal, ideas };
}

/** Returns a new journal with a watering's text replaced and stamped with when it was edited. */
export function editWatering(
  journal: JournalData,
  ideaId: string,
  wateringId: string,
  text: string,
  now = Date.now(),
): JournalData {
  const trimmedText = text.trim();
  if (trimmedText === "") {
    throw new Error("A watering needs some words. Type it again, or delete it instead.");
  }
  const idea = findIdea(journal, ideaId);
  if (idea === undefined || !idea.waterings.some((watering) => watering.id === wateringId)) {
    throw new Error("That watering couldn't be found.");
  }
  return replaceIdea(journal, {
    ...idea,
    waterings: idea.waterings.map((watering) =>
      watering.id === wateringId ? { ...watering, text: trimmedText, editedAt: now } : watering,
    ),
  });
}

/** Returns a new journal without one of the idea's waterings. */
export function deleteWatering(journal: JournalData, ideaId: string, wateringId: string): JournalData {
  const idea = findIdea(journal, ideaId);
  if (idea === undefined || !idea.waterings.some((watering) => watering.id === wateringId)) {
    throw new Error("That watering couldn't be found.");
  }
  return replaceIdea(journal, { ...idea, waterings: idea.waterings.filter((watering) => watering.id !== wateringId) });
}

/** Returns a new journal with a deleted watering back among the idea's others, in time order, for Undo. */
export function restoreWatering(journal: JournalData, ideaId: string, watering: Watering): JournalData {
  const idea = findIdea(journal, ideaId);
  if (idea === undefined) {
    throw new Error("That idea couldn't be found.");
  }
  const waterings = [...idea.waterings.filter((existing) => existing.id !== watering.id), watering].sort(
    (first, second) => first.createdAt - second.createdAt,
  );
  return replaceIdea(journal, { ...idea, waterings });
}

/** Returns a new journal with the picture added after the idea's other photos, or throws if it already has the most allowed. */
export function addPhoto(journal: JournalData, ideaId: string, dataUrl: string): JournalData {
  if (!dataUrl.startsWith("data:image/")) {
    throw new Error("That file isn't a picture. Choose a photo instead.");
  }
  const idea = findIdea(journal, ideaId);
  if (idea === undefined) {
    throw new Error("That idea couldn't be found.");
  }
  const photos = idea.photos ?? [];
  if (photos.length >= MAX_PHOTOS) {
    throw new Error(`An idea can hold ${MAX_PHOTOS} photos. Remove one to add another.`);
  }
  return replaceIdea(journal, { ...idea, photos: [...photos, dataUrl] });
}

/** Returns a new journal without the idea's photo at that position. */
export function removePhoto(journal: JournalData, ideaId: string, index: number): JournalData {
  const idea = findIdea(journal, ideaId);
  if (idea === undefined) {
    throw new Error("That idea couldn't be found.");
  }
  return replaceIdea(journal, { ...idea, photos: (idea.photos ?? []).filter((_, position) => position !== index) });
}

function replaceIdea(journal: JournalData, updated: Idea): JournalData {
  return { ...journal, ideas: journal.ideas.map((idea) => (idea.id === updated.id ? updated : idea)) };
}

/** Returns a new journal with the tag added, or throws if the name is invalid or already used (ignoring case). */
export function addTag(journal: JournalData, name: string, plant: PlantKind): { journal: JournalData; tag: Tag } {
  const trimmedName = cleanTagName(name);
  if (findTag(journal.tags, trimmedName) !== undefined) {
    throw new Error(DUPLICATE_TAG_MESSAGE);
  }
  const tag: Tag = { name: trimmedName, plant };
  return { journal: { ...journal, tags: [...journal.tags, tag] }, tag };
}

/** An idea that hasn't been added to in this long needs water. */
export const THIRSTY_AFTER_MS = 5 * 24 * 60 * 60 * 1000;

/** When the idea was last tended: its latest watering, or when it was planted if it's never been watered. */
export function lastTendedAt(idea: Idea): number {
  return idea.waterings.reduce(
    (latest, watering) => Math.max(latest, watering.editedAt ?? watering.createdAt),
    idea.createdAt,
  );
}

/** Finished ideas never need water. */
export function isThirsty(idea: Idea, now = Date.now()): boolean {
  return !isCompleted(idea) && now - lastTendedAt(idea) >= THIRSTY_AFTER_MS;
}

export function isCompleted(idea: Idea): boolean {
  return idea.completedAt !== undefined;
}

/** Returns a new journal with the idea marked complete. Everything else about it stays the same. */
export function completeIdea(journal: JournalData, ideaId: string, now = Date.now()): JournalData {
  const idea = findIdea(journal, ideaId);
  if (idea === undefined) {
    throw new Error("That idea couldn't be found.");
  }
  return replaceIdea(journal, { ...idea, completedAt: now });
}

/** Returns a new journal with a completed idea made active again. */
export function reopenIdea(journal: JournalData, ideaId: string): JournalData {
  const idea = findIdea(journal, ideaId);
  if (idea === undefined) {
    throw new Error("That idea couldn't be found.");
  }
  const { completedAt: _completedAt, ...reopened } = idea;
  return replaceIdea(journal, reopened);
}

/** The plant an idea grows as: its tag's plant, or a wildflower if it has no tag. */
/**
 * Returns a new journal with the tag renamed, and its ideas moved along with it.
 * Throws if the new name is empty, too long, or already used by another tag.
 */
export function renameTag(journal: JournalData, oldName: string, newName: string): { journal: JournalData; tag: Tag } {
  const tag = findTag(journal.tags, oldName);
  if (tag === undefined) {
    throw new Error("That tag couldn't be found.");
  }
  const cleanName = cleanTagName(newName);
  const clash = findTag(journal.tags, cleanName);
  if (clash !== undefined && clash !== tag) {
    throw new Error(DUPLICATE_TAG_MESSAGE);
  }
  const renamed: Tag = { ...tag, name: cleanName };
  return {
    journal: {
      ...journal,
      tags: journal.tags.map((candidate) => (candidate === tag ? renamed : candidate)),
      ideas: journal.ideas.map((idea) => (idea.tag === tag.name ? { ...idea, tag: cleanName } : idea)),
    },
    tag: renamed,
  };
}

/** Returns a new journal without the tag. Its ideas move to Unsorted and keep their text and waterings. */
export function deleteTag(journal: JournalData, name: string): JournalData {
  const tag = findTag(journal.tags, name);
  if (tag === undefined) {
    throw new Error("That tag couldn't be found.");
  }
  return {
    ...journal,
    tags: journal.tags.filter((candidate) => candidate !== tag),
    ideas: journal.ideas.map((idea) => (idea.tag === tag.name ? { ...idea, tag: null } : idea)),
  };
}

/** Trims and collapses spaces in a tag name, or throws if the result is empty or too long. */
function cleanTagName(name: string): string {
  const cleanName = name.trim().replace(/\s+/g, " ");
  if (cleanName === "") {
    throw new Error("Give the tag a name.");
  }
  if (cleanName.length > MAX_TAG_LENGTH) {
    throw new Error(`Keep tag names to ${MAX_TAG_LENGTH} characters or fewer.`);
  }
  if (cleanName.toLowerCase() === UNSORTED_NAME.toLowerCase()) {
    throw new Error(`"${UNSORTED_NAME}" is for ideas without a tag. Pick another name.`);
  }
  return cleanName;
}

export function plantForIdea(journal: JournalData, idea: Idea): GardenPlant {
  if (idea.tag === null) {
    return "wildflower";
  }
  return findTag(journal.tags, idea.tag)?.plant ?? "wildflower";
}

function resolveTag(journal: JournalData, tagName: string | null): string | null {
  if (tagName === null) {
    return null;
  }
  const tag = findTag(journal.tags, tagName);
  if (tag === undefined) {
    throw new Error("That tag doesn't exist. Pick another or make a new one.");
  }
  return tag.name;
}

/** Switches tags saved with a retired plant (fern, flower, fruit bush) to its native replacement. */
function withNativePlants(value: unknown): unknown {
  if (!isRecord(value) || !Array.isArray(value.tags)) {
    return value;
  }
  const tags = value.tags.map((tag: unknown) =>
    isRecord(tag) && typeof tag.plant === "string" && tag.plant in RETIRED_PLANTS
      ? { ...tag, plant: RETIRED_PLANTS[tag.plant] }
      : tag,
  );
  return { ...value, tags };
}

/** Converts the garden save, removing the built-in tags and leaving their ideas unclassified. */
function migrateGarden(value: unknown): JournalData {
  if (!isRecord(value) || !Array.isArray(value.ideas) || !Array.isArray(value.tags) || !value.tags.every(isTag)) {
    throw new Error("Saved ideas are in an unexpected format.");
  }
  return withoutBuiltInTags(value.tags, value.ideas);
}

/** Converts the Version 1 save, giving each of the user's own tags a plant in turn. */
function migrateVersion1(value: unknown): JournalData {
  if (!isRecord(value) || !Array.isArray(value.ideas) || !Array.isArray(value.tags)) {
    throw new Error("Saved ideas are in an unexpected format.");
  }
  const tags = value.tags.map((name: unknown, index): Tag => {
    if (typeof name !== "string") {
      throw new Error("Saved ideas are in an unexpected format.");
    }
    return { name, plant: PLANT_KINDS[index % PLANT_KINDS.length] };
  });
  const ideas = value.ideas.map((idea: unknown) => ({ ...(isRecord(idea) ? idea : {}), waterings: [] }));
  return withoutBuiltInTags(tags, ideas);
}

function withoutBuiltInTags(tags: Tag[], ideas: unknown[]): JournalData {
  const isBuiltIn = (name: string) => BUILT_IN_TAG_NAMES.includes(name.toLowerCase());
  const migratedIdeas = ideas.map((idea) => {
    const candidate = isRecord(idea) && typeof idea.tag === "string" && isBuiltIn(idea.tag) ? { ...idea, tag: null } : idea;
    if (!isIdea(candidate)) {
      throw new Error("Saved ideas are in an unexpected format.");
    }
    return candidate;
  });
  return { version: 3, ideas: migratedIdeas, tags: tags.filter((tag) => !isBuiltIn(tag.name)) };
}

// crypto.randomUUID only exists on HTTPS pages, and the phone loads the dev server over plain HTTP.
function createId(now: number): string {
  return `${now.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isJournalData(value: unknown): value is JournalData {
  return (
    isRecord(value) &&
    value.version === 3 &&
    Array.isArray(value.ideas) &&
    value.ideas.every(isIdea) &&
    Array.isArray(value.tags) &&
    value.tags.every(isTag)
  );
}

function isTag(value: unknown): value is Tag {
  return isRecord(value) && typeof value.name === "string" && PLANT_KINDS.includes(value.plant as PlantKind);
}

function isWatering(value: unknown): value is Watering {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.text === "string" &&
    typeof value.createdAt === "number" &&
    (value.editedAt === undefined || typeof value.editedAt === "number")
  );
}

function isIdea(value: unknown): value is Idea {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    typeof value.text === "string" &&
    (typeof value.tag === "string" || value.tag === null) &&
    typeof value.createdAt === "number" &&
    Array.isArray(value.waterings) &&
    value.waterings.every(isWatering) &&
    (value.completedAt === undefined || typeof value.completedAt === "number") &&
    (value.photos === undefined ||
      (Array.isArray(value.photos) && value.photos.every((photo) => typeof photo === "string")))
  );
}
