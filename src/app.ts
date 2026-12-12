import { MIN_PASSWORD_LENGTH } from "./account";
import { backupFileName, createBackup, mergeJournals, parseBackup, type Backup } from "./backup";
import { formatDate, formatDateTime, formatTimeAgo } from "./formatTime";
import { createDoodlePad, DOODLE_KEY } from "./doodlePad";
import { createGardenScene, type FixedConditions } from "./gardenScene";
import { buzzForBringingBack, buzzForCompleting, buzzForDeleting, tapForPlanting, tapForWatering } from "./haptics";
import {
  addIdea,
  addPhoto,
  addTag,
  completeIdea,
  deleteIdea,
  deleteTag,
  deleteWatering,
  editIdeaText,
  editWatering,
  emptyJournal,
  findIdea,
  isCompleted,
  isThirsty,
  lastTendedAt,
  loadJournal,
  MAX_PHOTOS,
  MAX_TAG_LENGTH,
  PLANT_NAMES,
  plantForIdea,
  removePhoto,
  renameTag,
  reopenIdea,
  restoreIdea,
  restoreWatering,
  saveJournal,
  setIdeaTag,
  UNSORTED_NAME,
  waterIdea,
  type GardenPlant,
  type Idea,
  type JournalData,
  type PlantKind,
  type Tag,
} from "./ideaStore";
import { shrinkPhoto } from "./photos";
import { plantSvg } from "./plants";
import { dismissReminders, ideasNeedingWater, loadDismissedReminders } from "./reminders";
import { highlightParts, searchIdeas, searchWords } from "./search";
import { askForSuggestions } from "./suggestions";
import { createTagPicker } from "./tagPicker";
import { BOTANICAL_TITLE_SVG } from "./botanicalTitle";
import { createThemeSwitch } from "./theme";
import { TIMES_OF_DAY, WEATHERS, type TimeOfDay, type Weather } from "./weather";

const STATUS_MESSAGE_MS = 2500;
/** Long enough to notice a mistaken tap and reach the Undo button. */
const UNDO_MESSAGE_MS = 6000;
const WATERING_ANIMATION_MS = 1400;
const TRASH_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 5.5h13M8 5.5V3.8h4v1.7M5.2 5.5l.8 11h8l.8-11M8.5 8.5v5.5M11.5 8.5v5.5" /></svg>`;
const PEN_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13.6 2.6a2 2 0 0 1 2.8 0l1 1a2 2 0 0 1 0 2.8L7 16.8l-4.2 1 1-4.2Z" /><path d="M12 4.2l3.8 3.8" /></svg>`;
/** The app's logo: a lightbulb with a seedling growing inside, for ideas that grow. */
export const LOGO_SVG = `<svg class="app-logo" viewBox="0 0 48 48" aria-hidden="true"><path class="logo-bulb" d="M24 6 C14 6 9 13 9 20 C9 26 13 29 15 33 L15 37 L33 37 L33 33 C35 29 39 26 39 20 C39 13 34 6 24 6 Z" /><rect class="logo-base" x="17" y="38" width="14" height="3" rx="1.5" /><rect class="logo-base" x="19" y="42" width="10" height="3" rx="1.5" /><path class="logo-stem" d="M24 33 L24 20" /><ellipse class="logo-leaf" cx="19" cy="21" rx="5" ry="2.6" transform="rotate(-30 19 21)" /><ellipse class="logo-leaf" cx="29" cy="18" rx="5" ry="2.6" transform="rotate(30 29 18)" /></svg>`;
const SUN_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5" /><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /></svg>`;
const MOON_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></svg>`;
/** Thumbnails of an idea's photos and the button to add more, used when planting and on an idea's page. */
const PHOTO_PICKER_HTML = `
  <ul class="photo-list"></ul>
  <p class="photo-count"></p>
  <label class="secondary add-photo">Add a photo<input type="file" accept="image/*" class="visually-hidden" /></label>
  <p class="status photo-status" role="status" aria-live="polite"></p>`;
const CHECK_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4 8-9" /></svg>`;
const DROP_SVG = `<svg class="drop-icon" viewBox="0 0 12 16" aria-hidden="true"><path d="M6 1 C6 1 1 7.5 1 10.5 A5 5 0 0 0 11 10.5 C11 7.5 6 1 6 1Z" /></svg>`;

type Route =
  | { view: "garden" }
  | { view: "help" }
  | { view: "doodle" }
  | { view: "backup" }
  | { view: "account" }
  | { view: "search"; query: string }
  | { view: "tend"; fixed: FixedConditions }
  | { view: "plant"; fromDoodle: boolean }
  | { view: "idea"; ideaId: string };

const PLANT_IDEAS_HASH = "#/";
const HELP_HASH = "#/help";
const DOODLE_HASH = "#/doodle";
const BACKUP_HASH = "#/backup";
/** The Account tab, shown only when the app runs with accounts. */
const ACCOUNT_HASH = "#/account";
const TAB_PERSON_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" /></svg>`;
/** The search screen; what's typed follows as "?q=…", so Back from an idea returns to the same results. */
const SEARCH_HASH = "#/search";
/** Icons for the tab bar at the bottom of the screen. */
const TAB_SPROUT_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21v-9M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 14c0-4 3-6 7-6 0 4-3 6-7 6z" /></svg>`;
const TAB_CHECK_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.7 2.7L16 9.5" /></svg>`;
const TAB_PENCIL_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4-1L19 8l-3-3L5 16l-1 4zM14 6l3 3" /></svg>`;
const SEARCH_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" /><path d="M12.5 12.5l4.5 4.5" /></svg>`;
/** The planting form, starting with the saved doodle as a photo. Kept in the address so a reload keeps it. */
const PLANT_DOODLE_HASH = "#/plant?from=doodle";
/** Set once the welcome help has been shown, so it only opens by itself on a first visit. */
export const HELP_SEEN_KEY = "idea-journal:help-seen";

/** The help screen's walkthrough, from planting an idea to seeing it in the garden. */
const HELP_STEPS = [
  {
    title: "Write your idea",
    text: "Tap <strong>+ Plant a new idea</strong> and write it in a few words.",
  },
  {
    title: "Add a tag",
    text: "Tags group ideas, like <em>Songs</em>. Tap <strong>+ New tag</strong>, name it, pick its plant, and tap <strong>Add tag</strong>. Next time, just tap the tag. Or skip it, and the idea goes under <strong>Unsorted</strong>.",
  },
  {
    title: "Add a photo",
    text: "Tap <strong>Add a photo</strong> to take or choose up to 5. Then tap <strong>Plant idea</strong>.",
  },
  {
    title: "Mark as complete",
    text: "When it's done, tap the <strong>✓</strong> on its card. It grows fully on <strong>Completed</strong>, in a box labeled with its tag.",
  },
];
/** Everything else the app does, one line each, as rows that open when tapped. */
const HELP_MORE = [
  { title: "Grow an idea", text: "Tap an idea, then <strong>Add to this idea</strong>. Each note waters it." },
  { title: "Get unstuck", text: "<strong>Suggest next steps</strong> on an idea gives you things to try. <strong>Save</strong> keeps one." },
  { title: "Fix mistakes", text: "Tap the pencil to edit or the trash can to delete, under an idea or a watering. <strong>Undo</strong> brings it back." },
  { title: "Doodle", text: "Sketch your ideas, then tap <strong>Plant this doodle</strong> to save." },
  { title: "Find anything", text: "<strong>Search</strong> on Plant New Ideas finds ideas, tags, and waterings." },
  { title: "Keep a copy", text: "<strong>Save &amp; restore</strong> saves your garden to a file you can bring back." },
];
const TEND_GARDEN_HASH = "#/garden";

/** Something to show once after moving to another screen, like a "Planted!" message. */
interface Flash {
  message: string;
  highlightIdeaId?: string;
  justWatered?: boolean;
  /** Puts back what was just done, offered as an Undo button beside the message for a few seconds. */
  undo?: () => void;
}

/**
 * Runs the whole app inside root, reading and writing ideas through storage.
 * readPhoto turns a chosen picture into something small enough to save,
 * getSuggestions asks for next steps for an idea, and saveFile hands a backup
 * file to the browser to save.
 */
/** The signed-in account, when the app runs with accounts: who it is, and how to keep it in sync. */
export interface AccountSession {
  email: string;
  /** Called after every change to the garden, so it can be saved to the account. */
  onSaved: () => void;
  /** Rejects with a message to show if the current password is wrong or the new one won't do. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Permanently deletes the account after checking its password; rejects with a message to show. */
  deleteAccount: (password: string) => Promise<void>;
}

