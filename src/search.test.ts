import { describe, expect, it } from "vitest";
import { addIdea, addTag, completeIdea, emptyJournal, waterIdea, type JournalData } from "./ideaStore";
import { highlightParts, searchIdeas, searchWords } from "./search";

/** An active detective story with waterings, a completed rain song tagged Songs, and a newer poem. */
function sampleJournal(): JournalData {
  const story = addIdea(addTag(emptyJournal(), "Songs", "coneflower").journal, "Pigeon detective story", null, 100);
  let journal = waterIdea(story.journal, story.idea.id, "The pigeon did it", 110);
  journal = waterIdea(journal, story.idea.id, "Set it in a TRAIN station", 120);
  const song = addIdea(journal, "A song about rain", "Songs", 200);
  journal = addIdea(song.journal, "Untitled chorus", "Songs", 210).journal;
  journal = completeIdea(journal, song.idea.id, 250);
  return addIdea(journal, "A poem about the train home", null, 300).journal;
}

const texts = (journal: JournalData, query: string) => searchIdeas(journal, query).map((result) => result.idea.text);

describe("search", () => {
  it("finds words in an idea's text, ignoring case, newest first", () => {
    expect(texts(sampleJournal(), "POEM")).toEqual(["A poem about the train home"]);
    expect(texts(sampleJournal(), "about")).toEqual(["A poem about the train home", "A song about rain"]);
  });

  it("finds ideas by their waterings and says which watering matched", () => {
    const results = searchIdeas(sampleJournal(), "train");
    expect(results.map((result) => result.idea.text)).toEqual(["A poem about the train home", "Pigeon detective story"]);
    expect(results[0].matchingWatering).toBeUndefined();
    expect(results[1].matchingWatering?.text).toBe("Set it in a TRAIN station");
  });

  it("includes completed ideas", () => {
    const [result] = searchIdeas(sampleJournal(), "rain song");
    expect(result.idea.text).toBe("A song about rain");
    expect(result.idea.completedAt).toBe(250);
  });

  it("needs every word to appear somewhere in the idea or its waterings", () => {
    expect(texts(sampleJournal(), "pigeon station")).toEqual(["Pigeon detective story"]);
    expect(texts(sampleJournal(), "pigeon poem")).toEqual([]);
  });

  it("finds every idea with a tag by the tag's name, and combines it with other words", () => {
    expect(texts(sampleJournal(), "songs")).toEqual(["Untitled chorus", "A song about rain"]);
    expect(texts(sampleJournal(), "songs rain")).toEqual(["A song about rain"]);
  });

  it("finds nothing for an empty search", () => {
    expect(searchIdeas(sampleJournal(), "   ")).toEqual([]);
    expect(searchWords("  Train   STATION ")).toEqual(["train", "station"]);
  });

  it("marks the matching words for highlighting, even ones with symbols in them", () => {
    expect(highlightParts("Set it in a TRAIN station", ["train"])).toEqual([
      { text: "Set it in a ", isMatch: false },
      { text: "TRAIN", isMatch: true },
      { text: " station", isMatch: false },
    ]);
    expect(highlightParts("Costs $5 (maybe)", ["(maybe)"])).toEqual([
      { text: "Costs $5 ", isMatch: false },
      { text: "(maybe)", isMatch: true },
    ]);
  });
});
