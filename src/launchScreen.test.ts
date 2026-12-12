import { describe, expect, it, vi } from "vitest";
import { hideLaunchScreenOnceDrawn } from "./launchScreen";

/** Lets the MutationObserver see the latest change. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("hideLaunchScreenOnceDrawn", () => {
  it("keeps the launch screen up until a real screen is drawn, then hides it once", async () => {
    const root = document.createElement("div");
    const hide = vi.fn(() => Promise.resolve());
    hideLaunchScreenOnceDrawn(root, hide);
    await settle();
    expect(hide).not.toHaveBeenCalled();

    root.innerHTML = `<main><p class="hint sign-in-loading">Opening your garden…</p></main>`;
    await settle();
    expect(hide).not.toHaveBeenCalled();

    root.innerHTML = `<main class="garden-page"></main>`;
    await settle();
    root.innerHTML = `<main class="idea-page"></main>`;
    await settle();
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it("hides right away if a screen is already drawn", () => {
    const root = document.createElement("div");
    root.innerHTML = `<main class="sign-in-page"></main>`;
    const hide = vi.fn(() => Promise.resolve());
    hideLaunchScreenOnceDrawn(root, hide);
    expect(hide).toHaveBeenCalledTimes(1);
  });
});
