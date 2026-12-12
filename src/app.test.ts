import { beforeEach, describe, expect, it, vi } from "vitest";
import { HELP_SEEN_KEY, mountApp } from "./app";
import { DOODLE_KEY } from "./doodlePad";
import { formatDate } from "./formatTime";
import { STORAGE_KEY, type Idea } from "./ideaStore";
import { buzzForBringingBack, buzzForCompleting, buzzForDeleting, tapForPlanting, tapForWatering } from "./haptics";
import { FULL_GROWTH_WATERINGS } from "./plants";

// Stands in for the phone's haptics, so tests can check which moments buzz.
vi.mock("./haptics", () => ({
  tapForPlanting: vi.fn(),
  tapForWatering: vi.fn(),
  buzzForCompleting: vi.fn(),
  buzzForDeleting: vi.fn(),
  buzzForBringingBack: vi.fn(),
}));

let root: HTMLElement;
/** Stands in for asking the AI, so tests don't use the network. */
const fakeAskForSuggestions = vi.fn<(idea: Idea) => Promise<string[]>>();
/** Stands in for the browser saving a file, so tests can read what was exported. */
const fakeSaveFile = vi.fn<(name: string, text: string) => Promise<"saved" | "canceled">>(async () => "saved");

function openApp(hash = "#/"): void {
  window.location.hash = hash;
  root = document.createElement("div");
  document.body.replaceChildren(root);
  mountApp(root, window.localStorage, window, fakeShrinkPhoto, fakeAskForSuggestions, fakeSaveFile);
}

/** Stands in for shrinking a phone photo, which needs a real browser's canvas. */
async function fakeShrinkPhoto(file: File): Promise<string> {
  return `data:image/jpeg;base64,${btoa(file.name)}`;
}

/** Picks a photo with the idea page's photo button, as if chosen from the phone. */
async function choosePhoto(name: string): Promise<void> {
  const input = root.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { value: [new File(["photo"], name, { type: "image/jpeg" })], configurable: true });
  input.dispatchEvent(new Event("change"));
  await new Promise((resolve) => setTimeout(resolve, 0));
}