export function mountApp(
  root: HTMLElement,
  storage: Storage,
  win: Window = window,
  readPhoto: (file: File) => Promise<string> = shrinkPhoto,
  getSuggestions: (idea: Idea) => Promise<string[]> = askForSuggestions,
  saveFile: (name: string, text: string) => Promise<FileSaveResult> = shareOrDownloadFile,
  session?: AccountSession,
): void {
  let journal: JournalData;
  let canSave = true;
  try {
    journal = loadJournal(storage);
  } catch {
    journal = emptyJournal();
    canSave = false;
  }
  let flash: Flash | undefined;
  let renderedHash: string | undefined;
  /** The tag whose edit form is open in the garden, if any. */
  let editingTagName: string | undefined;
  /** Which of the two garden screens to return to from an idea's page. */
  let lastGardenHash = PLANT_IDEAS_HASH;
  let dismissedReminders = loadDismissedReminders(storage);
  /** Suggestions on show for one idea. They last until the app closes unless saved as waterings. */
  let shownSuggestions: { ideaId: string; suggestions: string[] } | undefined;
  const themeSwitch = createThemeSwitch(win, (theme) => {
    root.querySelector(".theme-switch")?.setAttribute("aria-checked", String(theme === "dark"));
  });

  function persist(updated: JournalData): void {
    saveJournal(storage, updated);
    journal = updated;
    session?.onSaved();
  }

  function createTag(name: string, plant: PlantKind): Tag {
    const result = addTag(journal, name, plant);
    persist(result.journal);
    return result.tag;
  }

  function navigate(hash: string, nextFlash?: Flash): void {
    flash = nextFlash;
    if (win.location.hash !== hash) {
      win.location.hash = hash;
    }
    // Render now rather than waiting for the hashchange event, which arrives a moment later.
    render();
  }

  function render(): void {
    renderedHash = win.location.hash;
    editingTagName = undefined;
    const route = parseRoute(win.location.hash);
    const currentFlash = flash;
    flash = undefined;
    if (route.view === "plant" && canSave) {
      renderPlantPage(route.fromDoodle);
    } else if (route.view === "idea") {
      renderIdeaPage(route.ideaId, currentFlash);
    } else if (route.view === "tend") {
      renderTendPage(route.fixed, currentFlash);
    } else if (route.view === "help") {
      renderHelpPage();
    } else if (route.view === "doodle") {
      renderDoodlePage();
    } else if (route.view === "backup") {
      renderBackupPage();
    } else if (route.view === "account" && session !== undefined) {
      renderAccountPage(session);
    } else if (route.view === "search") {
      renderSearchPage(route.query);
    } else {
      renderGarden(currentFlash);
    }
    if (currentFlash?.highlightIdeaId === undefined) {
      win.scrollTo?.(0, 0);
    }
  }

  /** The heading and the switch between the app's three main screens, shared by all of them. */
  function gardenHeader(active: "plant" | "tend" | "doodle" | "account"): string {
    const current = (view: "plant" | "tend" | "doodle" | "account") => (view === active ? ' aria-current="page"' : "");
    return `
      <header class="page-header">
        <div class="header-band">
        <h1 class="app-title">${LOGO_SVG}<span class="visually-hidden">My Idea Garden</span>${BOTANICAL_TITLE_SVG}</h1>
        <div class="header-tools">
          <button type="button" class="theme-switch" role="switch" aria-label="Dark mode" aria-checked="${
            themeSwitch.current() === "dark"
          }"><span class="theme-sun">${SUN_SVG}</span><span class="theme-moon">${MOON_SVG}</span></button>
          <a class="help-button" href="${HELP_HASH}" aria-label="How it works">?</a>
          ${
            // With an account, Save & restore is a backup kept on the Account tab instead of up here.
            session === undefined ? `<a class="backup-button" href="${BACKUP_HASH}">Save &amp; restore</a>` : ""
          }
        </div>
        </div>
        <nav class="view-toggle" aria-label="Garden screens">
          <a href="${PLANT_IDEAS_HASH}"${current("plant")}>${TAB_SPROUT_SVG}<span>Plant New Ideas</span></a>
          <a href="${TEND_GARDEN_HASH}"${current("tend")}>${TAB_CHECK_SVG}<span>Completed</span></a>
          <a href="${DOODLE_HASH}"${current("doodle")}>${TAB_PENCIL_SVG}<span>Doodle</span></a>
          ${session === undefined ? "" : `<a href="${ACCOUNT_HASH}"${current("account")}>${TAB_PERSON_SVG}<span>Account</span></a>`}
        </nav>
        <div class="subtitle-row">
          <p class="subtitle"></p>
          ${
            // Search lives on Plant New Ideas only, though it still finds completed ideas too.
            active === "plant" ? `<a class="search-button" href="${SEARCH_HASH}">${SEARCH_SVG}Search</a>` : ""
          }
        </div>
      </header>`;
  }

  function growingText(): string {
    const count = journal.ideas.filter((idea) => !isCompleted(idea)).length;
    return journal.ideas.length === 0 ? "Nothing planted yet" : `${count} ${count === 1 ? "idea" : "ideas"} growing`;
  }

  function completedText(): string {
    const count = journal.ideas.filter(isCompleted).length;
    return count === 0 ? "Nothing completed yet" : `${count} ${count === 1 ? "idea" : "ideas"} completed`;
  }

  function renderHelpPage(): void {
    try {
      storage.setItem(HELP_SEEN_KEY, "yes");
    } catch {
      // If storage is full or blocked, the help may simply show again on the next visit.
    }
    root.innerHTML = `
      <main class="page sheet-page help-page">
        <header class="sheet-header">
          <a class="back help-close" href="${lastGardenHash}">Close</a>
          <h1>How it works</h1>
        </header>
        <p class="help-intro">Every idea you save grows as a plant. Each tag has its own kind of plant, and adding to an idea helps it grow.</p>
        <ol class="help-steps">
          ${HELP_STEPS.map((step) => `<li><h2>${step.title}</h2><p>${step.text}</p></li>`).join("")}
        </ol>
        <h2 class="help-more-heading">More you can do</h2>
        <div class="help-more">
          ${HELP_MORE.map((item) => `<details><summary>${item.title}</summary><p>${item.text}</p></details>`).join("")}
        </div>
        <div class="button-row help-actions">
          <a class="primary" href="#/plant">Plant an idea</a>
          <a class="link help-close" href="${lastGardenHash}">Close</a>
        </div>
      </main>
    `;
  }

  function renderDoodlePage(): void {
    lastGardenHash = DOODLE_HASH;
    root.innerHTML = `
      <main class="page doodle-page">
        ${gardenHeader("doodle")}
      </main>
    `;
    query(root, ".subtitle").textContent = "A free page for scribbles";
    const pad = createDoodlePad(
      storage,
      () => navigate(PLANT_DOODLE_HASH),
      win,
      () => session?.onSaved(),
    );
    query(root, "main").append(pad);
  }

  /** The Account tab: who's signed in, changing the password, a backup copy, signing out, and deleting the account. */
  function renderAccountPage(account: AccountSession): void {
    lastGardenHash = ACCOUNT_HASH;
    root.innerHTML = `
      <main class="page account-page">
        ${gardenHeader("account")}
        <section class="capture account-card">
          <h2>Your account</h2>
          <p class="field-label">Email</p>
          <p class="account-email"></p>
        </section>
        <form class="capture account-card password-form" novalidate>
          <h2>Change password</h2>
          <label class="field-label" for="current-password">Current password</label>
          <input id="current-password" type="password" autocomplete="current-password" />
          <label class="field-label" for="new-password">New password</label>
          <input id="new-password" type="password" autocomplete="new-password" />
          <p class="hint">At least ${MIN_PASSWORD_LENGTH} characters.</p>
          <label class="field-label" for="confirm-password">New password again</label>
          <input id="confirm-password" type="password" autocomplete="new-password" />
          <p class="status password-status" role="status" aria-live="polite"></p>
          <button type="submit" class="primary">Change password</button>
        </form>
        <section class="capture account-card account-backup">
          <h2>Save &amp; restore</h2>
          <p class="hint">Your ideas are saved to your account. For an extra backup, save a copy as a file, or bring ideas back from one.</p>
          <a class="secondary" href="${BACKUP_HASH}">Save &amp; restore</a>
        </section>
        <section class="account-sign-out">
          <button type="button" class="secondary sign-out-button">Sign out</button>
          <p class="hint">Your ideas stay saved in your account. Signing out removes them from this device until you sign in again.</p>
          <p class="status error account-status" role="status" aria-live="polite"></p>
        </section>
        <section class="account-delete">
          <button type="button" class="link danger-link ask-delete-account">Delete account</button>
          <form class="capture account-card delete-account-form" novalidate hidden>
            <h2>Delete your account?</h2>
            <p class="confirm-text">This permanently erases your account and every idea saved in it, on all your devices. It can't be undone.</p>
            <p class="hint">Want to keep your ideas? <a href="${BACKUP_HASH}">Save a copy first</a>.</p>
            <label class="field-label" for="delete-account-password">Type your password to confirm</label>
            <input id="delete-account-password" type="password" autocomplete="current-password" />
            <p class="status error delete-account-status" role="status" aria-live="polite"></p>
            <div class="button-row">
              <button type="submit" class="danger">Delete my account</button>
              <button type="button" class="link keep-account">Keep my account</button>
            </div>
          </form>
        </section>
        <p class="account-privacy"><a href="privacy.html">Privacy policy</a></p>
      </main>
    `;
    query(root, ".subtitle").textContent = "Signed in";
    query(root, ".account-email").textContent = account.email;

    const form = query<HTMLFormElement>(root, ".password-form");
    const status = query(form, ".password-status");
    const [current, next, again] = ["#current-password", "#new-password", "#confirm-password"].map((selector) =>
      query<HTMLInputElement>(form, selector),
    );
    const changeButton = query<HTMLButtonElement>(form, 'button[type="submit"]');
    const showPasswordStatus = (message: string, kind: "error" | "success") => {
      status.textContent = message;
      status.className = `status password-status ${kind}`;
    };
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (current.value === "") {
        showPasswordStatus("Enter your current password.", "error");
        current.focus();
        return;
      }
      if (next.value.length < MIN_PASSWORD_LENGTH) {
        showPasswordStatus(`Choose a new password with at least ${MIN_PASSWORD_LENGTH} characters.`, "error");
        next.focus();
        return;
      }
      if (next.value !== again.value) {
        showPasswordStatus("The new passwords don't match. Type them again.", "error");
        again.focus();
        return;
      }
      changeButton.disabled = true;
      changeButton.textContent = "Changing password…";
      try {
        await account.changePassword(current.value, next.value);
        form.reset();
        showPasswordStatus("Password changed. Use your new password next time you sign in.", "success");
      } catch (error) {
        showPasswordStatus(errorMessage(error), "error");
      }
      changeButton.disabled = false;
      changeButton.textContent = "Change password";
    });

    const signOutButton = query<HTMLButtonElement>(root, ".sign-out-button");
    signOutButton.addEventListener("click", async () => {
      signOutButton.disabled = true;
      signOutButton.textContent = "Signing out…";
      try {
        await account.signOut();
      } catch (error) {
        signOutButton.disabled = false;
        signOutButton.textContent = "Sign out";
        query(root, ".account-status").textContent = errorMessage(error);
      }
    });

    const askDelete = query<HTMLButtonElement>(root, ".ask-delete-account");
    const deleteForm = query<HTMLFormElement>(root, ".delete-account-form");
    const deletePassword = query<HTMLInputElement>(deleteForm, "#delete-account-password");
    const deleteStatus = query(deleteForm, ".delete-account-status");
    const deleteButton = query<HTMLButtonElement>(deleteForm, 'button[type="submit"]');
    askDelete.addEventListener("click", () => {
      askDelete.hidden = true;
      deleteForm.hidden = false;
      deletePassword.focus();
    });
    query(deleteForm, ".keep-account").addEventListener("click", () => {
      deleteForm.reset();
      deleteStatus.textContent = "";
      deleteForm.hidden = true;
      askDelete.hidden = false;
    });
    deleteForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (deletePassword.value === "") {
        deleteStatus.textContent = "Enter your password to delete your account.";
        deletePassword.focus();
        return;
      }
      deleteButton.disabled = true;
      deleteButton.textContent = "Deleting account…";
      deleteStatus.textContent = "";
      try {
        // On success the app clears this device and goes back to the sign-in screen.
        await account.deleteAccount(deletePassword.value);
      } catch (error) {
        deleteStatus.textContent = errorMessage(error);
        deleteButton.disabled = false;
        deleteButton.textContent = "Delete my account";
      }
    });
  }

  /** Where Close on the search screen goes: the tab search was opened from. */
  let beforeSearchHash = PLANT_IDEAS_HASH;

  function renderSearchPage(initialQuery: string): void {
    if (!lastGardenHash.startsWith(SEARCH_HASH)) {
      beforeSearchHash = lastGardenHash;
    }
    lastGardenHash = win.location.hash;
    root.innerHTML = `
      <main class="page sheet-page search-page">
        <header class="sheet-header">
          <a class="back" href="${beforeSearchHash}">Close</a>
          <h1>Search</h1>
        </header>
        <label class="visually-hidden" for="search-input">Search your ideas</label>
        <input id="search-input" type="search" placeholder="Search through your ideas" autocomplete="off" enterkeyhint="search" />
        <p class="hint search-summary" role="status" aria-live="polite"></p>
        <ol class="search-results"></ol>
      </main>
    `;
    const input = query<HTMLInputElement>(root, "#search-input");
    const summary = query(root, ".search-summary");
    const resultList = query(root, ".search-results");

    function highlighted(element: HTMLElement, text: string, words: string[]): void {
      element.replaceChildren(
        ...highlightParts(text, words).map((part) => {
          if (!part.isMatch) {
            return document.createTextNode(part.text);
          }
          const mark = document.createElement("mark");
          mark.textContent = part.text;
          return mark;
        }),
      );
    }

    function showResults(): void {
      const words = searchWords(input.value);
      const results = searchIdeas(journal, input.value);
      summary.textContent =
        words.length === 0
          ? "Looks through all your ideas, including completed ones, plus their tags and waterings."
          : results.length === 0
            ? `No ideas match "${input.value.trim()}". Try again.`
            : `${results.length} ${results.length === 1 ? "idea" : "ideas"} found`;
      resultList.replaceChildren(
        ...results.map(({ idea, matchingWatering }) => {
          const item = document.createElement("li");
          const link = document.createElement("a");
          link.className = "entry search-result";
          link.href = `#/idea/${idea.id}`;
          const label = document.createElement("p");
          label.className = "entry-label";
          // A tag can match the search too, so it's highlighted like the idea's words.
          highlighted(label, idea.tag ?? UNSORTED_NAME, idea.tag === null ? [] : words);
          if (isCompleted(idea)) {
            label.append(" · Completed");
          }
          const text = document.createElement("p");
          text.className = "entry-text";
          highlighted(text, idea.text, words);
          link.append(label, text);
          if (matchingWatering !== undefined) {
            const watering = document.createElement("p");
            watering.className = "search-watering";
            const wateringText = document.createElement("span");
            highlighted(wateringText, matchingWatering.text, words);
            watering.innerHTML = DROP_SVG;
            watering.append(" ", wateringText);
            link.append(watering);
          }
          item.append(link);
          return item;
        }),
      );
    }

    input.value = initialQuery;
    showResults();
    input.addEventListener("input", () => {
      showResults();
      // Keep the words in the address without redrawing the screen, so Back from an idea returns here.
      const hash = input.value.trim() === "" ? SEARCH_HASH : `${SEARCH_HASH}?q=${encodeURIComponent(input.value)}`;
      win.history.replaceState(null, "", hash);
      renderedHash = hash;
      lastGardenHash = hash;
    });
    input.addEventListener("keydown", (event) => {
      // Search runs as you type, so Search on the keyboard just puts the keyboard away.
      if (event.key === "Enter") {
        input.blur();
      }
    });
    input.focus();
  }

  function renderBackupPage(): void {
    root.innerHTML = `
      <main class="page sheet-page backup-page">
        <header class="sheet-header">
          <a class="back" href="${lastGardenHash}">Close</a>
          <h1>Save &amp; restore</h1>
        </header>
        <p class="help-intro">${
          session === undefined
            ? "Your ideas live only on this phone. Save a copy of your garden now and then, so you can get it back if you lose your phone or clear your browser."
            : "Your ideas are saved to your account, so they're on any device you sign in on. You can also save a copy as a file to keep yourself."
        }</p>
        <section class="backup-section">
          <h2>Save a copy</h2>
          <p class="hint">Makes one file with all your ideas, including completed ones, with their waterings, photos, and tags, plus your doodle. Choose <strong>Save to Files</strong> to keep it on your phone or in iCloud Drive.</p>
          <button type="button" class="primary export-button">Save a copy</button>
        </section>
        <section class="backup-section">
          <h2>Restore from a copy</h2>
          <p class="hint">Pick a copy you saved earlier. Ideas from it that aren't here yet are added back. Nothing already here is changed or removed.</p>
          <label class="secondary import-button">Choose a saved copy<input type="file" accept=".json,application/json" class="visually-hidden" /></label>
          <div class="confirm-delete confirm-import" hidden>
            <p class="confirm-text"></p>
            <div class="button-row">
              <button type="button" class="primary" data-action="import">Restore</button>
              <button type="button" class="link" data-action="cancel-import">Cancel</button>
            </div>
          </div>
        </section>
        <p class="status page-status" role="status" aria-live="polite"></p>
      </main>
    `;
    const fileInput = query<HTMLInputElement>(root, ".import-button input");
    const importButton = query(root, ".import-button");
    const confirmImport = query(root, ".confirm-import");
    if (!canSave) {
      showLoadError();
      root.querySelectorAll(".backup-section").forEach((section) => section.remove());
      return;
    }
    let pending: Backup | undefined;

    function showImportChoice(isAsking: boolean): void {
      confirmImport.hidden = !isAsking;
      importButton.hidden = isAsking;
      if (!isAsking) {
        pending = undefined;
        fileInput.value = "";
      }
    }

    query(root, ".export-button").addEventListener("click", async () => {
      const doodle = storage.getItem(DOODLE_KEY);
      try {
        if ((await saveFile(backupFileName(), JSON.stringify(createBackup(journal, doodle)))) === "canceled") {
          showStatus("Saving was canceled, so no copy was made.", "error");
          return;
        }
      } catch (error) {
        showStatus(errorMessage(error), "error");
        return;
      }
      const count = journal.ideas.length;
      showStatus(
        `Saved a copy with ${count} ${count === 1 ? "idea" : "ideas"}${doodle === null ? "" : " and your doodle"}. Keep it somewhere safe.`,
        "success",
      );
    });

    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (file === undefined) {
        return;
      }
      let backup: Backup;
      try {
        backup = parseBackup(await file.text());
      } catch (error) {
        showImportChoice(false);
        showStatus(errorMessage(error), "error");
        return;
      }
      const { addedIdeas, addedTags } = mergeJournals(journal, backup.journal);
      const addsDoodle = backup.doodle !== null && storage.getItem(DOODLE_KEY) === null;
      const parts = [
        ...(addedIdeas === 0 ? [] : [`${addedIdeas} ${addedIdeas === 1 ? "idea" : "ideas"}`]),
        ...(addedTags === 0 ? [] : [`${addedTags} ${addedTags === 1 ? "tag" : "tags"}`]),
        ...(addsDoodle ? ["the doodle"] : []),
      ];
      if (parts.length === 0) {
        showImportChoice(false);
        showStatus("Everything in this copy is already here, so there's nothing to restore.", "success");
        return;
      }
      pending = backup;
      const keepsDoodle = backup.doodle !== null && !addsDoodle ? " Your current doodle stays as it is." : "";
      query(confirmImport, ".confirm-text").textContent = `Add ${listText(parts)} from this copy?${keepsDoodle}`;
      showStatus("", "success");
      showImportChoice(true);
    });

    confirmImport.addEventListener("click", (event) => {
      const action = (event.target as Element).closest<HTMLButtonElement>("button")?.dataset.action;
      if (action === "cancel-import") {
        showImportChoice(false);
      } else if (action === "import" && pending !== undefined) {
        const merged = mergeJournals(journal, pending.journal);
        const doodle = storage.getItem(DOODLE_KEY) === null ? pending.doodle : null;
        try {
          persist(merged.journal);
          if (doodle !== null) {
            storage.setItem(DOODLE_KEY, doodle);
          }
        } catch (error) {
          showImportChoice(false);
          showStatus(
            error instanceof DOMException && error.name === "QuotaExceededError"
              ? "There isn't room on this phone for everything in this copy, so nothing was restored."
              : errorMessage(error),
            "error",
          );
          return;
        }
        showImportChoice(false);
        const count = merged.addedIdeas;
        showStatus(
          `Restored ${count} ${count === 1 ? "idea" : "ideas"}${doodle === null ? "" : " and the doodle"}.`,
          "success",
        );
      }
    });
  }

  function renderTendPage(fixed: FixedConditions, currentFlash: Flash | undefined): void {
    lastGardenHash = win.location.hash;
    root.innerHTML = `
      <main class="page tend-page">
        ${gardenHeader("tend")}
        <p class="status page-status error" role="status" aria-live="polite"></p>
      </main>
    `;
    query(root, ".subtitle").textContent = completedText();
    if (!canSave) {
      showLoadError();
    }
    showFlashMessage(currentFlash);
    query(root, "main").append(createGardenScene(journal, { fixed }));
  }

  function renderGarden(currentFlash: Flash | undefined): void {
    lastGardenHash = PLANT_IDEAS_HASH;
    const activeIdeas = journal.ideas.filter((idea) => !isCompleted(idea));
    root.innerHTML = `
      <main class="page garden-page">
        ${gardenHeader("plant")}
        <p class="status page-status success" role="status" aria-live="polite"></p>
        <section class="reminder-banner" aria-label="Ideas that need water" hidden></section>
        <div class="beds"></div>
      </main>
      <a class="plant-button" href="#/plant">+ Plant a new idea</a>
    `;
    query(root, ".subtitle").textContent = growingText();
    showFlashMessage(currentFlash);
    if (!canSave) {
      showLoadError();
      query(root, ".plant-button").remove();
    }
    renderReminderBanner(query(root, ".reminder-banner"));

    const beds = query(root, ".beds");
    if (activeIdeas.length === 0) {
      const emptyMessage =
        journal.ideas.length === 0
          ? "Your garden is empty. Tap <strong>Plant a new idea</strong> to save your first idea."
          : "No active ideas right now. Tap <strong>Plant a new idea</strong> to start one.";
      beds.innerHTML = `
        <div class="empty-garden">
          ${plantSvg("wildflower", 0, "An empty patch of soil with a few blades of grass")}
          <p>${emptyMessage}</p>
        </div>`;
      if (journal.tags.length === 0) {
        return;
      }
    }
    // Unsorted ideas come first, as a reminder they can still be classified.
    const bedList: { name: string; plant: GardenPlant; ideas: Idea[]; isTag: boolean }[] = [
      {
        name: UNSORTED_NAME,
        plant: "wildflower",
        ideas: activeIdeas.filter((idea) => idea.tag === null),
        isTag: false,
      },
      ...journal.tags.map((tag) => ({
        name: tag.name,
        plant: tag.plant,
        ideas: activeIdeas.filter((idea) => idea.tag === tag.name),
        isTag: true,
      })),
    ];
    for (const { name, plant, ideas, isTag } of bedList) {
      // Empty tag beds still show, so a tag with no ideas can be renamed or deleted.
      if (ideas.length === 0 && !isTag) {
        continue;
      }
      const bed = document.createElement("section");
      bed.className = "bed";
      // Deleting a tag affects its completed ideas too, so the editor counts them all.
      const taggedIdeaCount = journal.ideas.filter((idea) => idea.tag === name).length;
      const header = isTag && name === editingTagName ? tagEditor(name, taggedIdeaCount) : bedHeader(name, plant, isTag);
      bed.append(header);
      if (ideas.length === 0) {
        const emptyBed = document.createElement("p");
        emptyBed.className = "empty empty-bed";
        // A tag whose ideas are all finished points to them, rather than sounding unused.
        if (taggedIdeaCount > 0) {
          emptyBed.innerHTML = `See these ideas on <a href="${TEND_GARDEN_HASH}">Completed</a>.`;
        } else {
          emptyBed.textContent = "Nothing planted here yet.";
        }
        bed.append(emptyBed);
      } else {
        const plots = document.createElement("ul");
        plots.className = "plots";
        plots.append(...ideas.map((idea) => plotFor(idea, plant, idea.id === currentFlash?.highlightIdeaId)));
        bed.append(plots);
      }
      beds.append(bed);
    }
    root.querySelector<HTMLInputElement>("#edit-tag-name")?.focus();
    root.querySelector(".just-planted")?.scrollIntoView?.({ block: "center" });
  }

  function bedHeader(name: string, plant: GardenPlant, editable: boolean): HTMLElement {
    const header = document.createElement("div");
    header.className = "bed-header";
    const heading = document.createElement("h2");
    heading.textContent = name;
    const plantName = document.createElement("span");
    plantName.className = "bed-plant";
    plantName.textContent = PLANT_NAMES[plant];
    heading.append(" ", plantName);
    header.append(heading);
    if (editable && canSave) {
      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "icon-button";
      editButton.innerHTML = PEN_SVG;
      editButton.setAttribute("aria-label", `Edit tag ${name}`);
      editButton.addEventListener("click", () => {
        editingTagName = name;
        renderGarden(undefined);
      });
      header.append(editButton);
    }
    return header;
  }

  /** A banner listing ideas that haven't been added to in 5+ days, which can be dismissed. */
  function renderReminderBanner(banner: HTMLElement): void {
    const thirsty = ideasNeedingWater(journal, dismissedReminders);
    banner.hidden = thirsty.length === 0;
    if (thirsty.length === 0) {
      return;
    }
    banner.innerHTML = `
      <p class="reminder-text">${DROP_SVG}<span><strong></strong> You haven't added to ${
        thirsty.length === 1 ? "it" : "them"
      } in 5 days or more.</span></p>
      <div class="button-row">
        <button type="button" class="secondary" aria-expanded="false" data-action="show-thirsty">Show ${
          thirsty.length === 1 ? "it" : "them"
        }</button>
        <button type="button" class="link" data-action="dismiss-reminders">Dismiss</button>
      </div>
      <ul class="reminder-list" hidden></ul>
    `;
    query(banner, "strong").textContent =
      thirsty.length === 1 ? "1 idea needs water." : `${thirsty.length} ideas need water.`;
    const list = query(banner, ".reminder-list");
    list.append(
      ...thirsty.map((idea) => {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = `#/idea/${idea.id}`;
        link.textContent = idea.text;
        const age = document.createElement("span");
        age.className = "reminder-age";
        age.textContent = `Last tended ${formatTimeAgo(lastTendedAt(idea))}`;
        item.append(link, age);
        return item;
      }),
    );
    banner.addEventListener("click", (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>("button");
      if (button?.dataset.action === "show-thirsty") {
        list.hidden = !list.hidden;
        button.setAttribute("aria-expanded", String(!list.hidden));
        button.textContent = list.hidden ? `Show ${thirsty.length === 1 ? "it" : "them"}` : "Hide list";
      } else if (button?.dataset.action === "dismiss-reminders") {
        try {
          dismissedReminders = dismissReminders(storage, dismissedReminders, thirsty);
        } catch {
          showStatus("Couldn't save that on this device. Try again.", "error");
          return;
        }
        banner.hidden = true;
        showStatus("Reminders dismissed. These plants stay thirsty in your garden until you water them.", "success");
      }
    });
  }

  /** The inline form that replaces a bed's heading while its tag is being renamed or deleted. */
  function tagEditor(name: string, ideaCount: number): HTMLFormElement {
    const form = document.createElement("form");
    form.className = "tag-editor";
    form.noValidate = true;
    form.innerHTML = `
      <label class="field-label" for="edit-tag-name">Tag name</label>
      <input id="edit-tag-name" type="text" maxlength="${MAX_TAG_LENGTH}" autocomplete="off" />
      <p class="status error" role="status" aria-live="polite"></p>
      <div class="button-row editor-actions">
        <button type="submit" class="secondary">Save</button>
        <button type="button" class="link" data-action="cancel">Cancel</button>
        <button type="button" class="link danger-link" data-action="ask-delete">Delete tag</button>
      </div>
      <div class="confirm-delete" hidden>
        <p class="confirm-text"></p>
        <div class="button-row">
          <button type="button" class="danger" data-action="delete">Delete</button>
          <button type="button" class="link" data-action="keep">Keep tag</button>
        </div>
      </div>
    `;
    const input = query<HTMLInputElement>(form, "#edit-tag-name");
    const status = query(form, ".status");
    const actions = query(form, ".editor-actions");
    const confirmDelete = query(form, ".confirm-delete");
    input.value = name;
    query(form, ".confirm-text").textContent =
      ideaCount === 0
        ? `Delete "${name}"? Nothing is planted under it.`
        : ideaCount === 1
          ? `Delete "${name}"? Its idea will move to Unsorted, keeping its text and waterings.`
          : `Delete "${name}"? Its ${ideaCount} ideas will move to Unsorted, keeping their text and waterings.`;

    function closeEditor(message?: string): void {
      editingTagName = undefined;
      renderGarden(message === undefined ? undefined : { message });
    }

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      let newName: string;
      try {
        const result = renameTag(journal, name, input.value);
        persist(result.journal);
        newName = result.tag.name;
      } catch (error) {
        status.textContent = errorMessage(error);
        input.focus();
        return;
      }
      closeEditor(newName === name ? undefined : `Renamed to ${newName}.`);
    });
    form.addEventListener("click", (event) => {
      switch ((event.target as HTMLElement).closest("button")?.dataset.action) {
        case "cancel":
          closeEditor();
          break;
        case "ask-delete":
          actions.hidden = true;
          confirmDelete.hidden = false;
          break;
        case "keep":
          confirmDelete.hidden = true;
          actions.hidden = false;
          break;
        case "delete":
          try {
            persist(deleteTag(journal, name));
          } catch (error) {
            status.textContent = errorMessage(error);
            return;
          }
          closeEditor(`Deleted ${name}. Its ideas moved to Unsorted.`);
          break;
      }
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeEditor();
      }
    });
    return form;
  }

  function plotFor(idea: Idea, plant: GardenPlant, justPlanted: boolean): HTMLLIElement {
    const item = document.createElement("li");
    const link = document.createElement("a");
    const thirsty = isThirsty(idea);
    link.className = ["plot", justPlanted ? "just-planted" : "", thirsty ? "thirsty" : ""].filter(Boolean).join(" ");
    link.href = `#/idea/${idea.id}`;
    link.innerHTML = plantSvg(plant, idea.waterings.length, "");
    link.querySelector("svg")?.setAttribute("aria-hidden", "true");
    const text = document.createElement("span");
    text.className = "plot-text";
    text.textContent = idea.text;
    const planted = document.createElement("span");
    planted.className = "plot-date";
    planted.textContent = `Planted ${formatDate(idea.createdAt)}`;
    const meta = document.createElement("span");
    meta.className = "plot-meta";
    if (idea.waterings.length === 0) {
      meta.textContent = "Not watered yet";
    } else {
      meta.innerHTML = DROP_SVG;
      meta.append(` Watered ${timesText(idea.waterings.length)}`);
    }
    if (thirsty) {
      meta.append(" · Needs water");
    }
    link.append(text, planted, meta);
    item.append(link);
    if (canSave) {
      const complete = document.createElement("button");
      complete.type = "button";
      complete.className = "complete-idea";
      complete.innerHTML = CHECK_SVG;
      complete.setAttribute("aria-label", `Mark ${idea.text} as complete`);
      complete.addEventListener("click", () => {
        try {
          persist(completeIdea(journal, idea.id));
        } catch (error) {
          showStatus(errorMessage(error), "error");
          return;
        }
        buzzForCompleting();
        navigate(PLANT_IDEAS_HASH, {
          message: "Moved to Completed.",
          undo: () => {
            persist(reopenIdea(journal, idea.id));
            navigate(PLANT_IDEAS_HASH, { message: "Moved back to your active ideas." });
          },
        });
      });
      item.append(complete);
    }
    return item;
  }

  function renderPlantPage(fromDoodle: boolean): void {
    // Planting from the Doodle page starts with the saved doodle as a photo; Cancel goes back to the drawing.
    const doodle = (fromDoodle ? storage.getItem(DOODLE_KEY) : null) ?? undefined;
    root.innerHTML = `
      <main class="page sheet-page">
        <header class="sheet-header">
          <a class="back" href="${doodle === undefined ? PLANT_IDEAS_HASH : DOODLE_HASH}">Cancel</a>
          <h1>Plant a new idea</h1>
        </header>
        <form class="capture" novalidate>
          <label class="field-label" for="idea-text">Your idea</label>
          <textarea id="idea-text" rows="4" placeholder="${
            doodle === undefined ? "What's the idea?" : "What did your doodle spark?"
          }" autocomplete="off"></textarea>
          <div class="classify">
            <p class="field-label">Label this idea with a tag, or leave it unsorted</p>
            <p class="hint"></p>
          </div>
          <div class="photos">
            <p class="field-label">Photos</p>
            ${PHOTO_PICKER_HTML}
          </div>
          <p class="status page-status" role="status" aria-live="polite"></p>
          <button type="submit" class="primary">Plant idea</button>
        </form>
      </main>
    `;
    const form = query<HTMLFormElement>(root, ".capture");
    const ideaText = query<HTMLTextAreaElement>(root, "#idea-text");
    query(root, ".hint").textContent =
      journal.tags.length === 0
        ? "Make a tag to group ideas like this one, or skip it and it grows as a wildflower."
        : "Pick a tag, make a new one, or skip it and it grows as a wildflower.";
    const hint = query(root, ".hint");
    const photoSection = query(form, ".photos");
    const plantButton = query(form, ".primary");
    let isMakingTag = false;
    const tagPicker = createTagPicker({
      tags: () => journal.tags,
      initialTag: null,
      createTag,
      onNewTagPanelToggle: (isOpen) => {
        isMakingTag = isOpen;
        hint.hidden = isOpen;
        photoSection.hidden = isOpen;
        plantButton.hidden = isOpen;
      },
    });
    query(root, ".classify").append(tagPicker.element);
    const pendingPhotos: string[] = doodle === undefined ? [] : [doodle];
    showPhotos(pendingPhotos);
    setUpPhotoPicker(
      (photo) => {
        if (pendingPhotos.length >= MAX_PHOTOS) {
          throw new Error(`An idea can hold ${MAX_PHOTOS} photos. Remove one to add another.`);
        }
        pendingPhotos.push(photo);
        showPhotos(pendingPhotos);
      },
      (index) => {
        pendingPhotos.splice(index, 1);
        showPhotos(pendingPhotos);
      },
    );

    function plantIdea(): void {
      let plantedId: string;
      try {
        const result = addIdea(journal, ideaText.value, tagPicker.selectedTag());
        const withPhotos = pendingPhotos.reduce(
          (updated, photo) => addPhoto(updated, result.idea.id, photo),
          result.journal,
        );
        persist(withPhotos);
        plantedId = result.idea.id;
        // The doodle now lives on as the idea's photo, so the Doodle page starts fresh.
        if (doodle !== undefined && pendingPhotos.includes(doodle)) {
          storage.removeItem(DOODLE_KEY);
        }
      } catch (error) {
        showStatus(errorMessage(error), "error");
        ideaText.focus();
        return;
      }
      tapForPlanting();
      navigate(PLANT_IDEAS_HASH, { message: "Planted! Tap it any time to water it.", highlightIdeaId: plantedId });
    }

    ideaText.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !isMakingTag) {
        event.preventDefault();
        plantIdea();
      }
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      plantIdea();
    });
    ideaText.focus();
  }

  function renderIdeaPage(ideaId: string, currentFlash: Flash | undefined): void {
    const idea = findIdea(journal, ideaId);
    if (idea === undefined) {
      root.innerHTML = `
        <main class="page idea-page">
          <a class="back" href="${lastGardenHash}">‹ Back</a>
          <p class="empty">This idea couldn't be found. It may have been planted on another device.</p>
        </main>`;
      return;
    }
    const plant = plantForIdea(journal, idea);
    const count = idea.waterings.length;
    root.innerHTML = `
      <main class="page idea-page">
        <a class="back" href="${lastGardenHash}">‹ Back</a>
        <div class="plant-stage${isThirsty(idea) ? " thirsty" : ""}">
          ${plantSvg(plant, count, `${PLANT_NAMES[plant]}, watered ${timesText(count)}`)}
          <div class="drops" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
        </div>
        <p class="idea-summary">
          <span class="tag-line">
            <span class="idea-tag"></span>
            <button type="button" class="icon-button change-tag">${PEN_SVG}</button>
          </span>
          <span class="watered-count"></span>
        </p>
        <form class="retag-form" novalidate hidden>
          <p class="field-label">Label this idea with a tag, or leave it unsorted</p>
          <p class="hint"></p>
          <p class="status retag-status" role="status" aria-live="polite"></p>
          <div class="button-row">
            <button type="submit" class="primary">Save tag</button>
            <button type="button" class="link" data-action="cancel-retag">Cancel</button>
          </div>
        </form>
        <p class="status page-status success" role="status" aria-live="polite"></p>
        <article class="entry original">
          <p class="entry-label"></p>
          <p class="entry-text"></p>
          <div class="entry-actions">
            <button type="button" class="icon-button entry-edit" data-action="edit-idea" aria-label="Edit idea">${PEN_SVG}</button>
            <button type="button" class="icon-button entry-delete" data-action="ask-delete-idea" aria-label="Delete idea">${TRASH_SVG}</button>
          </div>
          <form class="edit-idea-form" novalidate hidden>
            <label class="visually-hidden" for="edit-idea-text">Your idea</label>
            <textarea id="edit-idea-text" rows="4" autocomplete="off"></textarea>
            <p class="status error" role="status" aria-live="polite"></p>
            <div class="button-row">
              <button type="submit" class="primary">Save changes</button>
              <button type="button" class="link" data-action="cancel-edit">Cancel</button>
            </div>
          </form>
          <div class="confirm-delete delete-idea-confirm" hidden>
            <p class="confirm-text">Delete this idea? Its photos and waterings go with it.</p>
            <div class="button-row">
              <button type="button" class="danger" data-action="delete-idea">Delete</button>
              <button type="button" class="link" data-action="keep-idea">Keep idea</button>
            </div>
          </div>
        </article>
        <section class="photos" aria-labelledby="photos-heading">
          <h2 id="photos-heading">Photos</h2>
          ${PHOTO_PICKER_HTML}
        </section>
        <section class="waterings" aria-labelledby="waterings-heading">
          <h2 id="waterings-heading">Waterings</h2>
          <ol class="watering-list"></ol>
          <p class="empty watering-empty">Tap <strong>Add to this idea</strong> when you have something to add. Each note waters the plant and is kept here with its date.</p>
        </section>
        <section class="suggestions" aria-labelledby="suggestions-heading">
          <h2 id="suggestions-heading">Next steps</h2>
          <p class="hint">Stuck? This sends your idea and its waterings to Google's Gemini AI, which may use them to improve its products.</p>
          <button type="button" class="secondary suggest-button">Suggest next steps</button>
          <p class="status suggestion-status" role="status" aria-live="polite"></p>
          <ol class="suggestion-list"></ol>
        </section>
        <form class="water-form" novalidate hidden>
          <label class="field-label" for="watering-text">What's new with this idea?</label>
          <textarea id="watering-text" rows="4" placeholder="A new thought, a next step, a connection…" autocomplete="off"></textarea>
          <p class="status" role="status" aria-live="polite"></p>
          <div class="button-row">
            <button type="submit" class="primary">Water</button>
            <button type="button" class="link" data-action="cancel-water">Cancel</button>
          </div>
        </form>
      </main>
      <button type="button" class="plant-button water-button">${DROP_SVG} Add to this idea</button>
      <button type="button" class="plant-button reopen-button">Move back to active</button>
    `;
    query(root, ".idea-tag").textContent = idea.tag ?? UNSORTED_NAME;
    shrinkToOneLine(query(root, ".idea-tag"));
    query(root, ".change-tag").setAttribute("aria-label", idea.tag === null ? "Add a tag" : "Change tag");
    query(root, ".watered-count").textContent = count === 0 ? "Not watered yet" : `Watered ${timesText(count)}`;
    query(root, ".entry-label").textContent =
      `Planted ${formatDateTime(idea.createdAt)}` +
      (idea.completedAt === undefined ? "" : ` · Completed ${formatDate(idea.completedAt)}`);
    // A finished idea doesn't grow anymore, so instead of adding to it or asking for next steps,
    // the button at the bottom moves it back to the active ideas.
    if (isCompleted(idea)) {
      root.querySelectorAll(".water-button, .water-form, .suggestions").forEach((element) => element.remove());
      query(root, ".watering-empty").textContent = "This idea is complete. Move it back to active to add to it.";
    } else {
      query(root, ".reopen-button").remove();
    }
    query(root, ".entry-text").textContent = idea.text;
    query(root, ".watering-empty").hidden = count > 0;
    query(root, ".watering-list").append(
      ...idea.waterings.map((watering) => {
        const item = document.createElement("li");
        item.className = "entry";
        item.dataset.wateringId = watering.id;
        const label = document.createElement("p");
        label.className = "entry-label";
        label.innerHTML = DROP_SVG;
        label.append(
          watering.editedAt === undefined
            ? ` ${formatDateTime(watering.createdAt)}`
            : ` Edited ${formatDateTime(watering.editedAt)}`,
        );
        const text = document.createElement("p");
        text.className = "entry-text";
        text.textContent = watering.text;
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "icon-button entry-edit edit-watering";
        edit.dataset.action = "edit-watering";
        edit.innerHTML = PEN_SVG;
        edit.setAttribute("aria-label", `Edit the watering "${watering.text}"`);
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "icon-button entry-delete delete-watering";
        remove.dataset.action = "ask-delete-watering";
        remove.innerHTML = TRASH_SVG;
        remove.setAttribute("aria-label", `Delete the watering "${watering.text}"`);
        const editForm = document.createElement("form");
        editForm.className = "edit-watering-form";
        editForm.noValidate = true;
        editForm.hidden = true;
        editForm.innerHTML = `
          <label class="visually-hidden" for="edit-watering-${watering.id}">Your watering</label>
          <textarea id="edit-watering-${watering.id}" rows="3" autocomplete="off"></textarea>
          <p class="status error" role="status" aria-live="polite"></p>
          <div class="button-row">
            <button type="submit" class="primary">Save changes</button>
            <button type="button" class="link" data-action="cancel-edit-watering">Cancel</button>
          </div>`;
        const confirm = document.createElement("div");
        confirm.className = "confirm-delete";
        confirm.hidden = true;
        confirm.innerHTML = `
          <p class="confirm-text">Delete this watering?</p>
          <div class="button-row">
            <button type="button" class="danger" data-action="delete-watering">Delete</button>
            <button type="button" class="link" data-action="keep-watering">Keep</button>
          </div>`;
        // The same Edit and Delete row as under the idea itself.
        const actions = document.createElement("div");
        actions.className = "entry-actions";
        actions.append(edit, remove);
        item.append(label, text, actions, editForm, confirm);
        return item;
      }),
    );
    showPhotos(idea.photos ?? []);
    showFlashMessage(currentFlash);
    if (currentFlash?.justWatered === true) {
      const stage = query(root, ".plant-stage");
      stage.classList.add("watering");
      win.setTimeout(() => stage.classList.remove("watering"), WATERING_ANIMATION_MS);
    }

    if (!canSave) {
      showLoadError();
      query(root, ".change-tag").remove();
      query(root, ".add-photo").remove();
      root
        .querySelectorAll(".remove-photo, .entry-actions, .water-button, .suggestions, .reopen-button")
        .forEach((element) => element.remove());
      return;
    }
    // The floating button at the bottom: Add to this idea, or Move back to active for a finished idea.
    const floatingButton = query<HTMLButtonElement>(root, ".plant-button");
    setUpRetagging(idea, floatingButton);
    setUpEditingAndDeleting(idea);
    if (isCompleted(idea)) {
      floatingButton.addEventListener("click", () => {
        try {
          persist(reopenIdea(journal, idea.id));
        } catch (error) {
          showStatus(errorMessage(error), "error");
          return;
        }
        navigate(win.location.hash, { message: "Moved back to your active ideas." });
      });
    } else {
      setUpSuggestions(idea);
      setUpWatering(idea, floatingButton);
    }
    setUpPhotoPicker(
      (photo) => {
        persist(addPhoto(journal, idea.id, photo));
        navigate(win.location.hash, { message: "Photo added." });
      },
      (index) => {
        persist(removePhoto(journal, idea.id, index));
        navigate(win.location.hash, { message: "Photo removed." });
      },
    );
  }

  /** Add to this idea opens a box for a new note, and saving it waters the plant. */
  function setUpWatering(idea: Idea, waterButton: HTMLButtonElement): void {
    const waterForm = query<HTMLFormElement>(root, ".water-form");
    const wateringText = query<HTMLTextAreaElement>(root, "#watering-text");
    waterButton.addEventListener("click", () => {
      waterForm.hidden = false;
      waterButton.hidden = true;
      wateringText.focus();
      waterForm.scrollIntoView?.({ block: "center" });
    });
    waterForm.addEventListener("click", (event) => {
      if ((event.target as HTMLElement).dataset.action === "cancel-water") {
        wateringText.value = "";
        waterForm.hidden = true;
        waterButton.hidden = false;
      }
    });
    waterForm.addEventListener("submit", (event) => {
      event.preventDefault();
      try {
        persist(waterIdea(journal, idea.id, wateringText.value));
      } catch (error) {
        const status = query(waterForm, ".status");
        status.textContent = errorMessage(error);
        status.className = "status error";
        wateringText.focus();
        return;
      }
      tapForWatering();
      navigate(win.location.hash, { message: "Watered! Your idea grew.", justWatered: true });
    });
  }

  /** Edit and Delete idea under the original entry, and Delete on each watering, each with a confirm or Undo. */
  function setUpEditingAndDeleting(idea: Idea): void {
    const original = query(root, ".original");
    const actions = query(original, ".entry-actions");
    const editForm = query<HTMLFormElement>(original, ".edit-idea-form");
    const editText = query<HTMLTextAreaElement>(editForm, "#edit-idea-text");
    const confirmDeleteIdea = query(original, ".delete-idea-confirm");
    const showOnly = (shown: HTMLElement | undefined) => {
      for (const part of [actions, editForm, confirmDeleteIdea]) {
        part.hidden = part !== shown;
      }
      query(original, ".entry-text").hidden = shown === editForm;
    };
    showOnly(actions);

    function deleteThisIdea(): void {
      const index = journal.ideas.findIndex((candidate) => candidate.id === idea.id);
      persist(deleteIdea(journal, idea.id));
      buzzForDeleting();
      const listHash = isCompleted(idea) ? TEND_GARDEN_HASH : PLANT_IDEAS_HASH;
      navigate(listHash, {
        message: "Idea deleted.",
        undo: () => {
          persist(restoreIdea(journal, idea, index));
          buzzForBringingBack();
          navigate(listHash, { message: "Idea brought back." });
        },
      });
    }

    function deleteWateringIn(item: HTMLElement): void {
      const watering = idea.waterings.find((candidate) => candidate.id === item.dataset.wateringId);
      if (watering === undefined) {
        return;
      }
      persist(deleteWatering(journal, idea.id, watering.id));
      const ideaHash = win.location.hash;
      navigate(ideaHash, {
        message: "Watering deleted.",
        undo: () => {
          persist(restoreWatering(journal, idea.id, watering));
          navigate(ideaHash, { message: "Watering brought back." });
        },
      });
    }

    /** Shows one of a watering's forms (or neither), hiding its Edit and Delete while a form is open. */
    function showInWatering(item: HTMLElement | null | undefined, selector: string | undefined): void {
      if (item == null) {
        return;
      }
      const form = selector === undefined ? undefined : query(item, selector);
      for (const part of item.querySelectorAll<HTMLElement>(".edit-watering-form, .confirm-delete")) {
        part.hidden = part !== form;
      }
      query(item, ".entry-actions").hidden = form !== undefined;
      query(item, ".entry-text").hidden = form?.classList.contains("edit-watering-form") === true;
    }

    query(root, ".watering-list").addEventListener("submit", (event) => {
      event.preventDefault();
      const form = event.target as HTMLFormElement;
      const item = form.closest<HTMLElement>("[data-watering-id]")!;
      try {
        persist(editWatering(journal, idea.id, item.dataset.wateringId!, query<HTMLTextAreaElement>(form, "textarea").value));
      } catch (error) {
        query(form, ".status").textContent = errorMessage(error);
        query<HTMLTextAreaElement>(form, "textarea").focus();
        return;
      }
      navigate(win.location.hash, { message: "Watering updated." });
    });

    query(root, "main").addEventListener("click", (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>("button[data-action]");
      const wateringItem = button?.closest<HTMLElement>("[data-watering-id]");
      try {
        switch (button?.dataset.action) {
          case "edit-idea":
            editText.value = idea.text;
            query(editForm, ".status").textContent = "";
            showOnly(editForm);
            editText.focus();
            break;
          case "cancel-edit":
          case "keep-idea":
            showOnly(actions);
            break;
          case "ask-delete-idea":
            showOnly(confirmDeleteIdea);
            break;
          case "delete-idea":
            deleteThisIdea();
            break;
          case "ask-delete-watering":
            showInWatering(wateringItem, ".confirm-delete");
            break;
          case "edit-watering":
            if (wateringItem != null) {
              const box = query<HTMLTextAreaElement>(wateringItem, "textarea");
              box.value = query(wateringItem, ".entry-text").textContent ?? "";
              query(wateringItem, ".edit-watering-form .status").textContent = "";
              showInWatering(wateringItem, ".edit-watering-form");
              box.focus();
            }
            break;
          case "keep-watering":
          case "cancel-edit-watering":
            showInWatering(wateringItem, undefined);
            break;
          case "delete-watering":
            if (wateringItem != null) {
              deleteWateringIn(wateringItem);
            }
            break;
        }
      } catch (error) {
        showStatus(errorMessage(error), "error");
      }
    });
    editForm.addEventListener("submit", (event) => {
      event.preventDefault();
      try {
        persist(editIdeaText(journal, idea.id, editText.value));
      } catch (error) {
        query(editForm, ".status").textContent = errorMessage(error);
        editText.focus();
        return;
      }
      navigate(win.location.hash, { message: "Idea updated." });
    });
  }

  function setUpSuggestions(idea: Idea): void {
    const suggestButton = query<HTMLButtonElement>(root, ".suggest-button");
    const suggestionStatus = query(root, ".suggestion-status");
    const suggestionList = query(root, ".suggestion-list");

    function saveAsWatering(suggestion: string): void {
      try {
        persist(waterIdea(journal, idea.id, suggestion));
      } catch (error) {
        suggestionStatus.textContent = errorMessage(error);
        suggestionStatus.className = "status suggestion-status error";
        return;
      }
      if (shownSuggestions !== undefined) {
        shownSuggestions.suggestions = shownSuggestions.suggestions.filter((candidate) => candidate !== suggestion);
      }
      tapForWatering();
      navigate(win.location.hash, { message: "Saved as a watering. Your idea grew.", justWatered: true });
    }

    function showSuggestions(): void {
      const suggestions = shownSuggestions?.ideaId === idea.id ? shownSuggestions.suggestions : [];
      suggestionList.replaceChildren(
        ...suggestions.map((suggestion) => {
          const item = document.createElement("li");
          item.className = "entry";
          const text = document.createElement("p");
          text.className = "entry-text";
          text.textContent = suggestion;
          const save = document.createElement("button");
          save.type = "button";
          save.className = "secondary";
          save.textContent = "Save";
          save.addEventListener("click", () => saveAsWatering(suggestion));
          item.append(text, save);
          return item;
        }),
      );
    }

    showSuggestions();
    suggestButton.addEventListener("click", async () => {
      suggestButton.disabled = true;
      suggestionStatus.className = "status suggestion-status";
      suggestionStatus.textContent = "Thinking of next steps…";
      try {
        shownSuggestions = { ideaId: idea.id, suggestions: await getSuggestions(idea) };
        suggestionStatus.textContent = "";
        showSuggestions();
      } catch (error) {
        suggestionStatus.textContent = errorMessage(error);
        suggestionStatus.className = "status suggestion-status error";
      }
      suggestButton.disabled = false;
    });
  }

  /** Shows photos as thumbnails, each with a remove button, and hides the add button once there are as many as allowed. */
  function showPhotos(photos: string[]): void {
    query(root, ".photo-list").replaceChildren(
      ...photos.map((photo, index) => {
        const item = document.createElement("li");
        const image = document.createElement("img");
        image.src = photo;
        image.alt = `Photo ${index + 1} for this idea`;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "remove-photo";
        remove.dataset.index = String(index);
        remove.setAttribute("aria-label", `Remove photo ${index + 1}`);
        remove.textContent = "×";
        item.append(image, remove);
        return item;
      }),
    );
    query(root, ".photo-count").textContent =
      photos.length === 0
        ? `No photos yet. Take one or choose up to ${MAX_PHOTOS} from your phone.`
        : `${photos.length} of ${MAX_PHOTOS} photos`;
    query(root, ".add-photo").hidden = photos.length >= MAX_PHOTOS;
  }

  /** Calls onPhotoChosen with each picture the user takes or chooses, and onPhotoRemoved when they tap a photo's remove button. */
  function setUpPhotoPicker(onPhotoChosen: (photo: string) => void, onPhotoRemoved: (index: number) => void): void {
    const photoStatus = query(root, ".photo-status");
    const showPhotoError = (error: unknown) => {
      photoStatus.textContent = errorMessage(error);
      photoStatus.className = "status photo-status error";
    };
    const input = query<HTMLInputElement>(root, '.add-photo input[type="file"]');
    input.addEventListener("change", async () => {
      const file = input.files?.[0];
      // Cleared so choosing the same picture again still counts as a change.
      input.value = "";
      if (file === undefined) {
        return;
      }
      photoStatus.className = "status photo-status";
      photoStatus.textContent = "Adding photo…";
      try {
        onPhotoChosen(await readPhoto(file));
        photoStatus.textContent = "";
      } catch (error) {
        showPhotoError(error);
      }
    });
    query(root, ".photo-list").addEventListener("click", (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>(".remove-photo");
      if (button === null) {
        return;
      }
      try {
        onPhotoRemoved(Number(button.dataset.index));
      } catch (error) {
        showPhotoError(error);
      }
    });
  }

  function setUpRetagging(idea: Idea, waterButton: HTMLButtonElement): void {
    const changeTagButton = query<HTMLButtonElement>(root, ".change-tag");
    const retagForm = query<HTMLFormElement>(root, ".retag-form");
    const retagStatus = query(retagForm, ".retag-status");
    const hint = query(retagForm, ".hint");
    const saveTagRow = query(retagForm, ":scope > .button-row");
    const tagPicker = createTagPicker({
      tags: () => journal.tags,
      initialTag: idea.tag,
      createTag,
      onNewTagPanelToggle: (isOpen) => {
        hint.hidden = isOpen;
        saveTagRow.hidden = isOpen;
      },
    });
    hint.textContent =
      journal.tags.length === 0
        ? "Make a tag for this idea. It will grow as the plant you pick, and keep its waterings."
        : "Tap a tag to choose it, or tap the chosen tag again to leave it unsorted.";
    hint.after(tagPicker.element);

    const closeRetagForm = () => {
      retagForm.hidden = true;
      changeTagButton.hidden = false;
      waterButton.hidden = false;
    };
    changeTagButton.addEventListener("click", () => {
      retagForm.hidden = false;
      changeTagButton.hidden = true;
      waterButton.hidden = true;
    });
    retagForm.addEventListener("click", (event) => {
      if ((event.target as HTMLElement).dataset.action === "cancel-retag") {
        closeRetagForm();
      }
    });
    retagForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const tag = tagPicker.selectedTag();
      try {
        persist(setIdeaTag(journal, idea.id, tag));
      } catch (error) {
        retagStatus.textContent = errorMessage(error);
        retagStatus.className = "status error";
        return;
      }
      navigate(win.location.hash, { message: tag === null ? "Moved to Unsorted." : `Moved to ${tag}.` });
    });
  }

  function showStatus(message: string, kind: "error" | "success"): void {
    const status = query(root, ".page-status");
    status.textContent = message;
    status.className = `status page-status ${kind}`;
  }

  function showFlashMessage(currentFlash: Flash | undefined): void {
    if (currentFlash === undefined) {
      return;
    }
    const status = query(root, ".page-status");
    status.className = "status page-status success";
    status.textContent = currentFlash.message;
    const { undo } = currentFlash;
    if (undo !== undefined) {
      status.append(" ", undoButton(undo));
    }
    win.setTimeout(
      () => {
        status.textContent = "";
      },
      undo === undefined ? STATUS_MESSAGE_MS : UNDO_MESSAGE_MS,
    );
  }

  function undoButton(undo: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "undo-button";
    button.textContent = "Undo";
    button.addEventListener("click", () => {
      try {
        undo();
      } catch (error) {
        showStatus(errorMessage(error), "error");
      }
    });
    return button;
  }

  function showLoadError(): void {
    showStatus("Couldn't read your saved ideas, so planting and watering are paused to keep them safe.", "error");
  }

  root.addEventListener("click", (event) => {
    if ((event.target as Element).closest(".theme-switch") !== null) {
      themeSwitch.toggle();
    }
  });

  win.addEventListener("hashchange", () => {
    if (win.location.hash !== renderedHash) {
      render();
    }
  });
  // A first visit opens on the help; anyone who already has ideas never gets it uninvited.
  const isFirstVisit = journal.ideas.length === 0 && storage.getItem(HELP_SEEN_KEY) === null;
  if (isFirstVisit && parseRoute(win.location.hash).view === "garden") {
    win.location.hash = HELP_HASH;
  }
  render();
}

