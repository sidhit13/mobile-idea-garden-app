import { explainAccountError, MIN_PASSWORD_LENGTH, WRONG_PASSWORD_MESSAGE, type AccountService, type SavedGarden } from "./account";
import { LOGO_SVG, type AccountSession } from "./app";
import { mergeJournals } from "./backup";
import { BOTANICAL_TITLE_SVG } from "./botanicalTitle";
import { DOODLE_KEY } from "./doodlePad";
import {
  emptyJournal,
  GARDEN_STORAGE_KEY,
  loadJournal,
  saveJournal,
  STORAGE_KEY,
  VERSION_1_STORAGE_KEY,
  type JournalData,
} from "./ideaStore";

/**
 * Which account this phone's copy of the garden belongs to. A phone whose ideas were made before
 * signing in, or under another account, has its ideas merged into the account instead of replaced.
 */
export const SYNCED_ACCOUNT_KEY = "idea-journal:synced-account";
/** Saving to the account waits this long after the last change, so quick edits go up together. */
const SAVE_DELAY_MS = 800;

type Mode = "create" | "sign-in" | "reset";

/**
 * Starts the app with accounts: a sign-in screen until someone signs in (they then stay signed in),
 * then their garden, kept in step with their account. `mount` shows the app itself.
 */
export async function startWithAccount(
  root: HTMLElement,
  storage: Storage,
  account: AccountService,
  mount: (session: AccountSession) => void,
  win: Window = window,
): Promise<void> {
  const email = await account.currentEmail();
  const openedFrom = account.openedFrom();
  if (email === null) {
    showSignIn(root, storage, account, mount, win, openedFrom === null ? undefined : "That reset link has expired or was already used. Request a new one below.");
    return;
  }
  if (openedFrom === "reset") {
    // Opened from a reset email: choose the new password before anything else.
    await chooseNewPassword(root, account);
    win.history?.replaceState?.(null, "", `${win.location.pathname}#/`);
  }
  root.innerHTML = `<main class="page sheet-page sign-in-page"><p class="hint sign-in-loading">Opening your garden…</p></main>`;
  try {
    await bringGardenFromAccount(storage, account, (count) => askToAddIdeas(root, count));
  } catch {
    // Offline or the server is unreachable: open what's saved on this phone, and save later.
  }
  mount(createSession(email, storage, account, win));
}

