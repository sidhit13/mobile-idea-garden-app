import { describe, expect, it } from "vitest";
import css from "./style.css?raw";

/** How strongly two "#rrggbb" colors stand apart, from 1 (identical) to 21 (black on white). */
function contrast(first: string, second: string): number {
  const luminance = (color: string) => {
    const [red, green, blue] = [1, 3, 5].map((start) => {
      const channel = parseInt(color.slice(start, start + 2), 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

function colorsIn(theme: string): Record<string, string> {
  return Object.fromEntries([...theme.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map((match) => [match[1], match[2]]));
}

describe("styles", () => {
  // Two animations with the same name silently replace each other: the rain once took over the watering drops.
  it("gives every animation its own name", () => {
    const names = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((match) => match[1]);
    expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([]);
  });

  it("gives Plant New Ideas, Completed, Doodle, and Account a light brown background in light mode only, with text that stays easy to read", () => {
    const brown = css.match(/:root\[data-theme="light"\] body:has\(\.garden-page, \.tend-page, \.doodle-page, \.account-page\) \{[^}]*\}/)?.[0];
    expect(brown).toBeDefined();
    const colors = colorsIn(brown!);
    for (const background of [colors["brown-top"], colors["brown-bottom"]]) {
      expect(contrast(colorsIn(css.slice(0, css.indexOf('data-theme="dark"'))).text, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.muted, background)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(colors.success, background)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps highlighted search words readable, with fixed colors in light and dark mode", () => {
    const mark = css.match(/\.search-result mark \{[^}]*\}/)![0];
    const background = /background: (#[0-9a-f]{6})/.exec(mark)![1];
    const text = /\bcolor: (#[0-9a-f]{6})/.exec(mark)![1];
    expect(contrast(text, background)).toBeGreaterThanOrEqual(7);
  });

  it("keeps a highlighted tag in search results joined to the rest of its word", () => {
    expect(css.match(/\.search-result \.entry-label \{[^}]*\}/)?.[0]).toContain("display: block");
  });

  it("gives buttons that do similar things one shared look", () => {
    // Main, Secondary, and Delete share one rule for their shape and height.
    const shared = css.match(/\.primary,\s*\.secondary,\s*\.danger \{[^}]*\}/)?.[0];
    expect(shared).toContain("min-height: 48px");
    expect(shared).toContain("border-radius: 12px");
    // Quiet buttons, including Undo, Change tag, and Back, are green text with no underline.
    const quiet = css.match(/\.link,\s*\.undo-button,\s*\.change-tag,\s*\.back \{[^}]*\}/)?.[0];
    expect(quiet).toContain("color: var(--accent)");
    expect(quiet).toContain("text-decoration: none");
    expect(css).not.toMatch(/\.(undo-button|change-tag) \{[^}]*text-decoration: underline/);
  });

  it("keeps the title's letters and green stems easy to see on the band, in light and dark mode", () => {
    const light = {
      ...colorsIn(css.slice(0, css.indexOf('data-theme="dark"'))),
      ...colorsIn(css.match(/\.header-band \{[^}]*\}/)![0]),
    };
    const dark = {
      ...colorsIn(css.match(/:root\[data-theme="dark"\] \{[^}]*\}/)![0]),
      ...colorsIn(css.match(/:root\[data-theme="dark"\] \.header-band \{[^}]*\}/)![0]),
    };
    expect(contrast(light["band-ink"], light.band)).toBeGreaterThanOrEqual(7);
    expect(contrast(dark["band-ink"], dark.band)).toBeGreaterThanOrEqual(7);
    expect(contrast(light.stem, light.band)).toBeGreaterThanOrEqual(3);
    expect(contrast(dark.stem, dark.band)).toBeGreaterThanOrEqual(3);
  });

  it("puts the tab bar on the same clay as the top band, with labels that are easy to read", () => {
    const bar = css.match(/\.view-toggle \{[^}]*\}/)![0];
    expect(bar).toContain("background: var(--band)");
    expect(css.match(/\.view-toggle a \{[^}]*\}/)![0]).toContain("color: var(--band-ink)");
  });

  it("keeps an idea's tag on one line beside its pencil", () => {
    expect(css.match(/\.tag-line \.idea-tag \{[^}]*\}/)?.[0]).toContain("white-space: nowrap");
  });

  it("shows the willow owls only on nights without rain, and keeps them still for reduced motion", () => {
    expect(css.match(/\.willow-owl \{[^}]*\}/)?.[0]).toContain("display: none");
    expect(css).toMatch(/\.garden-scene\[data-time="night"\]:not\(\[data-weather="rain"\]\) \.willow-owl \{\s*display: block;/);
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toContain(".owl-head");
    expect(reduced).toContain(".owl-lids ellipse");
  });

  it("outlines the Doodle tool groups so they stand out from the page", () => {
    for (const group of [".doodle-tool-group", ".doodle-colors"]) {
      const rule = css.match(new RegExp(`\\${group} \\{[^}]*\\}`))![0];
      expect(rule).toContain("border: 2px solid var(--accent)");
    }
  });

  it("draws a smaller check circle but keeps a 44px tap area", () => {
    const button = css.match(/\.complete-idea \{[^}]*\}/)![0];
    expect(button).toContain("width: 44px");
    expect(button).toContain("height: 44px");
    expect(css.match(/\.complete-idea::before \{[^}]*\}/)?.[0]).toContain("inset: 6px");
  });

  it("outlines the light/dark switch like the other buttons in the top bar", () => {
    for (const button of [".theme-switch", ".help-button", ".backup-button"]) {
      expect(css.match(new RegExp(`\\${button} \\{[^}]*\\}`))![0]).toContain("border: 2px solid var(--accent)");
    }
  });

  it("wraps long tag names on the box labels instead of cutting them off", () => {
    const label = css.match(/\.bed-label \{[^}]*\}/)![0];
    expect(label).not.toContain("text-overflow");
    expect(label).not.toContain("nowrap");
  });

  it("outlines the lighter buttons so people with limited eyesight can see their shape in both themes", () => {
    expect(css.match(/\.secondary \{[^}]*\}/)?.[0]).toContain("border: 2px solid var(--accent);");
    const light = colorsIn(css.slice(0, css.indexOf('data-theme="dark"')));
    const dark = colorsIn(css.match(/:root\[data-theme="dark"\] \{[^}]*\}/)![0]);
    for (const theme of [light, dark]) {
      for (const background of [theme.bg, theme.surface, theme["accent-soft"]]) {
        expect(contrast(theme.accent, background)).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