function parseRoute(hash: string): Route {
  if (hash === "#/plant" || hash === PLANT_DOODLE_HASH) {
    return { view: "plant", fromDoodle: hash === PLANT_DOODLE_HASH };
  }
  // "#/garden?weather=rain&time=night" shows that weather and light instead of the real ones, for trying out each look.
  if (hash === TEND_GARDEN_HASH || hash.startsWith(`${TEND_GARDEN_HASH}?`)) {
    const options = new URLSearchParams(hash.slice(TEND_GARDEN_HASH.length + 1));
    const weather = options.get("weather");
    const timeOfDay = options.get("time");
    return {
      view: "tend",
      fixed: {
        weather: WEATHERS.find((candidate): candidate is Weather => candidate === weather),
        timeOfDay: TIMES_OF_DAY.find((candidate): candidate is TimeOfDay => candidate === timeOfDay),
      },
    };
  }
  if (hash === HELP_HASH) {
    return { view: "help" };
  }
  if (hash === DOODLE_HASH) {
    return { view: "doodle" };
  }
  if (hash === BACKUP_HASH) {
    return { view: "backup" };
  }
  if (hash === ACCOUNT_HASH) {
    return { view: "account" };
  }
  if (hash === SEARCH_HASH || hash.startsWith(`${SEARCH_HASH}?`)) {
    return { view: "search", query: new URLSearchParams(hash.slice(SEARCH_HASH.length + 1)).get("q") ?? "" };
  }
  const ideaMatch = /^#\/idea\/(.+)$/.exec(hash);
  if (ideaMatch !== null) {
    return { view: "idea", ideaId: decodeURIComponent(ideaMatch[1]) };
  }
  return { view: "garden" };
}

