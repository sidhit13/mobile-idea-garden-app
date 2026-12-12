import { describe, expect, it } from "vitest";
import { createThemeSwitch } from "./theme";

/** A stand-in for the phone's dark mode setting that the test can flip. */
function phoneSetting(dark: boolean) {
  const listeners: (() => void)[] = [];
  const query = {
    matches: dark,
    addEventListener: (_type: string, listener: () => void) => listeners.push(listener),
  };
  const win = { document, matchMedia: () => query } as unknown as Window;
  return {
    win,
    switchPhoneTo(nowDark: boolean) {
      query.matches = nowDark;
      listeners.forEach((listener) => listener());
    },
  };
}

const shown = () => document.documentElement.dataset.theme;

describe("theme switch", () => {
  it("starts out matching the phone and follows it until the switch is used", () => {
    const phone = phoneSetting(true);
    createThemeSwitch(phone.win);
    expect(shown()).toBe("dark");
    phone.switchPhoneTo(false);
    expect(shown()).toBe("light");
  });

  it("flips light and dark while the app is open, then ignores the phone until reopened", () => {
    const phone = phoneSetting(false);
    const themeSwitch = createThemeSwitch(phone.win);
    expect(themeSwitch.toggle()).toBe("dark");
    expect(shown()).toBe("dark");
    phone.switchPhoneTo(false);
    expect(shown()).toBe("dark");
    expect(themeSwitch.toggle()).toBe("light");
    expect(shown()).toBe("light");
  });

  it("keeps the choice through a refresh, but matches the phone again once the app is closed", () => {
    const phone = phoneSetting(false);
    const thisVisit = new Map<string, string>();
    const visitStorage = {
      getItem: (key: string) => thisVisit.get(key) ?? null,
      setItem: (key: string, value: string) => thisVisit.set(key, value),
    } as unknown as Storage;

    createThemeSwitch(phone.win, undefined, visitStorage).toggle();
    expect(shown()).toBe("dark");

    createThemeSwitch(phone.win, undefined, visitStorage);
    expect(shown()).toBe("dark");

    thisVisit.clear();
    createThemeSwitch(phone.win, undefined, visitStorage);
    expect(shown()).toBe("light");
  });
});
