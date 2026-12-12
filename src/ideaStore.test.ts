import { beforeEach, describe, expect, it } from "vitest";
import {
  addIdea,
  addPhoto,
  addTag,
  completeIdea,
  deleteIdea,
  deleteTag,
  deleteWatering,
  editIdeaText,
  editWatering,
  emptyJournal,
  isThirsty,
  loadJournal,
  GARDEN_STORAGE_KEY,
  MAX_PHOTOS,
  plantForIdea,
  removePhoto,
  renameTag,
  restoreIdea,
  restoreWatering,
  reopenIdea,
  saveJournal,
  setIdeaTag,
  STORAGE_KEY,
  VERSION_1_STORAGE_KEY,
  waterIdea,
  type JournalData,
} from "./ideaStore";

function journalWithTags(): JournalData {
  let journal = addTag(emptyJournal(), "Coding", "blazingStar").journal;
  journal = addTag(journal, "Writing", "coneflower").journal;
  return journal;
}

describe("ideaStore", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("starts with no ideas and no tags, so every tag is the user's own", () => {
    expect(loadJournal(window.localStorage)).toEqual({ version: 3, ideas: [], tags: [] });
  });

  it("plants an idea without a tag as a wildflower", () => {
    const { journal, idea } = addIdea(emptyJournal(), "Untagged thought", null);
    expect(idea.tag).toBeNull();
    expect(plantForIdea(journal, idea)).toBe("wildflower");
  });

  it("moves an idea to a tag and back to unsorted without changing its text or waterings", () => {
    const planted = addIdea(journalWithTags(), "Pigeon detective story", null, 1);
    let journal = waterIdea(planted.journal, planted.idea.id, "The pigeon did it", 2);
    journal = setIdeaTag(journal, planted.idea.id, "writing");
    expect(journal.ideas[0]).toMatchObject({ tag: "Writing", text: "Pigeon detective story", createdAt: 1 });
    expect(plantForIdea(journal, journal.ideas[0])).toBe("coneflower");
    journal = setIdeaTag(journal, planted.idea.id, null);
    expect(journal.ideas[0].tag).toBeNull();
    expect(journal.ideas[0].waterings).toHaveLength(1);
  });

  it("plants new ideas at the top and keeps them after a save and reload", () => {
    let journal = addIdea(journalWithTags(), "First idea", "Coding", 1).journal;
    journal = addIdea(journal, "  Second idea  ", "writing", 2).journal;
    saveJournal(window.localStorage, journal);

    const reloaded = loadJournal(window.localStorage);
    expect(reloaded.ideas.map((idea) => idea.text)).toEqual(["Second idea", "First idea"]);
    expect(reloaded.ideas[0].tag).toBe("Writing");
  });

  it("adds up to 5 photos to an idea, keeps them after a save and reload, and removes one", () => {
    const planted = addIdea(emptyJournal(), "Garden app", null);
    let journal = planted.journal;
    for (let index = 0; index < MAX_PHOTOS; index++) {
      journal = addPhoto(journal, planted.idea.id, `data:image/jpeg;base64,photo${index}`);
    }
    expect(() => addPhoto(journal, planted.idea.id, "data:image/jpeg;base64,extra")).toThrow("5 photos");
    expect(() => addPhoto(planted.journal, planted.idea.id, "https://example.com/cat.jpg")).toThrow("picture");

    saveJournal(window.localStorage, journal);
    const reloaded = loadJournal(window.localStorage);
    expect(reloaded.ideas[0].photos).toHaveLength(MAX_PHOTOS);

    const removed = removePhoto(reloaded, planted.idea.id, 0);
    expect(removed.ideas[0].photos).toEqual([1, 2, 3, 4].map((index) => `data:image/jpeg;base64,photo${index}`));
    expect(removed.ideas[0].text).toBe("Garden app");
  });

  it("completes an idea, keeps that after a reload, stops it going thirsty, and reopens it", () => {
    const planted = addIdea(emptyJournal(), "Garden app", null, 1000);
    const later = planted.idea.createdAt + 30 * 24 * 60 * 60 * 1000;
    expect(isThirsty(planted.idea, later)).toBe(true);

    const completed = completeIdea(planted.journal, planted.idea.id, 2000);
    saveJournal(window.localStorage, completed);
    const reloaded = loadJournal(window.localStorage);
    expect(reloaded.ideas[0].completedAt).toBe(2000);
    expect(reloaded.ideas[0].text).toBe("Garden app");
    expect(isThirsty(reloaded.ideas[0], later)).toBe(false);

    const reopened = reopenIdea(reloaded, planted.idea.id);
    expect(reopened.ideas[0].completedAt).toBeUndefined();
    expect(isThirsty(reopened.ideas[0], later)).toBe(true);
  });

  it("adds waterings without changing the original idea", () => {
    const { journal, idea } = addIdea(journalWithTags(), "Pigeon detective story", "Writing", 1);
    let watered = waterIdea(journal, idea.id, "The pigeon is the culprit", 2);
    watered = waterIdea(watered, idea.id, "  Set it in Chicago  ", 3);

    const updated = watered.ideas[0];
    expect(updated.text).toBe("Pigeon detective story");
    expect(updated.createdAt).toBe(1);
    expect(updated.waterings.map((watering) => watering.text)).toEqual(["The pigeon is the culprit", "Set it in Chicago"]);
    expect(journal.ideas[0].waterings).toEqual([]);
  });

  it("rejects empty ideas, unknown tags, and empty waterings", () => {
    expect(() => addIdea(emptyJournal(), "   ", null)).toThrow("Type an idea");
    expect(() => addIdea(emptyJournal(), "An idea", "Nope")).toThrow("doesn't exist");
    const { journal, idea } = addIdea(emptyJournal(), "An idea", null);
    expect(() => setIdeaTag(journal, idea.id, "Nope")).toThrow("doesn't exist");
    expect(() => waterIdea(journal, idea.id, "  ")).toThrow("Write what's new");
    expect(() => waterIdea(journal, "missing", "More")).toThrow("couldn't be found");
  });

  it("adds a custom tag with its plant, tidying extra spaces", () => {
    const { journal, tag } = addTag(emptyJournal(), "  Song   lyrics ", "blazingStar");
    expect(tag).toEqual({ name: "Song lyrics", plant: "blazingStar" });
    expect(journal.tags).toEqual([tag]);
  });

  it("refuses a new tag that already exists, ignoring case", () => {
    const { journal } = addTag(emptyJournal(), "Song lyrics", "blazingStar");
    expect(() => addTag(journal, "song LYRICS", "burOak")).toThrow("This tag already exists.");
  });

  it("renames a tag and moves its ideas along with it", () => {
    const { journal, idea } = addIdea(journalWithTags(), "Pigeon detective story", "Writing");
    const result = renameTag(journal, "Writing", "  Short   stories ");
    expect(result.tag).toEqual({ name: "Short stories", plant: "coneflower" });
    expect(result.journal.tags.map((tag) => tag.name)).toEqual(["Coding", "Short stories"]);
    expect(result.journal.ideas.find((candidate) => candidate.id === idea.id)?.tag).toBe("Short stories");
  });

  it("allows changing only a tag's capitalization but blocks names another tag uses", () => {
    expect(renameTag(journalWithTags(), "Writing", "WRITING").tag.name).toBe("WRITING");
    expect(() => renameTag(journalWithTags(), "Writing", "coding")).toThrow("This tag already exists.");
    expect(() => renameTag(journalWithTags(), "Writing", "Unsorted")).toThrow("for ideas without a tag");
  });

  it("deletes a tag and moves its ideas to Unsorted with their text and waterings", () => {
    const planted = addIdea(journalWithTags(), "Pigeon detective story", "Writing", 1);
    const watered = waterIdea(planted.journal, planted.idea.id, "The pigeon did it", 2);
    const journal = deleteTag(watered, "Writing");
    expect(journal.tags.map((tag) => tag.name)).toEqual(["Coding"]);
    expect(journal.ideas[0]).toMatchObject({ tag: null, text: "Pigeon detective story" });
    expect(journal.ideas[0].waterings).toHaveLength(1);
  });

  it("rejects blank or overly long tag names", () => {
    expect(() => addTag(emptyJournal(), "  ", "blazingStar")).toThrow("Give the tag a name");
    expect(() => addTag(emptyJournal(), "x".repeat(25), "blazingStar")).toThrow("24 characters");
  });

  it("brings Version 1 ideas into the garden, dropping the built-in tags but keeping the user's own", () => {
    window.localStorage.setItem(
      VERSION_1_STORAGE_KEY,
      JSON.stringify({
        ideas: [
          { id: "a", text: "Old poem", tag: "Poems", createdAt: 5 },
          { id: "b", text: "Old code idea", tag: "Coding", createdAt: 4 },
        ],
        tags: ["Coding", "Writing", "Class", "Poems"],
      }),
    );
    const journal = loadJournal(window.localStorage);
    expect(journal.ideas.map((idea) => idea.tag)).toEqual(["Poems", null]);
    expect(journal.tags.map((tag) => tag.name)).toEqual(["Poems"]);
  });

  it("brings garden ideas over with their waterings, unsorting ideas from the built-in tags", () => {
    const watering = { id: "w", text: "More", createdAt: 6 };
    window.localStorage.setItem(
      GARDEN_STORAGE_KEY,
      JSON.stringify({
        version: 2,
        ideas: [{ id: "a", text: "Fish tank habit tracker", tag: "Coding", createdAt: 5, waterings: [watering] }],
        tags: [
          { name: "Coding", plant: "fern" },
          { name: "Writing", plant: "flower" },
          { name: "Class", plant: "fruit" },
        ],
      }),
    );
    const journal = loadJournal(window.localStorage);
    expect(journal.ideas).toEqual([{ id: "a", text: "Fish tank habit tracker", tag: null, createdAt: 5, waterings: [watering] }]);
    expect(journal.tags).toEqual([]);
  });

  it("switches tags saved with the old fern, flower, and fruit bush to native plants", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 3,
        ideas: [],
        tags: [
          { name: "Apps", plant: "fruit" },
          { name: "Poems", plant: "flower" },
          { name: "Games", plant: "fern" },
          { name: "Classes", plant: "violet" },
        ],
      }),
    );
    expect(loadJournal(window.localStorage).tags.map((tag) => tag.plant)).toEqual([
      "burOak",
      "coneflower",
      "blazingStar",
      "violet",
    ]);
  });

  describe("editing and deleting", () => {
    function threeIdeas() {
      let journal = emptyJournal();
      for (const [text, time] of [["First", 1], ["Second", 2], ["Third", 3]] as const) {
        journal = addIdea(journal, text, null, time).journal;
      }
      return journal;
    }

    it("changes an idea's text, trimmed, and refuses to leave it empty", () => {
      const journal = threeIdeas();
      const second = journal.ideas[1];
      expect(findText(editIdeaText(journal, second.id, "  Second, but better  "), second.id)).toBe("Second, but better");
      expect(() => editIdeaText(journal, second.id, "   ")).toThrow("needs some words");
    });

    it("deletes an idea, and Undo puts it back in the same place", () => {
      const journal = threeIdeas();
      const middle = journal.ideas[1];
      const without = deleteIdea(journal, middle.id);
      expect(without.ideas.map((idea) => idea.text)).toEqual(["Third", "First"]);
      expect(restoreIdea(without, middle, 1).ideas).toEqual(journal.ideas);
    });

    it("edits a watering's text, stamps when it was edited, and won't save it empty", () => {
      let journal = threeIdeas();
      const ideaId = journal.ideas[0].id;
      journal = waterIdea(journal, ideaId, "Frist note", 10);
      const wateringId = journal.ideas[0].waterings[0].id;
      const edited = editWatering(journal, ideaId, wateringId, " First note ", 50).ideas[0].waterings[0];
      expect(edited).toEqual({ id: wateringId, text: "First note", createdAt: 10, editedAt: 50 });
      expect(() => editWatering(journal, ideaId, wateringId, "  ")).toThrow("needs some words");
    });

    it("deletes one watering, and Undo puts it back in time order", () => {
      let journal = threeIdeas();
      const ideaId = journal.ideas[0].id;
      journal = waterIdea(journal, ideaId, "Early note", 10);
      journal = waterIdea(journal, ideaId, "Middle note", 20);
      journal = waterIdea(journal, ideaId, "Late note", 30);
      const middle = journal.ideas[0].waterings[1];
      const without = deleteWatering(journal, ideaId, middle.id);
      expect(without.ideas[0].waterings.map((watering) => watering.text)).toEqual(["Early note", "Late note"]);
      expect(restoreWatering(without, ideaId, middle).ideas[0].waterings).toEqual(journal.ideas[0].waterings);
      expect(() => deleteWatering(without, ideaId, middle.id)).toThrow("couldn't be found");
    });
  });

  it("refuses to load data in an unexpected format", () => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 3, ideas: "oops", tags: [] }));
    expect(() => loadJournal(window.localStorage)).toThrow("unexpected format");
  });
});

function findText(journal: ReturnType<typeof emptyJournal>, id: string): string | undefined {
  return journal.ideas.find((idea) => idea.id === id)?.text;
}