/** "a", "a and b", or "a, b, and c". */
function listText(parts: string[]): string {
  return parts.length <= 2 ? parts.join(" and ") : `${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)}`;
}

type FileSaveResult = "saved" | "canceled";

/**
 * Offers the file through the phone's Share sheet (with Save to Files, AirDrop, and Mail) where
 * there is one, since a plain download can fail in an app opened from the iPhone home screen.
 * Elsewhere the browser downloads it.
 */
async function shareOrDownloadFile(name: string, text: string): Promise<FileSaveResult> {
  const file = new File([text], name, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] }) === true) {
    try {
      await navigator.share({ files: [file] });
      return "saved";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return "canceled";
      }
      // Sharing failed for another reason, so fall back to a download.
    }
  }
  downloadFile(name, text);
  return "saved";
}

function downloadFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start saving before the file's address is let go.
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** The largest and smallest text sizes, in pixels, for a tag shown on one line on an idea's page. */
const TAG_TEXT_SIZES = { largest: 15, smallest: 11 };

/** Makes the text smaller, a pixel at a time, until it fits on one line. */
function shrinkToOneLine(element: HTMLElement): void {
  for (let size = TAG_TEXT_SIZES.largest; size >= TAG_TEXT_SIZES.smallest; size--) {
    element.style.fontSize = `${size}px`;
    if (element.scrollWidth <= element.clientWidth) {
      return;
    }
  }
}

function timesText(count: number): string {
  return count === 1 ? "once" : count === 2 ? "twice" : `${count} times`;
}

function query<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (element === null) {
    throw new Error(`Missing element: ${selector}`);
  }
  return element;
}

function errorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === "QuotaExceededError") {
    return "There's no room left to save photos on this phone. Remove a photo and try again.";
  }
  return error instanceof Error ? error.message : "Something went wrong. Try again.";
}
