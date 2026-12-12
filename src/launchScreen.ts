/**
 * In the iPhone app, the lightbulb launch screen stays up while the page loads. This hides it as soon as
 * the first real screen (sign-in or the garden) is drawn, skipping the brief "Opening your garden…" step.
 */
export function hideLaunchScreenOnceDrawn(root: HTMLElement, hide: () => Promise<void>): void {
  let hidden = false;
  const hideIfReady = (): void => {
    if (hidden || root.firstElementChild === null || root.querySelector(".sign-in-loading") !== null) {
      return;
    }
    hidden = true;
    observer.disconnect();
    // If hiding fails, the launch screen still hides itself after a few seconds (see capacitor.config.ts).
    hide().catch(() => undefined);
  };
  const observer = new MutationObserver(hideIfReady);
  observer.observe(root, { childList: true });
  hideIfReady();
}
