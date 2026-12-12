import { describe, expect, it } from "vitest";
import { buildSuggestionPrompt, explainFailure, parseSuggestionRequest, parseSuggestions } from "./suggestionRequest";

describe("suggestion requests", () => {
  it("includes the idea and every watering in what the AI reads", () => {
    const prompt = buildSuggestionPrompt({ text: "Pigeon detective story", waterings: ["The pigeon did it", "Set it in Urbana"] });
    expect(prompt).toContain("Pigeon detective story");
    expect(prompt).toContain("The pigeon did it");
    expect(prompt).toContain("Set it in Urbana");
  });

  it("refuses requests with no idea, the wrong shape, or too much text", () => {
    expect(parseSuggestionRequest({ text: "An idea", waterings: ["A note"] })).toEqual({ text: "An idea", waterings: ["A note"] });
    expect(() => parseSuggestionRequest({ text: "  ", waterings: [] })).toThrow();
    expect(() => parseSuggestionRequest({ text: "An idea", waterings: "A note" })).toThrow();
    expect(() => parseSuggestionRequest({ text: "x".repeat(30000), waterings: [] })).toThrow("too long");
  });

  it("explains running out of free uses and a busy AI, whatever kind of error object they arrive in", () => {
    expect(explainFailure({ status: 429 })).toEqual({ status: 429, error: "The free limit is used up for now. Try again later." });
    expect(explainFailure({ status: 503 })).toEqual({ status: 503, error: "Google's AI is busy right now. Try again in a minute." });
    expect(explainFailure(new Error("Something else")).status).toBe(502);
  });

  it("accepts 5 to 8 suggestions and refuses anything else", () => {
    const list = (count: number) => JSON.stringify({ suggestions: Array.from({ length: count }, (_, index) => ` Step ${index} `) });
    expect(parseSuggestions(list(5))).toHaveLength(5);
    expect(parseSuggestions(list(8))[0]).toBe("Step 0");
    expect(() => parseSuggestions(list(4))).toThrow();
    expect(() => parseSuggestions(list(9))).toThrow();
    expect(() => parseSuggestions("not json")).toThrow();
  });
});