function showSignIn(
  root: HTMLElement,
  storage: Storage,
  account: AccountService,
  mount: (session: AccountSession) => void,
  win: Window,
  startingMessage?: string,
): void {
  let mode: Mode = startingMessage === undefined ? "create" : "reset";
  root.innerHTML = `
    <main class="page sheet-page sign-in-page">
      <h1 class="app-title">${LOGO_SVG}<span class="visually-hidden">My Idea Garden</span>${BOTANICAL_TITLE_SVG}</h1>
      <p class="help-intro sign-in-intro">Plant your ideas and watch them grow. Your account keeps them safe and shows them on any device you sign in on.</p>
      <form class="capture sign-in-form" novalidate>
        <h2 class="sign-in-heading"></h2>
        <label class="field-label" for="sign-in-email">Email</label>
        <input id="sign-in-email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" />
        <p class="hint sign-in-reset-hint">Enter your account's email, and we'll send you a link to choose a new password.</p>
        <label class="field-label sign-in-password-label" for="sign-in-password">Password</label>
        <input id="sign-in-password" type="password" />
        <p class="hint sign-in-password-hint">At least ${MIN_PASSWORD_LENGTH} characters.</p>
        <button type="button" class="link sign-in-forgot">Forgot password?</button>
        <p class="status error sign-in-status" role="status" aria-live="polite"></p>
        <button type="submit" class="primary sign-in-submit"></button>
      </form>
      <p class="sign-in-switch"><span class="sign-in-switch-text"></span> <button type="button" class="link sign-in-switch-button"></button></p>
    </main>
  `;
  const form = root.querySelector<HTMLFormElement>(".sign-in-form")!;
  const emailInput = root.querySelector<HTMLInputElement>("#sign-in-email")!;
  const passwordInput = root.querySelector<HTMLInputElement>("#sign-in-password")!;
  const status = root.querySelector<HTMLElement>(".sign-in-status")!;
  const submit = root.querySelector<HTMLButtonElement>(".sign-in-submit")!;

  const show = (selector: string, visible: boolean) => (root.querySelector<HTMLElement>(selector)!.hidden = !visible);

  function showMode(): void {
    const creating = mode === "create";
    const resetting = mode === "reset";
    root.querySelector(".sign-in-heading")!.textContent = creating
      ? "Create your account"
      : resetting
        ? "Reset your password"
        : "Sign in";
    submit.textContent = creating ? "Create account" : resetting ? "Send reset link" : "Sign in";
    passwordInput.autocomplete = creating ? "new-password" : "current-password";
    show(".sign-in-reset-hint", resetting);
    show(".sign-in-password-label", !resetting);
    show("#sign-in-password", !resetting);
    show(".sign-in-password-hint", creating);
    show(".sign-in-forgot", mode === "sign-in");
    root.querySelector(".sign-in-switch-text")!.textContent = creating ? "Already have an account?" : resetting ? "" : "New here?";
    root.querySelector(".sign-in-switch-button")!.textContent = creating
      ? "Sign in"
      : resetting
        ? "Back to sign in"
        : "Create an account";
    status.textContent = "";
    status.className = "status error sign-in-status";
  }
  showMode();
  if (startingMessage !== undefined) {
    status.textContent = startingMessage;
  }

  root.querySelector(".sign-in-switch-button")!.addEventListener("click", () => {
    mode = mode === "sign-in" ? "create" : "sign-in";
    showMode();
  });
  root.querySelector(".sign-in-forgot")!.addEventListener("click", () => {
    mode = "reset";
    showMode();
    emailInput.focus();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      status.textContent = "Enter your email address.";
      emailInput.focus();
      return;
    }
    if (mode === "reset") {
      submit.disabled = true;
      submit.textContent = "Sending…";
      try {
        await account.sendPasswordReset(email);
        status.className = "status success sign-in-status";
        status.textContent =
          "If there's an account for that email, a reset link is on its way. Check your inbox, and your spam folder too.";
      } catch (error) {
        status.className = "status error sign-in-status";
        status.textContent = explainAccountError(error);
      }
      submit.disabled = false;
      submit.textContent = "Send reset link";
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      status.textContent =
        mode === "create" ? `Choose a password with at least ${MIN_PASSWORD_LENGTH} characters.` : "Enter your password.";
      passwordInput.focus();
      return;
    }
    const creating = mode === "create";
    submit.disabled = true;
    submit.textContent = creating ? "Creating account…" : "Signing in…";
    status.textContent = "";
    try {
      await (creating ? account.createAccount(email, password) : account.signIn(email, password));
      submit.textContent = "Opening your garden…";
      await bringGardenFromAccount(storage, account, (count) => askToAddIdeas(root, count));
    } catch (error) {
      status.textContent = error instanceof Error && error.message.startsWith("Check your email") ? error.message : explainAccountError(error);
      submit.disabled = false;
      submit.textContent = creating ? "Create account" : "Sign in";
      return;
    }
    mount(createSession(email, storage, account, win));
  });
}

/**
 * After opening a reset email's link: asks for a new password (twice) and saves it, then resolves so
 * the garden can open, already signed in.
 */
