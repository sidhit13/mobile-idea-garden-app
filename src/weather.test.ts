import { describe, expect, it } from "vitest";
import { describeConditions, timeOfDayAt, WEATHER_PERIOD_MS, weatherAt, WEATHERS } from "./weather";

const START = new Date(2026, 9, 18, 12, 0).getTime();

describe("weather", () => {
  it("stays the same within a 30-minute period", () => {
    const periodStart = Math.floor(START / WEATHER_PERIOD_MS) * WEATHER_PERIOD_MS;
    expect(weatherAt(periodStart)).toBe(weatherAt(periodStart + WEATHER_PERIOD_MS - 1));
  });

  it("changes every 30 minutes and never jumps straight between sunny and rain", () => {
    for (let period = 0; period < 48; period++) {
      const now = weatherAt(START + period * WEATHER_PERIOD_MS);
      const next = weatherAt(START + (period + 1) * WEATHER_PERIOD_MS);
      expect(next).not.toBe(now);
      expect([now, next].sort()).not.toEqual(["rain", "sunny"]);
    }
  });

  it("shows every kind of weather over a day", () => {
    const seen = new Set(Array.from({ length: 48 }, (_, period) => weatherAt(START + period * WEATHER_PERIOD_MS)));
    expect([...seen].sort()).toEqual([...WEATHERS].sort());
  });

  it("gives the same clock time different weather on different days", () => {
    const day = 24 * 60 * 60 * 1000;
    const sameTimeEachDay = Array.from({ length: 5 }, (_, days) => weatherAt(START + days * day));
    expect(new Set(sameTimeEachDay).size).toBeGreaterThan(1);
  });

  it("follows the real time of day", () => {
    const at = (hour: number) => timeOfDayAt(new Date(2026, 9, 18, hour, 30));
    expect([at(5), at(6), at(9), at(12), at(16), at(17), at(19), at(20), at(23)]).toEqual([
      "night",
      "dawn",
      "day",
      "afternoon",
      "afternoon",
      "dusk",
      "dusk",
      "night",
      "night",
    ]);
  });

  it("describes the conditions in words for screen readers", () => {
    expect(describeConditions("rain", "night")).toBe("Light rain at night");
  });
});
