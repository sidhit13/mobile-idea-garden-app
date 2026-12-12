import { describe, expect, it } from "vitest";
import { backupFileName, createBackup, mergeJournals, parseBackup } from "./backup";
import { addIdea, addPhoto, addTag, completeIdea, emptyJournal, waterIdea, type JournalData } from "./ideaStore";

const DOODLE = "data:image/jpeg;base64,c2NyaWJibGU=";

/** A journal with an active tagged idea (watered, with a photo) and a completed one. */
function sampleJournal(): JournalData {
  let journal = addTag(emptyJournal(), "Songs", "coneflower").journal;
  const song = addIdea(journal, "A song about rain", "Songs", 100);
  journal = waterIdea(song.journal, song.idea.id, "Minor key", 150);
  journal = addPhoto(journal, song.idea.id, "data:image/jpeg;base64,cGhvdG8=");
  const poem = addIdea(journal, "A poem about the quad", null, 200);
  return completeIdea(poem.journal, poem.idea.id, 300);
}

describe("backup", () => {
  it("round-trips every idea, completed ones, waterings, photos, tags, and the doodle", () => {
    const journal = sampleJournal();
    const text = JSON.stringify(createBackup(journal, DOODLE, 500));
    const backup = parseBackup(text);
    expect(backup.journal).toEqual(journal);
    expect(backup.doodle).toBe(DOODLE);
    expect(backup.exportedAt).toBe(500);
  });

  it("names the file with the day it was made", () => {
    expect(backupFileName(new Date(2026, 10, 4))).toBe("idea-garden-backup-2026-11-04.json");
  });

  it("turns away files that aren't backups, and damaged backups", () => {
    expect(() => parseBackup("not json")).toThrow("isn't a saved copy of your garden");
    expect(() => parseBackup(JSON.stringify({ ideas: [] }))).toThrow("isn't a saved copy of your garden");
    expect(() => parseBackup(JSON.stringify({ format: "idea-garden-backup", version: 99 }))).toThrow("newer version");
    expect(() =>
      parseBackup(JSON.stringify({ format: "idea-garden-backup", version: 1, journal: { ideas: "oops" } })),
    ).toThrow("damaged");
  });

  it("adds only what's missing and changes nothing already there", () => {
    const backedUp = sampleJournal();
    let current = addTag(emptyJournal(), "songs", "violet").journal;
    current = addIdea(current, "A new idea on this phone", "songs", 250).journal;

    const merged = mergeJournals(current, backedUp);
    expect(merged.addedIdeas).toBe(2);
    // "Songs" in the backup matches "songs" here, so no second tag is made.
    expect(merged.addedTags).toBe(0);
    expect(merged.journal.tags).toEqual(current.tags);
    expect(merged.journal.ideas.map((idea) => idea.text)).toEqual([
      "A new idea on this phone",
      "A poem about the quad",
      "A song about rain",
    ]);
    expect(merged.journal.ideas.find((idea) => idea.text === "A song about rain")?.tag).toBe("songs");
  });

  it("adds nothing when the same backup is imported twice", () => {
    const backedUp = sampleJournal();
    const once = mergeJournals(emptyJournal(), backedUp).journal;
    const twice = mergeJournals(once, backedUp);
    expect(twice.addedIdeas).toBe(0);
    expect(twice.addedTags).toBe(0);
    expect(twice.journal).toEqual(once);
  });
});