function chooseNewPassword(root: HTMLElement, account: AccountService): Promise<void> {
  root.innerHTML = `
    <main class="page sheet-page sign-in-page">
      <h1 class="app-title">${LOGO_SVG}<span class="visually-hidden">My Idea Garden</span>${BOTANICAL_TITLE_SVG}</h1>
      <form class="capture sign-in-form new-password-form" novalidate>
        <h2 class="sign-in-heading">Choose a new password</h2>
        <label class="field-label" for="new-password">New password</label>
        <input id="new-password" type="password" autocomplete="new-password" />
        <p class="hint">At least ${MIN_PASSWORD_LENGTH} characters.</p>
        <label class="field-label" for="confirm-password">New password again</label>
        <input id="confirm-password" type="password" autocomplete="new-password" />
        <p class="status error sign-in-status" role="status" aria-live="polite"></p>
        <button type="submit" class="primary sign-in-submit">Save new password</button>
      </form>
    </main>
  `;
  const form = root.querySelector<HTMLFormElement>(".new-password-form")!;
  const next = root.querySelector<HTMLInputElement>("#new-password")!;
  const again = root.querySelector<HTMLInputElement>("#confirm-password")!;
  const status = root.querySelector<HTMLElement>(".sign-in-status")!;
  const submit = root.querySelector<HTMLButtonElement>(".sign-in-submit")!;
  return new Promise((resolve) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (next.value.length < MIN_PASSWORD_LENGTH) {
        status.textContent = `Choose a password with at least ${MIN_PASSWORD_LENGTH} characters.`;
        next.focus();
        return;
      }
      if (next.value !== again.value) {
        status.textContent = "The passwords don't match. Type them again.";
        again.focus();
        return;
      }
      submit.disabled = true;
      submit.textContent = "Saving…";
      try {
        await account.setNewPassword(next.value);
      } catch (error) {
        status.textContent = explainAccountError(error);
        submit.disabled = false;
        submit.textContent = "Save new password";
        return;
      }
      resolve();
    });
  });
}

/**
 * Brings the account's garden onto this phone. The first time this phone syncs with an account, if it
 * has ideas the account doesn't, `askToAdd` asks whether to add them (true) or leave them off
 * (false, and the phone then shows only the account's ideas). After that, the account's copy is the
 * one to trust.
 */
export async function bringGardenFromAccount(
  storage: Storage,
  account: AccountService,
  askToAdd: (count: number) => Promise<boolean>,
): Promise<void> {
  const userId = await account.currentUserId();
  const saved = await account.loadGarden();
  const accountGarden: SavedGarden = saved ?? { journal: emptyJournal(), doodle: null };
  const firstTimeHere = storage.getItem(SYNCED_ACCOUNT_KEY) !== userId;
  let garden = accountGarden;
  if (firstTimeHere) {
    const local: SavedGarden = { journal: localJournal(storage), doodle: storage.getItem(DOODLE_KEY) };
    const merged = mergeJournals(accountGarden.journal, local.journal);
    const newDoodle = accountGarden.doodle === null && local.doodle !== null;
    if ((merged.addedIdeas > 0 || newDoodle) && (await askToAdd(merged.addedIdeas))) {
      garden = { journal: merged.journal, doodle: accountGarden.doodle ?? local.doodle };
      await account.saveGarden(garden);
    }
  }
  writeLocal(storage, garden);
  if (userId !== null) {
    storage.setItem(SYNCED_ACCOUNT_KEY, userId);
  }
}

/**
 * Asks, on the sign-in screen, whether to add the ideas already on this device to the account.
 * Leaving them off is said plainly: this device will show only the account's ideas.
 */