/** Changes screens the way a tap on a link would. */
function goTo(hash: string): void {
  window.location.hash = hash;
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

function click(text: string): void {
  const button = [...root.querySelectorAll("button")].find(
    (candidate) => candidate.textContent?.trim() === text || candidate.getAttribute("aria-label") === text,
  );
  if (button === undefined) {
    throw new Error(`No button labeled ${text}`);
  }
  button.click();
}

function type(selector: string, value: string): void {
  root.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!.value = value;
}

function plantSeed(text: string): void {
  goTo("#/plant");
  type("#idea-text", text);
  click("Plant idea");
}

/** Plants an idea and marks it complete, so it appears on the Completed screen. */
function plantCompletedSeed(text: string): void {
  plantSeed(text);
  click(`Mark ${text} as complete`);
}

describe("garden", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    // Most tests start past the welcome help; the help tests below clear this.
    window.localStorage.setItem(HELP_SEEN_KEY, "yes");
  });

  it("taps when an idea is planted or watered and buzzes when it's completed, but not when saving fails", () => {
    vi.mocked(tapForPlanting).mockClear();
    vi.mocked(tapForWatering).mockClear();
    vi.mocked(buzzForCompleting).mockClear();
    openApp("#/plant");
    click("Plant idea");
    expect(tapForPlanting).not.toHaveBeenCalled();

    plantSeed("Finish the mural");
    expect(tapForPlanting).toHaveBeenCalledTimes(1);
    expect(buzzForCompleting).not.toHaveBeenCalled();

    goTo(root.querySelector<HTMLAnchorElement>(".plot")!.getAttribute("href")!);
    click("Add to this idea");
    click("Water");
    expect(tapForWatering).not.toHaveBeenCalled();
    type("#watering-text", "Buy blue paint");
    click("Water");
    expect(tapForWatering).toHaveBeenCalledTimes(1);
    expect(tapForPlanting).toHaveBeenCalledTimes(1);

    goTo("#/");

    click("Mark Finish the mural as complete");
    expect(buzzForCompleting).toHaveBeenCalledTimes(1);
    expect(tapForPlanting).toHaveBeenCalledTimes(1);
  });

  describe("help", () => {
    const stepTitles = () => [...root.querySelectorAll(".help-steps h2")].map((title) => title.textContent);
    const expectedSteps = ["Write your idea", "Add a tag", "Add a photo", "Mark as complete"];

    it("opens from the ? button on both screens, walks through planting to the garden, and closes", () => {
      openApp();
      for (const screen of ["#/", "#/garden"]) {
        goTo(screen);
        const help = root.querySelector<HTMLAnchorElement>('a[aria-label="How it works"]')!;
        expect(help.textContent?.trim()).toBe("?");
        goTo(help.getAttribute("href")!);
        expect(root.querySelector("h1")?.textContent).toBe("How it works");
        expect(stepTitles()).toEqual(expectedSteps);
      }
      goTo(root.querySelector<HTMLAnchorElement>(".help-close")!.getAttribute("href")!);
      expect(root.querySelector('.view-toggle [aria-current="page"]')?.textContent).toBe("Completed");
    });

    it("shows itself the first time the app is opened, but not again", () => {
      window.localStorage.removeItem(HELP_SEEN_KEY);
      openApp();
      expect(root.querySelector("h1")?.textContent).toBe("How it works");
      openApp();
      expect(root.querySelector("h1")?.textContent).toBe("My Idea Garden");
    });

    it("doesn't pop up for someone who already has ideas", () => {
      openApp();
      plantSeed("Write a song");
      window.localStorage.removeItem(HELP_SEEN_KEY);
      openApp();
      expect(root.querySelector("h1")?.textContent).toBe("My Idea Garden");
    });
  });

  it("shows an empty garden with a way to plant", () => {
    openApp();
    expect(root.querySelector("h1")?.textContent).toBe("My Idea Garden");
    expect(root.querySelector("h1 .app-logo")).not.toBeNull();
    expect(root.querySelector(".empty-garden")).not.toBeNull();
    expect(root.querySelector(".plant-button")?.textContent).toContain("Plant a new idea");

    // The screen the button opens is called the same thing, so it's clear where you landed.
    goTo(root.querySelector<HTMLAnchorElement>(".plant-button")!.getAttribute("href")!);
    expect(root.querySelector("h1")?.textContent).toBe("Plant a new idea");
  });

  it("draws every letter of the heading with a stem, while still reading My Idea Garden", () => {
    openApp();
    expect(root.querySelector("h1")?.textContent).toBe("My Idea Garden");
    const title = root.querySelector('h1 .botanical-title[aria-hidden="true"]')!;
    // One letter group per letter, each with the stem that replaces one of its strokes.
    const letters = [...title.querySelectorAll("g[transform^='translate']")].filter((group) => group.querySelector(".letter-ink"));
    expect(letters).toHaveLength("MyIdeaGarden".length);
    expect(letters.every((letter) => letter.querySelector(".letter-stem") !== null)).toBe(true);
    expect(root.querySelector(".title-vine")).toBeNull();
  });

  it("plants an idea with no tag selected as an unsorted wildflower", () => {
    openApp();
    goTo("#/plant");
    expect(root.querySelector('.chip[aria-pressed="true"]')).toBeNull();
    type("#idea-text", "Just a thought");
    click("Plant idea");

    const bed = root.querySelector(".bed");
    expect(bed?.querySelector("h2")?.textContent).toBe("Unsorted Wildflower");
    expect(bed?.querySelector("svg.plant-wildflower")).not.toBeNull();
  });

  it("plants an idea under a new tag with the chosen plant, and keeps it after reopening", () => {
    openApp();
    goTo("#/plant");
    click("+ New tag");
    type("#new-tag-name", "Poems");
    click("Bur oak");
    click("Add tag");
    type("#idea-text", "A poem about the quad at night");
    click("Plant idea");

    expect(root.querySelector(".page-status")?.textContent).toContain("Planted!");
    openApp();
    const bed = root.querySelector(".bed");
    expect(bed?.querySelector("h2")?.textContent).toBe("Poems Bur oak");
    expect(bed?.querySelector(".plot-text")?.textContent).toBe("A poem about the quad at night");
    expect(bed?.querySelector("svg.plant-burOak")).not.toBeNull();
  });

  it("waters an idea so it grows, without changing the original entry", () => {
    openApp();
    plantSeed("Pigeon detective story");
    goTo(root.querySelector<HTMLAnchorElement>(".plot")!.getAttribute("href")!);
    // Untagged ideas grow as wildflowers: grass to start, then one flowering stem per watering.
    expect(root.querySelectorAll(".plant-stage .floret")).toHaveLength(0);

    click("Add to this idea");
    type("#watering-text", "The pigeon did it");
    click("Water");

    expect(root.querySelector(".original .entry-text")?.textContent).toBe("Pigeon detective story");
    expect(root.querySelector(".watering-list .entry-text")?.textContent).toBe("The pigeon did it");
    expect(root.querySelector(".watered-count")?.textContent).toBe("Watered once");
    expect(root.querySelectorAll(".plant-stage .floret")).toHaveLength(1);
    expect(root.querySelector(".page-status")?.textContent).toBe("Watered! Your idea grew.");
  });

  it("adds up to 5 photos to an idea and still shows them after reopening the app", async () => {
    openApp();
    plantSeed("Garden journal app");
    const ideaHash = root.querySelector<HTMLAnchorElement>(".plot")!.getAttribute("href")!;
    goTo(ideaHash);
    expect(root.querySelectorAll(".photo-list img")).toHaveLength(0);

    for (const name of ["one", "two", "three", "four", "five"]) {
      await choosePhoto(`${name}.jpg`);
    }
    expect(root.querySelectorAll(".photo-list img")).toHaveLength(5);
    expect(root.querySelector(".photo-count")?.textContent).toBe("5 of 5 photos");
    expect(root.querySelector<HTMLElement>(".add-photo")!.hidden).toBe(true);

    openApp(ideaHash);
    const photos = [...root.querySelectorAll<HTMLImageElement>(".photo-list img")];
    expect(photos.map((photo) => photo.getAttribute("src"))).toEqual(
      ["one", "two", "three", "four", "five"].map((name) => `data:image/jpeg;base64,${btoa(`${name}.jpg`)}`),
    );

    click("Remove photo 1");
    expect(root.querySelectorAll(".photo-list img")).toHaveLength(4);
    expect(root.querySelector<HTMLElement>(".add-photo")!.hidden).toBe(false);
  });

  it("adds photos while planting, and shows them when the idea is opened", async () => {
    openApp("#/plant");
    type("#idea-text", "Mural for the bike shed");
    await choosePhoto("sketch.jpg");
    await choosePhoto("wrong.jpg");
    expect(root.querySelector(".photo-count")?.textContent).toBe("2 of 5 photos");
    click("Remove photo 2");
    await choosePhoto("wall.jpg");
    expect(root.querySelectorAll(".photo-list img")).toHaveLength(2);
    // Adding photos doesn't clear what's been typed.
    expect(root.querySelector<HTMLTextAreaElement>("#idea-text")!.value).toBe("Mural for the bike shed");

    click("Plant idea");
    goTo(root.querySelector<HTMLAnchorElement>(".plot")!.getAttribute("href")!);
    const photos = [...root.querySelectorAll<HTMLImageElement>(".photo-list img")];
    expect(photos.map((photo) => photo.getAttribute("src"))).toEqual(
      ["sketch", "wall"].map((name) => `data:image/jpeg;base64,${btoa(`${name}.jpg`)}`),
    );
  });

  it("shows only the new tag's fields while making a tag, so Plant idea can't be tapped by mistake", () => {
    openApp("#/plant");
    type("#idea-text", "Song about the quad");
    const plantButton = root.querySelector<HTMLElement>(".capture > .primary")!;
    const photos = root.querySelector<HTMLElement>(".capture .photos")!;
    expect(plantButton.hidden).toBe(false);

    click("+ New tag");
    expect(plantButton.hidden).toBe(true);
    expect(photos.hidden).toBe(true);
    expect(root.querySelector<HTMLElement>(".capture .hint")!.hidden).toBe(true);

    type("#new-tag-name", "Songs");
    click("Add tag");
    expect(plantButton.hidden).toBe(false);
    expect(photos.hidden).toBe(false);
    expect(root.querySelector(".tag-row .chip[aria-pressed='true']")?.textContent?.trim()).toBe("Songs");

    click("Plant idea");
    const bed = root.querySelector(".bed");
    expect(bed?.querySelector("h2")?.textContent).toContain("Songs");
    expect(bed?.querySelector(".plot-text")?.textContent).toBe("Song about the quad");
  });

  it("shows the tag on one line with a pencil that opens the tag picker", () => {
    openApp();
    plantSeed("Pigeon detective story");
    goTo(root.querySelector<HTMLAnchorElement>(".plot")!.getAttribute("href")!);
    const pencil = root.querySelector<HTMLButtonElement>(".tag-line .change-tag")!;
    expect(pencil.getAttribute("aria-label")).toBe("Add a tag");
    expect(pencil.textContent?.trim()).toBe("");
    expect(pencil.querySelector("svg")).not.toBeNull();
    expect(root.querySelector<HTMLElement>(".retag-form")!.hidden).toBe(true);
    pencil.click();
    expect(root.querySelector<HTMLElement>(".retag-form")!.hidden).toBe(false);
  });

  it("hides Save tag while making a new tag from an idea's page", () => {
    openApp();
    plantSeed("Pigeon detective story");
    goTo(root.querySelector<HTMLAnchorElement>(".plot")!.getAttribute("href")!);
    click("Add a tag");
    const saveRow = root.querySelector<HTMLElement>(".retag-form > .button-row")!;
    click("+ New tag");
    expect(saveRow.hidden).toBe(true);
    click("Cancel");
    expect(saveRow.hidden).toBe(false);
  });

  describe("doodle", () => {
    it("opens from a third tab with a pen, an eraser, and three stroke sizes", () => {
      openApp();
      expect(root.querySelector('.view-toggle a[href="#/doodle"]')?.textContent).toBe("Doodle");
      goTo("#/doodle");
      expect(root.querySelector('.view-toggle a[aria-current="page"]')?.textContent).toBe("Doodle");
      expect(root.querySelector("canvas.doodle-canvas")).not.toBeNull();
      const pressed = (selector: string) => root.querySelector(`${selector}[aria-pressed="true"]`)?.textContent?.trim();
      expect(pressed(".doodle-tool")).toBe("Pen");
      expect(root.querySelector('.doodle-size[aria-pressed="true"]')?.getAttribute("aria-label")).toBe("Medium");

      click("Eraser");
      click("Thick");
      expect(pressed(".doodle-tool")).toBe("Eraser");
      expect(root.querySelector('.doodle-size[aria-pressed="true"]')?.getAttribute("aria-label")).toBe("Thick");
    });
  });

  it("offers eight pen colors, and picking one switches back from the eraser", () => {
    openApp("#/doodle");
    const colors = [...root.querySelectorAll(".doodle-color")].map((button) => button.getAttribute("aria-label"));
    expect(colors).toEqual(["Black", "Red", "Orange", "Yellow", "Green", "Blue", "Purple", "Brown"]);
    expect(root.querySelector('.doodle-color[aria-pressed="true"]')?.getAttribute("aria-label")).toBe("Black");

    click("Eraser");
    click("Purple");
    expect(root.querySelector('.doodle-color[aria-pressed="true"]')?.getAttribute("aria-label")).toBe("Purple");
    expect(root.querySelector('.doodle-tool[aria-pressed="true"]')?.textContent).toBe("Pen");
  });

  describe("clearing the doodle", () => {
    const savedDoodle = "data:image/png;base64,c2NyaWJibGU=";
    const doodleStatus = () => root.querySelector(".doodle-status")?.textContent;

    it("asks first, and keeps the doodle if you change your mind", () => {
      window.localStorage.setItem(DOODLE_KEY, savedDoodle);
      openApp("#/doodle");
      click("Clear page");
      expect(root.querySelector<HTMLElement>(".doodle-confirm")!.hidden).toBe(false);
      expect(root.querySelector(".doodle-confirm")?.textContent).toContain("Clear the whole page?");

      click("Keep drawing");
      expect(root.querySelector<HTMLElement>(".doodle-confirm")!.hidden).toBe(true);
      expect(window.localStorage.getItem(DOODLE_KEY)).toBe(savedDoodle);
    });

    it("wipes the whole page, and Undo brings it back", () => {
      window.localStorage.setItem(DOODLE_KEY, savedDoodle);
      openApp("#/doodle");
      click("Clear page");
      click("Clear");
      expect(window.localStorage.getItem(DOODLE_KEY)).toBeNull();
      expect(doodleStatus()).toContain("Page cleared.");

      click("Undo");
      expect(window.localStorage.getItem(DOODLE_KEY)).toBe(savedDoodle);
      expect(doodleStatus()).toBe("Doodle brought back.");
    });
  });

  describe("planting a doodle", () => {
    const savedDoodle = "data:image/png;base64,c2NyaWJibGU=";
    const savedIdeas = () => JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).ideas as Idea[];

    it("asks for a drawing first when the page is blank", () => {
      openApp("#/doodle");
      click("Plant this doodle");
      expect(window.location.hash).toBe("#/doodle");
      expect(root.querySelector(".doodle-status")?.textContent).toBe("Draw something first, then plant it as an idea.");
    });

    it("starts a new idea with the doodle as its photo, then clears the Doodle page", () => {
      window.localStorage.setItem(DOODLE_KEY, savedDoodle);
      openApp("#/doodle");
      click("Plant this doodle");
      expect(window.location.hash).toBe("#/plant?from=doodle");
      expect(root.querySelector<HTMLImageElement>(".photo-list img")?.getAttribute("src")).toBe(savedDoodle);
      expect(root.querySelector(".back")?.getAttribute("href")).toBe("#/doodle");

      type("#idea-text", "A comic about a sleepy cat");
      click("Plant idea");
      expect(savedIdeas()[0].photos).toEqual([savedDoodle]);
      expect(window.localStorage.getItem(DOODLE_KEY)).toBeNull();
    });

    it("still has the doodle if the phone reloads the planting form", () => {
      window.localStorage.setItem(DOODLE_KEY, savedDoodle);
      openApp("#/doodle");
      click("Plant this doodle");
      // Reopening the app at the same address is what a reload does.
      openApp(window.location.hash);
      expect(root.querySelector<HTMLImageElement>(".photo-list img")?.getAttribute("src")).toBe(savedDoodle);

      type("#idea-text", "A comic about a sleepy cat");
      click("Plant idea");
      expect(savedIdeas()[0].photos).toEqual([savedDoodle]);
    });

    it("keeps the doodle if planting is canceled", () => {
      window.localStorage.setItem(DOODLE_KEY, savedDoodle);
      openApp("#/doodle");
      click("Plant this doodle");
      goTo(root.querySelector(".back")!.getAttribute("href")!);
      expect(window.localStorage.getItem(DOODLE_KEY)).toBe(savedDoodle);

      goTo("#/plant");
      expect(root.querySelector(".photo-list img")).toBeNull();
    });
  });

  describe("editing and deleting", () => {
    const press = (selector: string) => root.querySelector<HTMLButtonElement>(selector)!.click();
    const pageStatus = () => root.querySelector(".page-status")?.textContent;
    const ideaTexts = () => [...root.querySelectorAll(".plot-text")].map((text) => text.textContent);

    function openPlanted(text: string): void {
      openApp();
      plantSeed(text);
      goTo(root.querySelector<HTMLAnchorElement>(".plot")!.getAttribute("href")!);
    }

    it("shows a pencil and a trash can, not words, under the idea and each watering", () => {
      openPlanted("Pigeon detective story");
      click("Add to this idea");
      type("#watering-text", "The pigeon did it");
      click("Water");
      const buttons = [...root.querySelectorAll<HTMLButtonElement>(".entry-actions button")];
      expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
        "Edit idea",
        "Delete idea",
        'Edit the watering "The pigeon did it"',
        'Delete the watering "The pigeon did it"',
      ]);
      buttons.forEach((button) => {
        expect(button.textContent?.trim()).toBe("");
        expect(button.querySelector("svg")).not.toBeNull();
      });
    });

    it("edits an idea's text, and won't save it empty", () => {
      openPlanted("Pigeon detctive story");
      click("Edit idea");
      const box = root.querySelector<HTMLTextAreaElement>("#edit-idea-text")!;
      expect(box.value).toBe("Pigeon detctive story");

      type("#edit-idea-text", "   ");
      click("Save changes");
      expect(root.querySelector(".edit-idea-form .status")?.textContent).toContain("needs some words");

      type("#edit-idea-text", "Pigeon detective story");
      click("Save changes");
      expect(root.querySelector(".original .entry-text")?.textContent).toBe("Pigeon detective story");
      expect(pageStatus()).toBe("Idea updated.");
    });

    it("asks before deleting an idea, removes it from Plant New Ideas, and Undo brings it back", () => {
      vi.mocked(buzzForDeleting).mockClear();
      vi.mocked(buzzForBringingBack).mockClear();
      openPlanted("Pigeon detective story");
      click("Delete idea");
      expect(root.querySelector<HTMLElement>(".delete-idea-confirm")!.hidden).toBe(false);
      click("Keep idea");
      expect(root.querySelector<HTMLElement>(".delete-idea-confirm")!.hidden).toBe(true);
      expect(buzzForDeleting).not.toHaveBeenCalled();

      click("Delete idea");
      press('.delete-idea-confirm [data-action="delete-idea"]');
      expect(buzzForDeleting).toHaveBeenCalledTimes(1);
      expect(buzzForBringingBack).not.toHaveBeenCalled();
      expect(window.location.hash).toBe("#/");
      expect(ideaTexts().join(" ")).not.toContain("Pigeon detective story");
      expect(pageStatus()).toContain("Idea deleted.");

      click("Undo");
      expect(ideaTexts().join(" ")).toContain("Pigeon detective story");
      expect(pageStatus()).toBe("Idea brought back.");
      expect(buzzForBringingBack).toHaveBeenCalledTimes(1);
    });

    it("sends you to Completed after deleting a completed idea", () => {
      openApp();
      plantCompletedSeed("Finished song");
      goTo("#/garden");
      goTo(`#/idea/${JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).ideas[0].id}`);
      click("Delete idea");
      press('.delete-idea-confirm [data-action="delete-idea"]');
      expect(window.location.hash).toBe("#/garden");
      expect(pageStatus()).toContain("Idea deleted.");
      expect(root.querySelector(".scene-plant")).toBeNull();
    });

    it("edits a watering, shows when it was edited, and won't save it empty", () => {
      openPlanted("Pigeon detective story");
      click("Add to this idea");
      type("#watering-text", "The pigoen did it");
      click("Water");
      const watering = () => root.querySelector<HTMLElement>(".watering-list li")!;

      watering().querySelector<HTMLButtonElement>(".edit-watering")!.click();
      const box = watering().querySelector<HTMLTextAreaElement>("textarea")!;
      expect(box.value).toBe("The pigoen did it");
      box.value = " ";
      watering().querySelector<HTMLButtonElement>('.edit-watering-form button[type="submit"]')!.click();
      expect(watering().querySelector(".edit-watering-form .status")?.textContent).toContain("needs some words");

      box.value = "The pigeon did it";
      watering().querySelector<HTMLButtonElement>('.edit-watering-form button[type="submit"]')!.click();
      expect(watering().querySelector(".entry-text")?.textContent).toBe("The pigeon did it");
      expect(watering().querySelector(".entry-label")?.textContent).toContain("Edited");
      expect(root.querySelector(".page-status")?.textContent).toBe("Watering updated.");
    });

    it("asks before deleting a watering, removes just that one, and Undo brings it back", () => {
      openPlanted("Pigeon detective story");
      for (const note of ["The pigeon did it", "Set it in a train station"]) {
        click("Add to this idea");
        type("#watering-text", note);
        click("Water");
      }
      const notes = () => [...root.querySelectorAll(".watering-list .entry-text")].map((entry) => entry.textContent);
      const firstWatering = () => root.querySelector<HTMLElement>(".watering-list li")!;

      firstWatering().querySelector<HTMLButtonElement>(".delete-watering")!.click();
      expect(firstWatering().querySelector<HTMLElement>(".confirm-delete")!.hidden).toBe(false);
      firstWatering().querySelector<HTMLButtonElement>('[data-action="delete-watering"]')!.click();
      expect(notes()).toEqual(["Set it in a train station"]);
      expect(root.querySelector(".watered-count")?.textContent).toBe("Watered once");
      expect(pageStatus()).toContain("Watering deleted.");

      click("Undo");
      expect(notes()).toEqual(["The pigeon did it", "Set it in a train station"]);
    });
  });

  describe("account tab", () => {
    const signOut = vi.fn<() => Promise<void>>();
    const changePassword = vi.fn<(current: string, next: string) => Promise<void>>();
    const deleteAccount = vi.fn<(password: string) => Promise<void>>();

    function openSignedIn(hash: string): void {
      window.location.hash = hash;
      root = document.createElement("div");
      document.body.replaceChildren(root);
      mountApp(root, window.localStorage, window, fakeShrinkPhoto, fakeAskForSuggestions, fakeSaveFile, {
        email: "sam@example.com",
        onSaved: () => {},
        changePassword,
        signOut,
        deleteAccount,
      });
    }
    const passwordStatus = () => root.querySelector(".password-status")?.textContent;
    function fillPasswords(current: string, next: string, again: string): void {
      type("#current-password", current);
      type("#new-password", next);
      type("#confirm-password", again);
      root.querySelector<HTMLFormElement>(".password-form")!.requestSubmit();
    }

    beforeEach(() => {
      signOut.mockReset();
      changePassword.mockReset();
      deleteAccount.mockReset();
    });

    it("adds a fourth Account tab only when signed in, and moves Sign out off Save & restore", () => {
      openApp();
      expect([...root.querySelectorAll(".view-toggle a")].map((link) => link.textContent)).toEqual([
        "Plant New Ideas",
        "Completed",
        "Doodle",
      ]);
      openSignedIn("#/");
      expect([...root.querySelectorAll(".view-toggle a")].map((link) => link.textContent)).toEqual([
        "Plant New Ideas",
        "Completed",
        "Doodle",
        "Account",
      ]);
      goTo("#/backup");
      expect(root.querySelector(".sign-out-button")).toBeNull();
      goTo("#/account");
      expect(root.querySelector('.view-toggle a[aria-current="page"]')?.textContent).toBe("Account");
      expect(root.querySelector(".account-email")?.textContent).toBe("sam@example.com");
      expect(root.querySelector(".sign-out-button")?.textContent).toBe("Sign out");
      const privacy = [...root.querySelectorAll<HTMLAnchorElement>(".account-page a")].at(-1);
      expect(privacy?.textContent).toBe("Privacy policy");
      expect(privacy?.getAttribute("href")).toBe("privacy.html");
    });

    it("checks the new password before changing it, then says it changed", async () => {
      changePassword.mockResolvedValueOnce();
      openSignedIn("#/account");
      fillPasswords("", "brandnew1", "brandnew1");
      expect(passwordStatus()).toBe("Enter your current password.");
      fillPasswords("secret1", "abc", "abc");
      expect(passwordStatus()).toBe("Choose a new password with at least 6 characters.");
      fillPasswords("secret1", "brandnew1", "brandnew2");
      expect(passwordStatus()).toBe("The new passwords don't match. Type them again.");
      expect(changePassword).not.toHaveBeenCalled();

      fillPasswords("secret1", "brandnew1", "brandnew1");
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(changePassword).toHaveBeenCalledWith("secret1", "brandnew1");
      expect(passwordStatus()).toBe("Password changed. Use your new password next time you sign in.");
      expect(root.querySelector<HTMLInputElement>("#new-password")!.value).toBe("");
    });

    it("explains a wrong current password, and a sign-out that can't finish", async () => {
      changePassword.mockRejectedValueOnce(new Error("Your current password isn't right. Check it and try again."));
      signOut.mockRejectedValueOnce(new Error("Couldn't save your latest changes."));
      openSignedIn("#/account");
      fillPasswords("wrong", "brandnew1", "brandnew1");
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(passwordStatus()).toBe("Your current password isn't right. Check it and try again.");

      click("Sign out");
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(signOut).toHaveBeenCalledTimes(1);
      expect(root.querySelector(".account-status")?.textContent).toBe("Couldn't save your latest changes.");
      expect(root.querySelector<HTMLButtonElement>(".sign-out-button")!.disabled).toBe(false);
    });
    it("keeps Save & restore off the main screens, on the Account tab and in the delete warning, and Close returns to Account", () => {
      openSignedIn("#/");
      expect(root.querySelector(".backup-button")).toBeNull();
      goTo("#/garden");
      expect(root.querySelector(".backup-button")).toBeNull();

      goTo("#/account");
      const cardHeadings = [...root.querySelectorAll(".account-page h2")].map((heading) => heading.textContent);
      expect(cardHeadings.slice(0, 3)).toEqual(["Your account", "Change password", "Save & restore"]);
      expect(root.querySelector(".account-backup")!.compareDocumentPosition(root.querySelector(".sign-out-button")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(root.querySelector('.account-backup a[href="#/backup"]')?.textContent).toBe("Save & restore");

      click("Delete account");
      const saveFirst = root.querySelector<HTMLAnchorElement>('.delete-account-form a[href="#/backup"]');
      expect(saveFirst?.textContent).toBe("Save a copy first");

      goTo("#/backup");
      expect(root.querySelector("h1")?.textContent).toBe("Save & restore");
      expect(root.querySelector(".backup-page .back")?.getAttribute("href")).toBe("#/account");
    });

    it("asks for the password before deleting the account, and explains a wrong one", async () => {
      deleteAccount.mockRejectedValueOnce(new Error("That password isn't right. Check it and try again."));
      deleteAccount.mockResolvedValueOnce();
      openSignedIn("#/account");
      const deleteForm = () => root.querySelector<HTMLFormElement>(".delete-account-form")!;
      const deleteStatus = () => root.querySelector(".delete-account-status")?.textContent;
      expect(deleteForm().hidden).toBe(true);

      click("Delete account");
      expect(deleteForm().hidden).toBe(false);
      expect(deleteForm().textContent).toContain("can't be undone");
      click("Keep my account");
      expect(deleteForm().hidden).toBe(true);

      click("Delete account");
      click("Delete my account");
      expect(deleteStatus()).toBe("Enter your password to delete your account.");
      expect(deleteAccount).not.toHaveBeenCalled();

      type("#delete-account-password", "wrong");
      click("Delete my account");
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(deleteAccount).toHaveBeenCalledWith("wrong");
      expect(deleteStatus()).toBe("That password isn't right. Check it and try again.");

      type("#delete-account-password", "secret1");
      click("Delete my account");
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(deleteAccount).toHaveBeenLastCalledWith("secret1");
    });
  });

  describe("backup", () => {
    const backupStatus = () => root.querySelector(".page-status")?.textContent;

    async function chooseBackupFile(text: string): Promise<void> {
      const input = root.querySelector<HTMLInputElement>('.import-button input[type="file"]')!;
      Object.defineProperty(input, "files", {
        value: [new File([text], "backup.json", { type: "application/json" })],
        configurable: true,
      });
      input.dispatchEvent(new Event("change"));
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    /** Exports this phone's garden and returns the file's text. */
    async function exportBackup(): Promise<string> {
      fakeSaveFile.mockClear();
      goTo("#/backup");
      click("Save a copy");
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(fakeSaveFile).toHaveBeenCalledTimes(1);
      expect(fakeSaveFile.mock.calls[0][0]).toMatch(/^idea-garden-backup-\d{4}-\d{2}-\d{2}\.json$/);
      return fakeSaveFile.mock.calls[0][1];
    }

    it("opens from the Save & restore button in the header when there are no accounts", () => {
      openApp();
      expect(root.querySelector('a.backup-button[href="#/backup"]')?.textContent).toBe("Save & restore");
      goTo("#/backup");
      expect(root.querySelector("h1")?.textContent).toBe("Save & restore");
    });

    it("exports active and completed ideas and the doodle, and imports them on another phone", async () => {
      window.localStorage.setItem(DOODLE_KEY, "data:image/jpeg;base64,c2NyaWJibGU=");
      openApp();
      plantSeed("An active idea");
      plantCompletedSeed("A finished idea");
      const file = await exportBackup();
      expect(backupStatus()).toBe("Saved a copy with 2 ideas and your doodle. Keep it somewhere safe.");

      // A fresh phone with nothing saved.
      window.localStorage.clear();
      window.localStorage.setItem(HELP_SEEN_KEY, "yes");
      openApp("#/backup");
      await chooseBackupFile(file);
      expect(root.querySelector(".confirm-import .confirm-text")?.textContent).toBe(
        "Add 2 ideas and the doodle from this copy?",
      );
      click("Restore");
      expect(backupStatus()).toBe("Restored 2 ideas and the doodle.");
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).ideas as Idea[];
      expect(saved.map((idea) => [idea.text, idea.completedAt !== undefined])).toEqual([
        ["A finished idea", true],
        ["An active idea", false],
      ]);
      expect(window.localStorage.getItem(DOODLE_KEY)).toBe("data:image/jpeg;base64,c2NyaWJibGU=");

      // The same file again adds nothing.
      await chooseBackupFile(file);
      expect(backupStatus()).toBe("Everything in this copy is already here, so there's nothing to restore.");
    });

    it("keeps the doodle already here, and lets an import be canceled", async () => {
      openApp();
      plantSeed("An idea");
      window.localStorage.setItem(DOODLE_KEY, "data:image/jpeg;base64,b2xk");
      const file = await exportBackup();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 3, ideas: [], tags: [] }));
      window.localStorage.setItem(DOODLE_KEY, "data:image/jpeg;base64,bmV3");
      openApp("#/backup");

      await chooseBackupFile(file);
      expect(root.querySelector(".confirm-import .confirm-text")?.textContent).toBe(
        "Add 1 idea from this copy? Your current doodle stays as it is.",
      );
      click("Cancel");
      expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).ideas).toEqual([]);
      expect(root.querySelector<HTMLElement>(".confirm-import")!.hidden).toBe(true);
    });

    it("says so when saving is canceled from the Share sheet", async () => {
      fakeSaveFile.mockResolvedValueOnce("canceled");
      openApp("#/backup");
      click("Save a copy");
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(backupStatus()).toBe("Saving was canceled, so no copy was made.");
    });

    it("explains a file that isn't a backup and imports nothing", async () => {
      openApp("#/backup");
      await chooseBackupFile("just some notes");
      expect(backupStatus()).toContain("isn't a saved copy of your garden");
      expect(root.querySelector<HTMLElement>(".confirm-import")!.hidden).toBe(true);
    });
  });

  describe("search", () => {
    function search(words: string): void {
      const input = root.querySelector<HTMLInputElement>("#search-input")!;
      input.value = words;
      input.dispatchEvent(new Event("input"));
    }
    const results = () =>
      [...root.querySelectorAll(".search-result")].map((result) => ({
        label: result.querySelector(".entry-label")?.textContent,
        text: result.querySelector(".entry-text")?.textContent,
        watering: result.querySelector(".search-watering")?.textContent?.trim(),
      }));

    function plantStoryAndSong(): void {
      openApp();
      plantSeed("Pigeon detective story");
      goTo(root.querySelector<HTMLAnchorElement>(".plot")!.getAttribute("href")!);
      click("Add to this idea");
      type("#watering-text", "Set it in a train station");
      click("Water");
      plantCompletedSeed("A song about a train");
      goTo("#/");
    }

    it("opens from the Search button on Plant New Ideas only, and finds active and completed ideas by their words and waterings", () => {
      plantStoryAndSong();
      expect(root.querySelector('.subtitle-row a.search-button[href="#/search"]')?.textContent).toBe("Search");
      goTo("#/garden");
      expect(root.querySelector(".search-button")).toBeNull();
      goTo("#/doodle");
      expect(root.querySelector(".search-button")).toBeNull();
      goTo("#/search");
      expect(document.activeElement?.id).toBe("search-input");
      expect(root.querySelector<HTMLInputElement>("#search-input")?.placeholder).toBe("Search through your ideas");
      expect(root.querySelector(".search-summary")?.textContent).toBe(
        "Looks through all your ideas, including completed ones, plus their tags and waterings.",
      );

      search("TRAIN");
      expect(root.querySelector(".search-summary")?.textContent).toBe("2 ideas found");
      expect(results()).toEqual([
        { label: "Unsorted · Completed", text: "A song about a train", watering: undefined },
        { label: "Unsorted", text: "Pigeon detective story", watering: "Set it in a train station" },
      ]);
      expect([...root.querySelectorAll(".search-result mark")].map((mark) => mark.textContent)).toEqual([
        "train",
        "train",
      ]);

      search("pigeon song");
      expect(root.querySelector(".search-summary")?.textContent).toBe('No ideas match "pigeon song". Try again.');
      expect(results()).toEqual([]);
    });

    it("finds ideas by their tag and highlights the tag", () => {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: 3,
          tags: [{ name: "Songs", plant: "coneflower" }],
          ideas: [
            { id: "shed", text: "Rain on the bike shed", tag: null, createdAt: 2, waterings: [] },
            { id: "chorus", text: "A chorus about rain", tag: "Songs", createdAt: 1, waterings: [] },
          ],
        }),
      );
      openApp("#/search");

      search("songs");
      expect(results().map((result) => result.text)).toEqual(["A chorus about rain"]);
      expect(root.querySelector(".search-result .entry-label mark")?.textContent).toBe("Songs");

      search("rain");
      expect(results().map((result) => result.text)).toEqual(["Rain on the bike shed", "A chorus about rain"]);
    });

    it("comes back to the same results from an idea, and Close returns to the tab it came from", () => {
      plantStoryAndSong();
      goTo("#/garden");
      goTo("#/search");
      search("station");
      expect(window.location.hash).toBe("#/search?q=station");

      goTo(root.querySelector<HTMLAnchorElement>(".search-result")!.getAttribute("href")!);
      expect(root.querySelector(".original .entry-text")?.textContent).toBe("Pigeon detective story");
      goTo(root.querySelector<HTMLAnchorElement>(".back")!.getAttribute("href")!);
      expect(root.querySelector<HTMLInputElement>("#search-input")?.value).toBe("station");
      expect(results().map((result) => result.text)).toEqual(["Pigeon detective story"]);

      expect(root.querySelector(".sheet-header .back")?.getAttribute("href")).toBe("#/garden");
    });
  });

  describe("suggested next steps", () => {
    const suggestionTexts = () =>
      [...root.querySelectorAll(".suggestion-list .entry-text")].map((suggestion) => suggestion.textContent);
    const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

    beforeEach(() => {
      fakeAskForSuggestions.mockReset();
    });

    function openPlantedIdea(): void {
      openApp();
      plantSeed("Pigeon detective story");
      goTo(root.querySelector<HTMLAnchorElement>(".plot")!.getAttribute("href")!);
    }

    it("shows suggestions for the idea and its waterings, and saves one as a watering", async () => {
      fakeAskForSuggestions.mockResolvedValue(["Name the pigeon", "Sketch the crime scene", "Write the first line", "Pick a villain", "Tell a friend"]);
      openPlantedIdea();
      click("Add to this idea");
      type("#watering-text", "The pigeon did it");
      click("Water");

      click("Suggest next steps");
      await settle();
      expect(fakeAskForSuggestions.mock.calls[0][0].text).toBe("Pigeon detective story");
      expect(fakeAskForSuggestions.mock.calls[0][0].waterings.map((watering) => watering.text)).toEqual(["The pigeon did it"]);
      expect(suggestionTexts()).toHaveLength(5);

      vi.mocked(tapForWatering).mockClear();
      click("Save");
      expect(tapForWatering).toHaveBeenCalledTimes(1);
      expect(root.querySelector(".watered-count")?.textContent).toBe("Watered twice");
      expect([...root.querySelectorAll(".watering-list .entry-text")].at(-1)?.textContent).toBe("Name the pigeon");
      // The rest stay on the page to save or ignore, but suggestions aren't kept after the app closes.
      expect(suggestionTexts()).toEqual(["Sketch the crime scene", "Write the first line", "Pick a villain", "Tell a friend"]);
    });

    it("says it's working, then explains a failure and lets you try again", async () => {
      fakeAskForSuggestions.mockRejectedValueOnce(new Error("The free limit is used up for now. Try again later."));
      fakeAskForSuggestions.mockResolvedValueOnce(["One", "Two", "Three", "Four", "Five"]);
      openPlantedIdea();
      const button = [...root.querySelectorAll("button")].find((candidate) => candidate.textContent === "Suggest next steps")!;

      click("Suggest next steps");
      expect(button.disabled).toBe(true);
      expect(root.querySelector(".suggestion-status")?.textContent).toContain("Thinking");
      await settle();
      expect(root.querySelector(".suggestion-status")?.textContent).toBe("The free limit is used up for now. Try again later.");
      expect(button.disabled).toBe(false);

      click("Suggest next steps");
      await settle();
      expect(root.querySelector(".suggestion-status")?.textContent).toBe("");
      expect(suggestionTexts()).toHaveLength(5);
    });

    it("tells you the idea goes to Google before you ask", () => {
      openPlantedIdea();
      expect(root.querySelector(".suggestions .hint")?.textContent).toContain("Google");
    });
  });

  it("puts the tag and its change button together, with the watering count below them", () => {
    openApp();
    plantSeed("Pigeon detective story");
    goTo(root.querySelector<HTMLAnchorElement>(".plot")!.getAttribute("href")!);
    const tagLine = root.querySelector(".idea-summary .tag-line")!;
    expect(tagLine.querySelector(".idea-tag")).not.toBeNull();
    expect(tagLine.querySelector(".change-tag")).not.toBeNull();
    expect(tagLine.nextElementSibling?.className).toBe("watered-count");
    expect(tagLine.nextElementSibling?.textContent).toBe("Not watered yet");
  });

  describe("completing ideas", () => {
    const plotTexts = () => [...root.querySelectorAll(".plot-text")].map((plot) => plot.textContent);
    const gardenIdeas = () => [...root.querySelectorAll(".scene-plant")].map((plant) => plant.getAttribute("aria-label"));

    it("moves a completed idea from Plant New Ideas to Completed, and back again", () => {
      openApp();
      plantSeed("Finish the mural");
      plantSeed("Write a song");
      expect(plotTexts()).toEqual(["Write a song", "Finish the mural"]);
      goTo("#/garden");
      expect(gardenIdeas()).toEqual([]);
      expect(root.querySelector(".scene-empty")?.textContent).toContain("Mark an idea as complete");

      goTo("#/");
      const mural = [...root.querySelectorAll<HTMLAnchorElement>(".plot")].find((plot) => plot.textContent?.includes("Finish the mural"))!;
      const muralHash = mural.getAttribute("href")!;
      click("Mark Finish the mural as complete");
      expect(root.querySelector(".page-status")?.textContent).toContain("Completed");
      expect(plotTexts()).toEqual(["Write a song"]);
      expect(root.querySelector(".subtitle")?.textContent).toBe("1 idea growing");
      goTo("#/garden");
      expect(gardenIdeas()).toEqual(["Finish the mural"]);
      expect(root.querySelector(".subtitle")?.textContent).toBe("1 idea completed");

      // Still there after the app is closed and opened again.
      openApp("#/garden");
      expect(gardenIdeas()).toEqual(["Finish the mural"]);

      goTo(muralHash);
      click("Move back to active");
      goTo("#/");
      expect(plotTexts()).toContain("Finish the mural");
      goTo("#/garden");
      expect(gardenIdeas()).toEqual([]);
    });

    it("sorts completed ideas into labeled boxes by tag", () => {
      openApp("#/plant");
      click("+ New tag");
      type("#new-tag-name", "Songs");
      click("Add tag");
      type("#idea-text", "A song about the quad");
      click("Plant idea");
      click("Mark A song about the quad as complete");
      goTo("#/garden");
      expect([...root.querySelectorAll(".bed-label")].map((label) => label.textContent)).toEqual(["Songs"]);
    });

    it("lets you undo right after tapping the check mark", () => {
      openApp();
      plantSeed("Write a song");
      click("Mark Write a song as complete");
      expect(plotTexts()).toEqual([]);

      click("Undo");
      expect(plotTexts()).toEqual(["Write a song"]);
      expect(root.querySelector(".page-status")?.textContent).toContain("Moved back");
      expect([...root.querySelectorAll("button")].some((button) => button.textContent === "Undo")).toBe(false);
      goTo("#/garden");
      expect(gardenIdeas()).toEqual([]);
    });

    it("shows the completed date on a Completed card, with waterings only if there are any", () => {
      openApp();
      plantCompletedSeed("Finish the mural");
      goTo("#/garden");
      root.querySelector<HTMLButtonElement>(".scene-plant")!.click();
      const today = formatDate(Date.now());
      expect(root.querySelector(".card-meta")?.textContent).toBe(`Completed ${today}`);

      // Watered before it was completed: move it back, water it, and complete it again.
      goTo(root.querySelector<HTMLAnchorElement>(".card-open")!.getAttribute("href")!);
      click("Move back to active");
      click("Add to this idea");
      type("#watering-text", "Primed the wall");
      click("Water");
      goTo("#/");
      click("Mark Finish the mural as complete");
      goTo("#/garden");
      root.querySelector<HTMLButtonElement>(".scene-plant")!.click();
      expect(root.querySelector(".card-meta")?.textContent).toBe(`Completed ${today} · Watered once`);
    });

    it("points a tag whose ideas are all complete to Completed, but keeps the old line for unused tags", () => {
      openApp("#/plant");
      for (const name of ["Songs", "Poems"]) {
        click("+ New tag");
        type("#new-tag-name", name);
        click("Add tag");
      }
      click("Songs");
      type("#idea-text", "A song for my roommate");
      click("Plant idea");
      click("Mark A song for my roommate as complete");
      const emptyLine = (tag: string) =>
        [...root.querySelectorAll(".bed")].find((bed) => bed.querySelector("h2")?.textContent?.startsWith(tag))?.querySelector(".empty-bed");
      expect(emptyLine("Songs")?.textContent).toBe("See these ideas on Completed.");
      expect(emptyLine("Songs")?.querySelector("a")?.getAttribute("href")).toBe("#/garden");
      expect(emptyLine("Poems")?.textContent).toBe("Nothing planted here yet.");
    });

    it("says there are no active ideas once everything is complete", () => {
      openApp();
      plantCompletedSeed("Finish the mural");
      expect(root.querySelector(".empty-garden p")?.textContent).toBe("No active ideas right now. Tap Plant a new idea to start one.");
      expect(root.querySelector(".subtitle")?.textContent).toBe("0 ideas growing");
    });

    it("draws every plant fully grown on Completed, while its card on Plant New Ideas shows its real growth", () => {
      openApp();
      plantSeed("Write a song");
      expect(root.querySelectorAll(".plot .floret")).toHaveLength(0);
      click("Mark Write a song as complete");
      goTo("#/garden");
      expect(root.querySelectorAll(".scene-plant .floret")).toHaveLength(FULL_GROWTH_WATERINGS);
    });

    it("shares a box's plants evenly across its rows, so no plant is left alone in a wide box", () => {
      openApp();
      for (const text of ["One", "Two", "Three", "Four"]) {
        plantCompletedSeed(text);
      }
      goTo("#/garden");
      expect(root.querySelector<HTMLElement>(".scene-bed")?.style.getPropertyValue("--plants-per-row")).toBe("2");
    });

    it("only offers moving back on an idea's page, and only for completed ideas", () => {
      openApp();
      plantSeed("Write a song");
      const ideaHash = root.querySelector<HTMLAnchorElement>(".plot")!.getAttribute("href")!;
      goTo(ideaHash);
      expect(root.querySelector(".reopen-button")).toBeNull();
      goTo("#/");
      click("Mark Write a song as complete");
      goTo(ideaHash);
      expect(root.querySelector(".reopen-button")?.textContent).toBe("Move back to active");
    });

    it("swaps Add to this idea and suggestions for Move back to active on a completed idea, and back again", () => {
      openApp();
      plantCompletedSeed("Write a song");
      goTo(`#/idea/${JSON.parse(window.localStorage.getItem(STORAGE_KEY)!).ideas[0].id}`);
      expect(root.querySelector(".water-button")).toBeNull();
      expect(root.querySelector(".suggestions")).toBeNull();
      expect(root.querySelector(".watering-empty")?.textContent).toBe("This idea is complete. Move it back to active to add to it.");
      expect(root.querySelector(".plant-button")?.textContent).toBe("Move back to active");

      click("Move back to active");
      expect(root.querySelector(".reopen-button")).toBeNull();
      expect(root.querySelector(".water-button")?.textContent?.trim()).toBe("Add to this idea");
      expect(root.querySelector(".suggest-button")).not.toBeNull();
      expect(root.querySelector(".page-status")?.textContent).toBe("Moved back to your active ideas.");
    });

    it("calls the second screen Completed", () => {
      openApp();
      const links = [...root.querySelectorAll(".view-toggle a")].map((link) => link.textContent);
      expect(links).toEqual(["Plant New Ideas", "Completed", "Doodle"]);
    });
  });

  it("classifies an unsorted idea later from its page", () => {
    openApp();
    plantSeed("Pigeon detective story");
    goTo(root.querySelector<HTMLAnchorElement>(".plot")!.getAttribute("href")!);
    click("Add a tag");
    click("+ New tag");
    type("#new-tag-name", "Stories");
    click("Common violet");
    click("Add tag");
    click("Save tag");

    expect(root.querySelector(".idea-tag")?.textContent).toBe("Stories");
    expect(root.querySelector(".original .entry-text")?.textContent).toBe("Pigeon detective story");
    goTo("#/");
    expect(root.querySelector(".bed h2")?.textContent).toBe("Stories Common violet");
  });

  it("renames a tag with the pen button, refusing a name that's already taken", () => {
    openApp();
    goTo("#/plant");
    click("+ New tag");
    type("#new-tag-name", "Poems");
    click("Add tag");
    click("+ New tag");
    type("#new-tag-name", "Games");
    click("Add tag");
    click("Poems");
    type("#idea-text", "A poem about the quad at night");
    click("Plant idea");

    root.querySelector<HTMLButtonElement>('[aria-label="Edit tag Poems"]')!.click();
    type("#edit-tag-name", "games");
    click("Save");
    expect(root.querySelector(".tag-editor .status")?.textContent).toBe("This tag already exists.");

    type("#edit-tag-name", "Night poems");
    click("Save");
    expect(root.querySelector(".tag-editor")).toBeNull();
    expect(root.querySelector(".bed h2")?.textContent).toBe("Night poems Purple coneflower");
    expect(root.querySelector(".bed .plot-text")?.textContent).toBe("A poem about the quad at night");
    expect(root.querySelectorAll(".bed")[1].querySelector(".empty-bed")?.textContent).toBe("Nothing planted here yet.");
    expect(root.querySelector(".page-status")?.textContent).toBe("Renamed to Night poems.");
  });

  it("deletes a tag after confirming, moving its ideas to Unsorted", () => {
    openApp();
    goTo("#/plant");
    click("+ New tag");
    type("#new-tag-name", "Poems");
    click("Add tag");
    type("#idea-text", "A poem about the quad at night");
    click("Plant idea");

    root.querySelector<HTMLButtonElement>('[aria-label="Edit tag Poems"]')!.click();
    click("Delete tag");
    expect(root.querySelector(".confirm-text")?.textContent).toContain('Delete "Poems"? Its idea will move to Unsorted');
    click("Keep tag");
    click("Delete tag");
    click("Delete");

    expect(root.querySelector(".bed h2")?.textContent).toBe("Unsorted Wildflower");
    expect(root.querySelector(".plot-text")?.textContent).toBe("A poem about the quad at night");
    expect(root.querySelector('[aria-label="Edit tag Poems"]')).toBeNull();
    expect(root.querySelector(".page-status")?.textContent).toBe("Deleted Poems. Its ideas moved to Unsorted.");
  });

  it("says the tag already exists when making a duplicate, and keeps the form open", () => {
    openApp("#/plant");
    click("+ New tag");
    type("#new-tag-name", "Poems");
    click("Add tag");
    click("+ New tag");
    type("#new-tag-name", "poems");
    click("Add tag");

    expect(root.querySelector("#new-tag-error")?.textContent).toBe("This tag already exists.");
    expect(root.querySelector<HTMLElement>(".new-tag")?.hidden).toBe(false);
    expect([...root.querySelectorAll(".tag-row .chip")].map((chip) => chip.textContent?.trim())).toEqual(["Poems", "+ New tag"]);

    root.querySelector("#new-tag-name")!.dispatchEvent(new Event("input"));
    expect(root.querySelector("#new-tag-error")?.textContent).toBe("");
  });

  it("has no pen button on the Unsorted bed", () => {
    openApp();
    plantSeed("Just a thought");
    expect(root.querySelector(".bed .icon-button")).toBeNull();
  });

  it("flips to dark mode with the sun/moon switch, keeps it on refresh, and matches the phone after reopening", () => {
    openApp();
    const darkSwitch = () => root.querySelector<HTMLButtonElement>('.theme-switch[aria-label="Dark mode"]')!;
    expect(darkSwitch().getAttribute("aria-checked")).toBe("false");
    darkSwitch().click();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(darkSwitch().getAttribute("aria-checked")).toBe("true");

    goTo("#/garden");
    expect(darkSwitch().getAttribute("aria-checked")).toBe("true");

    // A refresh starts the app again in the same visit.
    openApp();
    expect(document.documentElement.dataset.theme).toBe("dark");

    // Closing the app ends the visit, which clears session storage.
    window.sessionStorage.clear();
    openApp();
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("switches between Plant New Ideas and Completed", () => {
    openApp();
    const current = () => root.querySelector('.view-toggle [aria-current="page"]')?.textContent;
    expect(current()).toBe("Plant New Ideas");
    goTo(root.querySelector<HTMLAnchorElement>(".view-toggle a:not([aria-current])")!.getAttribute("href")!);
    expect(current()).toBe("Completed");
    expect(root.querySelector(".scene-empty")?.textContent).toContain("Finished ideas grow here");
  });

  it("shows only plants in the garden picture until one is tapped, then shows its card", () => {
    openApp();
    plantCompletedSeed("Pigeon detective story");
    plantCompletedSeed("A poem about the quad at night");
    goTo("#/garden");

    const scene = root.querySelector<HTMLElement>(".garden-scene")!;
    const card = root.querySelector<HTMLElement>(".idea-card")!;
    expect(scene.querySelectorAll(".scene-plant")).toHaveLength(2);
    expect(card.hidden).toBe(true);
    // The only words are the weather description, which is hidden on screen and read only by screen readers.
    const visibleText = [...scene.querySelectorAll("p")].filter((paragraph) => !paragraph.classList.contains("visually-hidden"));
    expect(visibleText).toHaveLength(0);
    expect(scene.querySelector(".visually-hidden")?.textContent).toMatch(/^(Sunny|Partly cloudy|Overcast|Light rain) /);

    const pigeon = root.querySelector<HTMLButtonElement>('.scene-plant[aria-label="Pigeon detective story"]')!;
    pigeon.click();
    expect(card.hidden).toBe(false);
    expect(card.querySelector(".card-text")?.textContent).toBe("Pigeon detective story");
    expect(card.querySelector(".card-tag")?.textContent).toBe("Unsorted");
    expect(card.querySelector(".card-plant")?.textContent).toBe("Wildflower");
    expect(pigeon.getAttribute("aria-expanded")).toBe("true");

    pigeon.click();
    expect(card.hidden).toBe(true);
  });

  it("keeps a hovered plant's card open when the plant is then clicked", () => {
    openApp();
    plantCompletedSeed("Pigeon detective story");
    goTo("#/garden");
    const plant = root.querySelector<HTMLButtonElement>(".scene-plant")!;
    const card = root.querySelector<HTMLElement>(".idea-card")!;
    const backdrop = root.querySelector<HTMLElement>(".card-backdrop")!;

    // jsdom has no PointerEvent, so build a mouse "pointerover" by hand.
    const hover = new MouseEvent("pointerover", { bubbles: true });
    Object.defineProperty(hover, "pointerType", { value: "mouse" });
    plant.dispatchEvent(hover);
    expect(card.hidden).toBe(false);
    expect(card.classList.contains("preview")).toBe(true);
    expect(backdrop.hidden).toBe(true);

    plant.click();
    expect(card.hidden).toBe(false);
    expect(card.classList.contains("preview")).toBe(false);
    expect(backdrop.hidden).toBe(false);

    click("Close");
    expect(card.hidden).toBe(true);
    expect(backdrop.hidden).toBe(true);
  });

  it("frames the garden with willows and tall grass that stops below the plants", () => {
    openApp();
    plantCompletedSeed("Pigeon detective story");
    goTo("#/garden");
    const sky = root.querySelector(".sky")!;
    const ground = root.querySelector(".ground")!;
    expect(sky.querySelectorAll(".willow-left, .willow-right")).toHaveLength(2);
    const grass = ground.querySelector(".meadow-grass")!;
    expect(grass.querySelectorAll("i").length).toBeGreaterThan(0);
    // None of the scenery is read out or tappable as an idea.
    expect(root.querySelectorAll('.willow[aria-hidden="true"], .meadow-grass[aria-hidden="true"]')).toHaveLength(3);
    expect(root.querySelectorAll(".scene-plant")).toHaveLength(1);
  });

  it("labels each planter box with its tag, and Unsorted for ideas with no tag", () => {
    openApp();
    plantCompletedSeed("Pigeon detective story");
    goTo("#/plant");
    click("+ New tag");
    type("#new-tag-name", "Poems");
    click("Add tag");
    type("#idea-text", "A poem about the quad at night");
    click("Plant idea");
    click("Mark A poem about the quad at night as complete");
    goTo("#/garden");
    const labels = [...root.querySelectorAll(".scene-bed .bed-label")].map((label) => label.textContent);
    expect(labels).toEqual(["Unsorted", "Poems"]);
  });

  it("shows the weather and time of day named in the garden link", () => {
    openApp("#/garden?weather=rain&time=night");
    const scene = root.querySelector<HTMLElement>(".garden-scene")!;
    expect(scene.dataset.weather).toBe("rain");
    expect(scene.dataset.time).toBe("night");
    expect(scene.querySelector(".visually-hidden")?.textContent).toBe("Light rain at night");
    expect(root.querySelector('.view-toggle [aria-current="page"]')?.textContent).toBe("Completed");
  });

  it("opens an idea from its card and comes back to the garden picture", () => {
    openApp();
    plantCompletedSeed("Pigeon detective story");
    goTo("#/garden");
    root.querySelector<HTMLButtonElement>(".scene-plant")!.click();
    goTo(root.querySelector<HTMLAnchorElement>(".card-open")!.getAttribute("href")!);

    expect(root.querySelector(".original .entry-text")?.textContent).toBe("Pigeon detective story");
    expect(root.querySelector(".back")?.getAttribute("href")).toBe("#/garden");
  });

  describe("ideas that need water", () => {
    const sixDaysAgo = Date.now() - 6 * 24 * 60 * 60 * 1000;

    function saveOldIdea(): void {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          version: 3,
          tags: [{ name: "Poems", plant: "coneflower" }],
          ideas: [
            { id: "old", text: "Poem about the quad", tag: "Poems", createdAt: sixDaysAgo, waterings: [] },
            { id: "new", text: "Fresh idea", tag: null, createdAt: Date.now(), waterings: [] },
          ],
        }),
      );
    }

    it("shows a banner listing ideas not added to in 5+ days, and hides it for good when dismissed", () => {
      saveOldIdea();
      openApp();
      const banner = root.querySelector<HTMLElement>(".reminder-banner")!;
      expect(banner.hidden).toBe(false);
      expect(banner.querySelector("strong")?.textContent).toBe("1 idea needs water.");
      click("Show it");
      expect([...banner.querySelectorAll(".reminder-list a")].map((link) => link.textContent)).toEqual([
        "Poem about the quad",
      ]);

      click("Dismiss");
      expect(banner.hidden).toBe(true);
      openApp();
      expect(root.querySelector<HTMLElement>(".reminder-banner")?.hidden).toBe(true);
    });

    it("wilts a thirsty idea's card on Plant New Ideas until it's watered", () => {
      saveOldIdea();
      openApp();
      const card = () => root.querySelector<HTMLAnchorElement>('.plot[href="#/idea/old"]')!;
      expect(card().classList.contains("thirsty")).toBe(true);
      expect(card().querySelector(".plot-meta")?.textContent).toContain("Needs water");
      expect(card().querySelector(".plot-date")?.textContent).toBe(`Planted ${formatDate(sixDaysAgo)}`);
      expect(root.querySelector('.plot[href="#/idea/new"]')?.classList.contains("thirsty")).toBe(false);

      goTo("#/idea/old");
      click("Add to this idea");
      type("#watering-text", "A new stanza");
      click("Water");
      goTo("#/");
      expect(card().classList.contains("thirsty")).toBe(false);
      expect(card().querySelectorAll(".coneflower-head")).toHaveLength(1);
    });

    it("droops a thirsty idea's plant on its page until it's watered, and never once it's complete", () => {
      saveOldIdea();
      openApp("#/idea/old");
      expect(root.querySelector(".plant-stage")?.classList.contains("thirsty")).toBe(true);
      click("Add to this idea");
      type("#watering-text", "A new stanza");
      click("Water");
      expect(root.querySelector(".plant-stage")?.classList.contains("thirsty")).toBe(false);

      saveOldIdea();
      openApp();
      click("Mark Poem about the quad as complete");
      goTo("#/idea/old");
      expect(root.querySelector(".plant-stage")?.classList.contains("thirsty")).toBe(false);
      goTo("#/");
      expect(root.querySelector(".reminder-banner")?.textContent ?? "").not.toContain("Poem about the quad");
    });
  });

  it("explains the problem instead of planting an empty idea", () => {
    openApp("#/plant");
    click("Plant idea");
    expect(root.querySelector(".page-status")?.textContent).toBe("Type an idea before planting.");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
  });

  it("pauses planting rather than overwriting unreadable saved data", () => {
    window.localStorage.setItem(STORAGE_KEY, "not json");
    openApp();
    expect(root.querySelector(".plant-button")).toBeNull();
    expect(root.querySelector(".page-status")?.textContent).toContain("paused");
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe("not json");
  });
});
