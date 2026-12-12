import { describe, expect, it } from "vitest";
import { addIdea, emptyJournal, isThirsty, THIRSTY_AFTER_MS, waterIdea } from "./ideaStore";
import { dismissReminders, ideasNeedingWater, loadDismissedReminders } from "./reminders";

const DAY = 24 * 60 * 60 * 1000;
const PLANTED = Date.UTC(2026, 9, 1);

describe("reminders", () => {
  it("counts 5 days from planting when an idea has never been watered", () => {
    const { idea } = addIdea(emptyJournal(), "Old idea", null, PLANTED);
    expect(isThirsty(idea, PLANTED + THIRSTY_AFTER_MS - 1)).toBe(false);
    expect(isThirsty(idea, PLANTED + THIRSTY_AFTER_MS)).toBe(true);
  });

  it("restarts the 5-day count at the last watering", () => {
    const planted = addIdea(emptyJournal(), "Old idea", null, PLANTED);
    const watered = waterIdea(planted.journal, planted.idea.id, "More", PLANTED + 4 * DAY).ideas[0];
    expect(isThirsty(watered, PLANTED + 6 * DAY)).toBe(false);
    expect(isThirsty(watered, PLANTED + 9 * DAY)).toBe(true);
  });

  it("lists thirsty ideas longest-neglected first, leaving out dismissed ones until they're watered", () => {
    window.localStorage.clear();
    let journal = addIdea(emptyJournal(), "Older", null, PLANTED).journal;
    journal = addIdea(journal, "Newer", null, PLANTED + DAY).journal;
    journal = addIdea(journal, "Fresh", null, PLANTED + 9 * DAY).journal;
    const now = PLANTED + 10 * DAY;
    expect(ideasNeedingWater(journal, {}, now).map((idea) => idea.text)).toEqual(["Older", "Newer"]);

    const dismissed = dismissReminders(window.localStorage, {}, ideasNeedingWater(journal, {}, now));
    expect(ideasNeedingWater(journal, loadDismissedReminders(window.localStorage), now)).toEqual([]);

    // Watering "Older", then letting it go thirsty again, brings its reminder back. "Newer" stays
    // dismissed because it was never watered, and "Fresh" has since gone 5+ days without water.
    const older = journal.ideas.find((idea) => idea.text === "Older")!;
    journal = waterIdea(journal, older.id, "Revisited", now);
    expect(ideasNeedingWater(journal, dismissed, now + 6 * DAY).map((idea) => idea.text)).toEqual(["Fresh", "Older"]);
  });

  it("treats unreadable saved dismissals as none", () => {
    window.localStorage.setItem("idea-journal:dismissed-reminders", "not json");
    expect(loadDismissedReminders(window.localStorage)).toEqual({});
  });
});
