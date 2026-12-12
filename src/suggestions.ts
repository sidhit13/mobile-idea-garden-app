import { Capacitor } from "@capacitor/core";
import type { Idea } from "./ideaStore";

/** The website asks its own server; the iPhone app has no server of its own, so it asks the live site's. */
const SUGGESTIONS_ADDRESS = Capacitor.isNativePlatform()
  ? "https://mobile-idea-garden.vercel.app/api/suggest"
  : "/api/suggest";

/** Asks the app's server for next steps for an idea, or throws an Error that explains what to do. */
export async function askForSuggestions(idea: Idea): Promise<string[]> {
  let response: Response;
  try {
    response = await fetch(SUGGESTIONS_ADDRESS, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: idea.text, waterings: idea.waterings.map((watering) => watering.text) }),
    });
  } catch {
    throw new Error("Couldn't reach the suggestions service. Check your internet connection and try again.");
  }
  const answer = (await response.json().catch(() => null)) as { suggestions?: string[]; error?: string } | null;
  if (!response.ok || answer?.suggestions === undefined) {
    throw new Error(answer?.error ?? "Suggestions aren't available right now. Try again later.");
  }
  return answer.suggestions;
}
