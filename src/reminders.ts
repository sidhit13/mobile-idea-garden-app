import { isThirsty, lastTendedAt, type Idea, type JournalData } from "./ideaStore";

export const DISMISSED_REMINDERS_KEY = "idea-journal:dismissed-reminders";

/**
 * Reminders the user has dismissed: each idea's id, with when it had last been tended at the time.
 * Watering the idea changes that time, so if it goes thirsty again later, it's reminded about again.
 */
export type DismissedReminders = Record<string, number>;

/** Thirsty ideas the user hasn't dismissed, longest-neglected first. */
export function ideasNeedingWater(journal: JournalData, dismissed: DismissedReminders, now = Date.now()): Idea[] {
  return journal.ideas
    .filter((idea) => isThirsty(idea, now) && dismissed[idea.id] !== lastTendedAt(idea))
    .sort((first, second) => lastTendedAt(first) - lastTendedAt(second));
}

/** Reads dismissed reminders, treating anything missing or unreadable as none dismissed. */
export function loadDismissedReminders(storage: Storage): DismissedReminders {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(DISMISSED_REMINDERS_KEY) ?? "{}");
    if (typeof parsed !== "object" || parsed === null) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, number] => typeof entry[1] === "number"),
    );
  } catch {
    return {};
  }
}

/** Records these ideas' reminders as dismissed, and returns the updated set. */
export function dismissReminders(storage: Storage, dismissed: DismissedReminders, ideas: Idea[]): DismissedReminders {
  const updated = { ...dismissed };
  for (const idea of ideas) {
    updated[idea.id] = lastTendedAt(idea);
  }
  storage.setItem(DISMISSED_REMINDERS_KEY, JSON.stringify(updated));
  return updated;
}
