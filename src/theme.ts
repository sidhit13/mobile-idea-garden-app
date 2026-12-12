export type Theme = "light" | "dark";

/** Where the switch's choice is kept for this visit. Session storage survives refreshes but not closing the app. */
export const THEME_THIS_VISIT_KEY = "idea-journal:theme-this-visit";

/** The color iPhone uses for the status bar area, matching each theme's background. */
const BAR_COLORS: Record<Theme, string> = { light: "#f3f1e7", dark: "#161b16" };

export interface ThemeSwitch {
  current: () => Theme;
  /** Flips light and dark for as long as the app stays open. */
  toggle: () => Theme;
}

/**
 * Light or dark mode. The app starts out matching the phone, and keeps matching it if the phone
 * switches on its own, until the user flips the switch. That choice lasts through refreshes but
 * not closing the app, so reopening the app goes back to matching the phone.
 */
export function createThemeSwitch(
  win: Window,
  onChange: (theme: Theme) => void = () => {},
  visitStorage: Storage | undefined = sessionStorageOf(win),
): ThemeSwitch {
  const phoneSetting = typeof win.matchMedia === "function" ? win.matchMedia("(prefers-color-scheme: dark)") : null;
  const phoneTheme = (): Theme => (phoneSetting?.matches === true ? "dark" : "light");
  let chosenWhileOpen = readChoice(visitStorage);

  const apply = (theme: Theme) => {
    win.document.documentElement.dataset.theme = theme;
    win.document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR_COLORS[theme]);
    onChange(theme);
  };

  phoneSetting?.addEventListener("change", () => {
    if (chosenWhileOpen === undefined) {
      apply(phoneTheme());
    }
  });
  apply(chosenWhileOpen ?? phoneTheme());

  return {
    current: () => chosenWhileOpen ?? phoneTheme(),
    toggle: () => {
      chosenWhileOpen = (chosenWhileOpen ?? phoneTheme()) === "dark" ? "light" : "dark";
      try {
        visitStorage?.setItem(THEME_THIS_VISIT_KEY, chosenWhileOpen);
      } catch {
        // If the browser won't save it, the choice still holds until the page is refreshed.
      }
      apply(chosenWhileOpen);
      return chosenWhileOpen;
    },
  };
}

function readChoice(visitStorage: Storage | undefined): Theme | undefined {
  try {
    const saved = visitStorage?.getItem(THEME_THIS_VISIT_KEY);
    return saved === "light" || saved === "dark" ? saved : undefined;
  } catch {
    return undefined;
  }
}

/** Some browsers block session storage (for example in private modes), so treat it as optional. */
function sessionStorageOf(win: Window): Storage | undefined {
  try {
    return win.sessionStorage;
  } catch {
    return undefined;
  }
}
