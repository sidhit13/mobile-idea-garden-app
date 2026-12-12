import { describe, expect, it } from "vitest";
import { FULL_GROWTH_WATERINGS, plantScale, plantSvg } from "./plants";

function count(svg: string, className: string): number {
  return svg.split(`class="${className}"`).length - 1;
}

describe("plants", () => {
  it("adds a frond, flower, or fruit for each watering", () => {
    expect(count(plantSvg("violet", 3, ""), "violet-flower")).toBe(3);
    expect(count(plantSvg("coneflower", 3, ""), "coneflower-head")).toBe(3);
    expect(count(plantSvg("blazingStar", 3, ""), "spike")).toBe(3);
    expect(count(plantSvg("burOak", 3, ""), "acorn")).toBe(3);
    expect(count(plantSvg("wildflower", 3, ""), "floret")).toBe(3);
  });

  it("starts every plant as a seedling with no blooms, spikes, or acorns", () => {
    expect(count(plantSvg("violet", 0, ""), "violet-flower")).toBe(0);
    expect(count(plantSvg("coneflower", 0, ""), "coneflower-head")).toBe(0);
    expect(count(plantSvg("blazingStar", 0, ""), "spike")).toBe(0);
    expect(count(plantSvg("burOak", 0, ""), "acorn")).toBe(0);
  });

  it("keeps growing larger after it is full, up to a limit", () => {
    expect(plantScale(1)).toBeLessThan(plantScale(FULL_GROWTH_WATERINGS));
    expect(plantScale(FULL_GROWTH_WATERINGS)).toBeLessThan(plantScale(FULL_GROWTH_WATERINGS + 3));
    expect(plantScale(1000)).toBe(1.2);
    expect(count(plantSvg("burOak", 50, ""), "acorn")).toBe(FULL_GROWTH_WATERINGS);
  });
});
