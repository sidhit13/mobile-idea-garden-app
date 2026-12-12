import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { catNapsNow, FIRST_VISITOR_DELAY_MS, seedsDriftNow, VISITOR_INTERVAL_MS, visitorsFor } from "./gardenAnimals";
import { createGardenScene } from "./gardenScene";
import { addIdea, addTag, completeIdea, emptyJournal } from "./ideaStore";
import type { TimeOfDay, Weather } from "./weather";

function gardenWith(weather: Weather, timeOfDay: TimeOfDay): HTMLElement {
  const { journal } = addTag(emptyJournal(), "Poems", "coneflower");
  const planted = addIdea(journal, "A poem", "Poems");
  const scene = createGardenScene(completeIdea(planted.journal, planted.idea.id), { fixed: { weather, timeOfDay } });
  document.body.replaceChildren(scene);
  return scene;
}

describe("garden animals", () => {
  it("picks animals that fit the weather and time of day", () => {
    expect(visitorsFor("sunny", "afternoon")).toEqual(["butterfly", "bee", "bird", "rabbit"]);
    expect(visitorsFor("rain", "day")).toEqual(["snail"]);
    expect(visitorsFor("overcast", "dusk")).toEqual(["bird", "rabbit", "snail"]);
    expect(visitorsFor("sunny", "night")).toEqual(["cat", "owl"]);
    expect(visitorsFor("rain", "night")).toEqual(["snail"]);
  });

  it("naps a cat only on sunny afternoons", () => {
    expect(catNapsNow("sunny", "afternoon")).toBe(true);
    expect(catNapsNow("sunny", "day")).toBe(false);
    expect(catNapsNow("partlyCloudy", "afternoon")).toBe(false);
  });

  it("lets dandelion seeds drift by day, but not at night or in the rain", () => {
    expect(seedsDriftNow("sunny", "day")).toBe(true);
    expect(seedsDriftNow("overcast", "dusk")).toBe(true);
    expect(seedsDriftNow("sunny", "night")).toBe(false);
    expect(seedsDriftNow("rain", "afternoon")).toBe(false);
  });

  describe("in the garden", () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("sends a visitor within a second of opening and then every 9 seconds", () => {
      expect(FIRST_VISITOR_DELAY_MS).toBeLessThanOrEqual(1000);
      expect(VISITOR_INTERVAL_MS).toBe(9000);
      const scene = gardenWith("sunny", "day");
      expect(scene.querySelectorAll(".visitor")).toHaveLength(0);
      vi.advanceTimersByTime(FIRST_VISITOR_DELAY_MS);
      expect(scene.querySelectorAll(".visitor")).toHaveLength(1);
      vi.advanceTimersByTime(VISITOR_INTERVAL_MS);
      expect(scene.querySelectorAll(".visitor")).toHaveLength(2);
      const kinds = [...scene.querySelectorAll(".visitor")].map((visitor) => visitor.className);
      kinds.forEach((kind) => expect(kind).toMatch(/visitor-(butterfly|bee|bird|rabbit)/));
    });

    it("shows a napping cat in front of the front box on a sunny afternoon, and fireflies only at night", () => {
      const afternoon = gardenWith("sunny", "afternoon");
      const cat = afternoon.querySelector(".napping-cat");
      expect(cat?.previousElementSibling?.classList.contains("scene-bed")).toBe(true);
      expect(afternoon.querySelector<HTMLElement>(".fireflies")?.hidden).toBe(true);

      const night = gardenWith("sunny", "night");
      expect(night.querySelector(".napping-cat")).toBeNull();
      expect(night.querySelector<HTMLElement>(".fireflies")?.hidden).toBe(false);
    });

    it("perches one owl on the left willow, kept out of what screen readers announce", () => {
      const scene = gardenWith("sunny", "night");
      expect(scene.querySelector(".willow-left .willow-owl .owl-eye")).not.toBeNull();
      expect(scene.querySelector(".willow-right .willow-owl")).toBeNull();
      expect(scene.querySelector(".willow-left")?.getAttribute("aria-hidden")).toBe("true");
    });

    it("sends an owl flying across the sky at night", () => {
      const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.99);
      const scene = gardenWith("sunny", "night");
      vi.advanceTimersByTime(FIRST_VISITOR_DELAY_MS);
      expect(scene.querySelector(".sky .visitor-owl")).not.toBeNull();
      randomSpy.mockRestore();
    });

    it("shows drifting seeds in the daytime garden, hidden at night", () => {
      expect(gardenWith("sunny", "day").querySelector<HTMLElement>(".drifting-seeds")?.hidden).toBe(false);
      expect(gardenWith("sunny", "day").querySelectorAll(".drifting-seeds i").length).toBeGreaterThan(0);
      expect(gardenWith("sunny", "night").querySelector<HTMLElement>(".drifting-seeds")?.hidden).toBe(true);
    });

    it("grows the plants in one after another, and wiggles a plant when it's tapped", () => {
      let { journal } = addTag(emptyJournal(), "Poems", "coneflower");
      for (const text of ["One", "Two", "Three"]) {
        const planted = addIdea(journal, text, "Poems");
        journal = completeIdea(planted.journal, planted.idea.id);
      }
      const scene = createGardenScene(journal, { fixed: { weather: "sunny", timeOfDay: "day" } });
      document.body.replaceChildren(scene);
      const plants = [...scene.querySelectorAll<HTMLButtonElement>(".scene-plant")];
      expect(plants.map((plant) => plant.style.getPropertyValue("--grow-delay"))).toEqual(["0ms", "90ms", "180ms"]);

      plants[1].click();
      expect(plants[1].classList.contains("wiggle")).toBe(true);
      // The test browser has no AnimationEvent, so a plain event stands in for the wiggle ending.
      plants[1].dispatchEvent(new Event("animationend", { bubbles: true }));
      expect(plants[1].classList.contains("wiggle")).toBe(false);
    });

    it("keeps animals out of what screen readers announce", () => {
      const scene = gardenWith("sunny", "afternoon");
      vi.advanceTimersByTime(FIRST_VISITOR_DELAY_MS);
      for (const animal of scene.querySelectorAll(".visitor, .napping-cat, .fireflies, .drifting-seeds")) {
        expect(animal.getAttribute("aria-hidden")).toBe("true");
      }
    });
  });
});
