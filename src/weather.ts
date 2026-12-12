export type Weather = "sunny" | "partlyCloudy" | "overcast" | "rain";
export type TimeOfDay = "dawn" | "day" | "afternoon" | "dusk" | "night";

export const WEATHERS: Weather[] = ["sunny", "partlyCloudy", "overcast", "rain"];
export const TIMES_OF_DAY: TimeOfDay[] = ["dawn", "day", "afternoon", "dusk", "night"];

export const WEATHER_PERIOD_MS = 30 * 60 * 1000;

export const WEATHER_NAMES: Record<Weather, string> = {
  sunny: "Sunny",
  partlyCloudy: "Partly cloudy",
  overcast: "Overcast",
  rain: "Light rain",
};

/**
 * The order the weather moves through, one step per 30 minutes. Neighbors are always different
 * and change gradually, so sunshine never turns straight into rain. Ten steps (five hours) don't
 * divide a day evenly, so the same clock time gets different weather from one day to the next.
 */
const WEATHER_PATTERN: Weather[] = [
  "sunny",
  "partlyCloudy",
  "sunny",
  "partlyCloudy",
  "overcast",
  "rain",
  "overcast",
  "rain",
  "overcast",
  "partlyCloudy",
];

/** The weather for the 30-minute period containing this moment. Everyone sees the same weather at the same time. */
export function weatherAt(time: number): Weather {
  const period = Math.floor(time / WEATHER_PERIOD_MS);
  return WEATHER_PATTERN[period % WEATHER_PATTERN.length];
}

/** Dawn 6–8 AM, day 8 AM–noon, afternoon noon–5 PM, dusk 5–8 PM, night 8 PM–6 AM, by the device's own clock. */
export function timeOfDayAt(date: Date): TimeOfDay {
  const hour = date.getHours();
  if (hour >= 6 && hour < 8) {
    return "dawn";
  }
  if (hour >= 8 && hour < 12) {
    return "day";
  }
  if (hour >= 12 && hour < 17) {
    return "afternoon";
  }
  if (hour >= 17 && hour < 20) {
    return "dusk";
  }
  return "night";
}

/** A short description for screen readers, like "Light rain at night". */
export function describeConditions(weather: Weather, timeOfDay: TimeOfDay): string {
  const when = {
    dawn: "at dawn",
    day: "in the morning",
    afternoon: "in the afternoon",
    dusk: "at dusk",
    night: "at night",
  }[timeOfDay];
  return `${WEATHER_NAMES[weather]} ${when}`;
}