function askToAddIdeas(root: HTMLElement, count: number): Promise<boolean> {
  const what = count === 0 ? "a doodle" : count === 1 ? "1 idea" : `${count} ideas`;
  const main = root.querySelector("main") ?? root;
  main.innerHTML = `
    <section class="capture sign-in-merge">
      <h2 class="sign-in-heading">Bring this device's ideas?</h2>
      <p>This device has ${what} that ${count === 1 || count === 0 ? "isn't" : "aren't"} in your account. Add ${count === 1 || count === 0 ? "it" : "them"} to your account, or leave ${count === 1 || count === 0 ? "it" : "them"} off?</p>
      <p class="hint">Leaving ${count === 1 || count === 0 ? "it" : "them"} off removes ${count === 1 || count === 0 ? "it" : "them"} from this device, which will show only your account's ideas.</p>
      <button type="button" class="primary sign-in-add">Add ${count === 1 || count === 0 ? "it" : "them"}</button>
      <button type="button" class="link sign-in-leave">Leave ${count === 1 || count === 0 ? "it" : "them"} off</button>
    </section>
  `;
  return new Promise((resolve) => {
    main.querySelector(".sign-in-add")!.addEventListener("click", () => resolve(true), { once: true });
    main.querySelector(".sign-in-leave")!.addEventListener("click", () => resolve(false), { once: true });
  });
}

/** Keeps the account up to date as the garden changes, and signs out cleanly. */
function createSession(email: string, storage: Storage, account: AccountService, win: Window): AccountSession {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving: Promise<boolean> = Promise.resolve(true);

  /** Saves the phone's garden to the account; resolves to whether it made it. */
  const saveNow = (): Promise<boolean> => {
    clearTimeout(timer);
    timer = undefined;
    const garden: SavedGarden = { journal: localJournal(storage), doodle: storage.getItem(DOODLE_KEY) };
    // One save at a time, in order, so an older save can never land after a newer one.
    saving = saving.then(() =>
      account.saveGarden(garden).then(
        () => true,
        // Offline or the server is unreachable: the garden is safe on this phone and goes up with the next change.
        () => false,
      ),
    );
    return saving;
  };

  // A doodle or a last edit made just before leaving the app still reaches the account.
  win.document.addEventListener("visibilitychange", () => {
    if (win.document.visibilityState === "hidden" && timer !== undefined) {
      void saveNow();
    }
  });

  /** Forgets this phone's garden and returns to the sign-in screen. */
  const clearThisDevice = (): void => {
    for (const key of [STORAGE_KEY, GARDEN_STORAGE_KEY, VERSION_1_STORAGE_KEY, DOODLE_KEY, SYNCED_ACCOUNT_KEY]) {
      storage.removeItem(key);
    }
    win.location.hash = "#/";
    win.location.reload();
  };

  return {
    email,
    onSaved() {
      clearTimeout(timer);
      timer = setTimeout(() => void saveNow(), SAVE_DELAY_MS);
    },
    async changePassword(currentPassword, newPassword) {
      try {
        await account.changePassword(currentPassword, newPassword);
      } catch (error) {
        throw new Error(
          error instanceof Error && error.message.startsWith("Your current password") ? error.message : explainAccountError(error),
        );
      }
    },
    async signOut() {
      // Signing out clears this phone's copy, so only go ahead once the account has every change.
      if (!(await saveNow())) {
        throw new Error("Couldn't save your latest changes to your account, so you're still signed in. Check your internet connection and try again.");
      }
      await account.signOut();
      // The garden lives in the account now; clear this phone's copy so the next person sees nothing.
      clearThisDevice();
    },
    async deleteAccount(password) {
      // A save waiting to go up would only fail once the account is gone.
      clearTimeout(timer);
      timer = undefined;
      try {
        await account.deleteAccount(password);
      } catch (error) {
        throw new Error(error instanceof Error && error.message === WRONG_PASSWORD_MESSAGE ? error.message : explainAccountError(error));
      }
      clearThisDevice();
    },
  };
}

function localJournal(storage: Storage): JournalData {
  try {
    return loadJournal(storage);
  } catch {
    return emptyJournal();
  }
}

function writeLocal(storage: Storage, { journal, doodle }: SavedGarden): void {
  saveJournal(storage, journal);
  if (doodle === null) {
    storage.removeItem(DOODLE_KEY);
  } else {
    storage.setItem(DOODLE_KEY, doodle);
  }
}
