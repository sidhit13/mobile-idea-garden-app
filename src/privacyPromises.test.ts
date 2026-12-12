import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Idea } from "./ideaStore";
import { askForSuggestions } from "./suggestions";

// public/privacy.html makes promises about what the app does with people's data. These tests check the
// code still keeps them, so a change that breaks one fails here and points back to the policy.

// Tests run from the project folder.
const policy = readFileSync(join("public", "privacy.html"), "utf8");

describe("the privacy policy's promises", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Suggest next steps sends only the idea's text and waterings, never photos, tags, or anything else", async () => {
    const fetchMock = vi.fn(async () => Response.json({ suggestions: ["One", "Two", "Three", "Four", "Five"] }));
    vi.stubGlobal("fetch", fetchMock);
    const idea = {
      id: "idea-1",
      text: "Pigeon detective story",
      tag: "Writing",
      createdAt: 0,
      photos: ["data:image/jpeg;base64,cGhvdG8="],
      waterings: [{ id: "w-1", text: "The pigeon did it", createdAt: 1 }],
    } as unknown as Idea;

    await askForSuggestions(idea);

    const sent = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body)) as object;
    expect(sent).toEqual({ text: "Pigeon detective story", waterings: ["The pigeon did it"] });
    expect(policy).toContain("one idea's text\n          and its waterings");
  });

  it("never uses location, as the policy says", () => {
    const appCode = readdirSync("src")
      .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
      .map((name) => readFileSync(join("src", name), "utf8"))
      .join("\n");
    expect(appCode).not.toMatch(/geolocation/i);
    expect(policy).toContain("It doesn't use your location.");
  });

  it("loads its font from the app itself, not Google, so visitors' addresses aren't shared", () => {
    const pageAndStyles = [readFileSync("index.html", "utf8"), readFileSync(join("src", "style.css"), "utf8"), readFileSync(join("src", "main.ts"), "utf8")].join("\n");
    expect(pageAndStyles).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
    expect(pageAndStyles).toContain('import "@fontsource-variable/nunito/wght.css"');
  });
});
