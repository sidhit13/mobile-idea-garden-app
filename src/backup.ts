import { findTag, parseJournalData, type JournalData } from "./ideaStore";

/** Marks a file as one of this app's backups, so other JSON files are turned away. */
const BACKUP_FORMAT = "idea-garden-backup";
const BACKUP_VERSION = 1;

/** Everything a backup holds: every idea (active and completed) with its waterings and photos, the tags, and the doodle. */
export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: number;
  journal: JournalData;
  /** The doodle as a photo, or null if the Doodle page was blank. */
  doodle: string | null;
}

export function createBackup(journal: JournalData, doodle: string | null, now = Date.now()): Backup {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now, journal, doodle };
}

/** The file name a backup is saved under, with the day it was made. */
export function backupFileName(now = new Date()): string {
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0"));
  return `idea-garden-backup-${day.join("-")}.json`;
}

/** Reads a backup file's text, or throws a message saying what's wrong with it. */
export function parseBackup(text: string): Backup {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a saved copy of your garden. Choose a file you saved with Save & restore.");
  }
  if (typeof value !== "object" || value === null || (value as { format?: unknown }).format !== BACKUP_FORMAT) {
    throw new Error("That file isn't a saved copy of your garden. Choose a file you saved with Save & restore.");
  }
  const backup = value as Record<string, unknown>;
  if (backup.version !== BACKUP_VERSION) {
    throw new Error("That copy was made by a newer version of the app. Reload the app and try again.");
  }
  let journal: JournalData;
  try {
    journal = parseJournalData(backup.journal);
  } catch {
    throw new Error("That copy is damaged, so nothing was restored.");
  }
  const doodle = typeof backup.doodle === "string" && backup.doodle.startsWith("data:image/") ? backup.doodle : null;
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: typeof backup.exportedAt === "number" ? backup.exportedAt : 0,
    journal,
    doodle,
  };
}

/**
 * Adds the backup's ideas and tags that aren't already in the journal, never removing or changing
 * anything already there. Ideas match by their id and tags by name, ignoring case, so importing the
 * same backup twice adds nothing the second time.
 */
export function mergeJournals(
  current: JournalData,
  imported: JournalData,
): { journal: JournalData; addedIdeas: number; addedTags: number } {
  const newTags = imported.tags.filter(
    (tag, index) =>
      findTag(current.tags, tag.name) === undefined && findTag(imported.tags.slice(0, index), tag.name) === undefined,
  );
  const tags = [...current.tags, ...newTags];
  const knownIds = new Set(current.ideas.map((idea) => idea.id));
  const newIdeas = imported.ideas
    .filter((idea) => !knownIds.has(idea.id))
    // A tag spelled differently in the backup joins the matching tag already here.
    .map((idea) => ({ ...idea, tag: idea.tag === null ? null : (findTag(tags, idea.tag)?.name ?? null) }));
  // Ideas are kept newest first, as planting adds them.
  const ideas = [...current.ideas, ...newIdeas].sort((first, second) => second.createdAt - first.createdAt);
  return { journal: { ...current, ideas, tags }, addedIdeas: newIdeas.length, addedTags: newTags.length };
}
