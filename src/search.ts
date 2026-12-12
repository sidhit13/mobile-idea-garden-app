import type { Idea, JournalData, Watering } from "./ideaStore";

export interface SearchResult {
  idea: Idea;
  /** The first watering that contains a searched word, to show why the idea matched. */
  matchingWatering?: Watering;
}

/** The separate words in a search, lowercased, so "Train  STATION" looks for "train" and "station". */
export function searchWords(query: string): string[] {
  return query.toLowerCase().split(/\s+/).filter((word) => word !== "");
}

/**
 * Every idea, active or completed, whose text, tag, and waterings together contain all the searched
 * words, ignoring case, newest first. An empty search finds nothing.
 */
export function searchIdeas(journal: JournalData, query: string): SearchResult[] {
  const words = searchWords(query);
  if (words.length === 0) {
    return [];
  }
  const contains = (text: string, word: string) => text.toLowerCase().includes(word);
  return journal.ideas
    .filter((idea) =>
      words.every(
        (word) =>
          contains(idea.text, word) ||
          (idea.tag !== null && contains(idea.tag, word)) ||
          idea.waterings.some((watering) => contains(watering.text, word)),
      ),
    )
    .sort((first, second) => second.createdAt - first.createdAt)
    .map((idea) => ({
      idea,
      matchingWatering: idea.waterings.find((watering) => words.some((word) => contains(watering.text, word))),
    }));
}

/**
 * Splits text into pieces, marking the ones that match a searched word, so they can be highlighted
 * without putting the text into HTML.
 */
export function highlightParts(text: string, words: string[]): { text: string; isMatch: boolean }[] {
  if (words.length === 0) {
    return [{ text, isMatch: false }];
  }
  const escaped = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return text
    .split(new RegExp(`(${escaped.join("|")})`, "gi"))
    .filter((part) => part !== "")
    .map((part) => ({ text: part, isMatch: words.includes(part.toLowerCase()) }));
}
