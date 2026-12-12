import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WRONG_PASSWORD_MESSAGE, type AccountService, type SavedGarden } from "./account";
import type { AccountSession } from "./app";
import { DOODLE_KEY } from "./doodlePad";
import { addIdea, emptyJournal, loadJournal, saveJournal, STORAGE_KEY } from "./ideaStore";
import { SYNCED_ACCOUNT_KEY, startWithAccount } from "./signIn";

/** Stands in for Supabase: accounts and saved gardens kept in memory. */
class FakeAccount implements AccountService {
  users = new Map<string, { password: string; id: string }>();
  gardens = new Map<string, SavedGarden>();
  signedIn: { email: string; id: string } | null = null;
  failSaves = false;
  saves = 0;
  resetEmails: string[] = [];
  opened: "reset" | "expired" | null = null;

  async currentEmail() {
    return this.signedIn?.email ?? null;
  }
  async currentUserId() {
    return this.signedIn?.id ?? null;
  }
  async createAccount(email: string, password: string) {
    if (this.users.has(email)) {
      throw { code: "user_already_exists" };
    }
    const id = `user-${this.users.size + 1}`;
    this.users.set(email, { password, id });
    this.signedIn = { email, id };
  }
  async signIn(email: string, password: string) {
    const user = this.users.get(email);
    if (user === undefined || user.password !== password) {
      throw { code: "invalid_credentials" };
    }
    this.signedIn = { email, id: user.id };
  }
  async signOut() {
    this.signedIn = null;
  }
  async sendPasswordReset(email: string) {
    this.resetEmails.push(email);
  }
  openedFrom() {
    return this.opened;
  }
  async setNewPassword(newPassword: string) {
    this.users.get(this.signedIn!.email)!.password = newPassword;
  }
  async changePassword(currentPassword: string, newPassword: string) {
    const user = this.signedIn === null ? undefined : this.users.get(this.signedIn.email);
    if (user === undefined || user.password !== currentPassword) {
      throw new Error("Your current password isn't right. Check it and try again.");
    }
    user.password = newPassword;
  }
  async deleteAccount(password: string) {
    const user = this.signedIn === null ? undefined : this.users.get(this.signedIn.email);
    if (user === undefined || user.password !== password) {
      throw new Error(WRONG_PASSWORD_MESSAGE);
    }
    this.users.delete(this.signedIn!.email);
    this.gardens.delete(user.id);
    this.signedIn = null;
  }
  async loadGarden() {
    return this.signedIn === null ? null : (this.gardens.get(this.signedIn.id) ?? null);
  }
  async saveGarden(garden: SavedGarden) {
    if (this.failSaves || this.signedIn === null) {
      throw new Error("offline");
    }
    this.saves++;
    this.gardens.set(this.signedIn.id, structuredClone(garden));
  }
}

let root: HTMLElement;
let account: FakeAccount;
let session: AccountSession | undefined;
const reload = vi.fn();
const fakeWindow = { document, location: { hash: "#/", reload } } as unknown as Window;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function ideaTexts(): string[] {
  return loadJournal(window.localStorage).ideas.map((idea) => idea.text);
}

function plantOnThisPhone(text: string): void {
  saveJournal(window.localStorage, addIdea(loadJournal(window.localStorage), text, null).journal);
}

async function open(): Promise<void> {
  session = undefined;
  root = document.createElement("div");
  document.body.replaceChildren(root);
  await startWithAccount(root, window.localStorage, account, (started) => (session = started), fakeWindow);
}

async function submit(mode: "Create account" | "Sign in", email: string, password: string): Promise<void> {
  if (root.querySelector(".sign-in-submit")?.textContent !== mode) {
    root.querySelector<HTMLButtonElement>(".sign-in-switch-button")!.click();
  }
  root.querySelector<HTMLInputElement>("#sign-in-email")!.value = email;
  root.querySelector<HTMLInputElement>("#sign-in-password")!.value = password;
  root.querySelector<HTMLFormElement>(".sign-in-form")!.requestSubmit();
  for (let i = 0; i < 5; i++) {
    await settle();
  }
}

const status = () => root.querySelector(".sign-in-status")?.textContent;

/** Answers "Bring this device's ideas?" and waits for the garden to open. */
async function answer(choice: "add" | "leave"): Promise<void> {
  root.querySelector<HTMLButtonElement>(choice === "add" ? ".sign-in-add" : ".sign-in-leave")!.click();
  for (let i = 0; i < 5; i++) {
    await settle();
  }
}

describe("signing in", () => {
  beforeEach(() => {
    window.localStorage.clear();
    account = new FakeAccount();
    reload.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks a new person to create an account first, and checks the email and password", async () => {
    await open();
    expect(session).toBeUndefined();
    expect(root.querySelector(".sign-in-heading")?.textContent).toBe("Create your account");

    await submit("Create account", "not an email", "secret1");
    expect(status()).toBe("Enter your email address.");
    await submit("Create account", "sam@example.com", "123");
    expect(status()).toBe("Choose a password with at least 6 characters.");
    expect(account.users.size).toBe(0);
  });

  it("creates an account and, when asked, adds this phone's ideas to it", async () => {
    plantOnThisPhone("An idea from before accounts");
    window.localStorage.setItem(DOODLE_KEY, "data:image/jpeg;base64,ZG9vZGxl");
    await open();
    await submit("Create account", "sam@example.com", "secret1");

    expect(session).toBeUndefined();
    expect(root.querySelector(".sign-in-merge")?.textContent).toContain("This device has 1 idea that isn't in your account.");
    await answer("add");
    expect(session?.email).toBe("sam@example.com");
    const saved = account.gardens.get("user-1")!;
    expect(saved.journal.ideas.map((idea) => idea.text)).toEqual(["An idea from before accounts"]);
    expect(saved.doodle).toBe("data:image/jpeg;base64,ZG9vZGxl");
    expect(window.localStorage.getItem(SYNCED_ACCOUNT_KEY)).toBe("user-1");
  });

  it("explains a wrong password and stays on the sign-in screen", async () => {
    account.users.set("sam@example.com", { password: "secret1", id: "user-1" });
    await open();
    await submit("Sign in", "sam@example.com", "wrong-password");
    expect(status()).toBe("That email and password don't match. Check them and try again.");
    expect(session).toBeUndefined();
  });

  it("shows the account's ideas on a new phone, adding any ideas that phone already had", async () => {
    account.users.set("sam@example.com", { password: "secret1", id: "user-1" });
    account.gardens.set("user-1", { journal: addIdea(emptyJournal(), "Planted on my phone", null, 1).journal, doodle: null });
    plantOnThisPhone("Written on the laptop before signing in");

    await open();
    await submit("Sign in", "sam@example.com", "secret1");
    await answer("add");
    expect(ideaTexts().sort()).toEqual(["Planted on my phone", "Written on the laptop before signing in"]);
    expect(account.gardens.get("user-1")!.journal.ideas).toHaveLength(2);
  });

  it("can leave a device's ideas off, showing only the account's ideas and saving nothing", async () => {
    account.users.set("sam@example.com", { password: "secret1", id: "user-1" });
    account.gardens.set("user-1", { journal: addIdea(emptyJournal(), "Planted on my phone", null, 1).journal, doodle: null });
    plantOnThisPhone("Old test idea on the laptop");
    plantOnThisPhone("Another old test idea");

    await open();
    await submit("Sign in", "sam@example.com", "secret1");
    expect(root.querySelector(".sign-in-merge")?.textContent).toContain("This device has 2 ideas that aren't in your account.");
    expect(root.querySelector(".sign-in-merge")?.textContent).toContain("Leaving them off removes them from this device");
    await answer("leave");
    expect(session?.email).toBe("sam@example.com");
    expect(ideaTexts()).toEqual(["Planted on my phone"]);
    expect(account.gardens.get("user-1")!.journal.ideas.map((idea) => idea.text)).toEqual(["Planted on my phone"]);
    expect(account.saves).toBe(0);
  });

  it("doesn't ask when the device has nothing the account lacks", async () => {
    await open();
    await submit("Create account", "sam@example.com", "secret1");
    expect(root.querySelector(".sign-in-merge")).toBeNull();
    expect(session?.email).toBe("sam@example.com");
  });

  it("stays signed in, trusting the account's copy once this phone has synced", async () => {
    account.signedIn = { email: "sam@example.com", id: "user-1" };
    account.gardens.set("user-1", { journal: addIdea(emptyJournal(), "Latest from my other phone", null).journal, doodle: null });
    window.localStorage.setItem(SYNCED_ACCOUNT_KEY, "user-1");
    plantOnThisPhone("An old copy on this phone");

    await open();
    expect(root.querySelector(".sign-in-form")).toBeNull();
    expect(session?.email).toBe("sam@example.com");
    expect(ideaTexts()).toEqual(["Latest from my other phone"]);
    expect(account.saves).toBe(0);
  });

  it("still opens the phone's copy when the account can't be reached", async () => {
    account.signedIn = { email: "sam@example.com", id: "user-1" };
    account.loadGarden = async () => {
      throw new Error("offline");
    };
    window.localStorage.setItem(SYNCED_ACCOUNT_KEY, "user-1");
    plantOnThisPhone("Saved on this phone");
    await open();
    expect(session?.email).toBe("sam@example.com");
    expect(ideaTexts()).toEqual(["Saved on this phone"]);
  });

  it("saves changes to the account shortly after they're made", async () => {
    await open();
    await submit("Create account", "sam@example.com", "secret1");
    vi.useFakeTimers();
    plantOnThisPhone("A brand-new idea");
    session!.onSaved();
    // A brand-new account has nothing saved until its first change goes up.
    expect(account.gardens.get("user-1")).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1000);
    expect(account.gardens.get("user-1")!.journal.ideas.map((idea) => idea.text)).toEqual(["A brand-new idea"]);
  });

  it("signs out after saving, clearing this phone so the next person sees nothing", async () => {
    await open();
    await submit("Create account", "sam@example.com", "secret1");
    plantOnThisPhone("Keep this safe");
    await session!.signOut();
    expect(account.gardens.get("user-1")!.journal.ideas.map((idea) => idea.text)).toEqual(["Keep this safe"]);
    expect(account.signedIn).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(SYNCED_ACCOUNT_KEY)).toBeNull();
    expect(reload).toHaveBeenCalled();
  });

  it("sends a reset link from Forgot password, without saying whether the email has an account", async () => {
    await open();
    root.querySelector<HTMLButtonElement>(".sign-in-switch-button")!.click();
    expect(root.querySelector<HTMLElement>(".sign-in-forgot")!.hidden).toBe(false);
    root.querySelector<HTMLButtonElement>(".sign-in-forgot")!.click();
    expect(root.querySelector(".sign-in-heading")?.textContent).toBe("Reset your password");
    expect(root.querySelector<HTMLElement>("#sign-in-password")!.hidden).toBe(true);

    root.querySelector<HTMLInputElement>("#sign-in-email")!.value = "sam@example.com";
    root.querySelector<HTMLFormElement>(".sign-in-form")!.requestSubmit();
    await settle();
    expect(account.resetEmails).toEqual(["sam@example.com"]);
    expect(status()).toContain("If there's an account for that email, a reset link is on its way.");

    root.querySelector<HTMLButtonElement>(".sign-in-switch-button")!.click();
    expect(root.querySelector(".sign-in-heading")?.textContent).toBe("Sign in");
  });

  it("opens a reset link to Choose a new password, then the garden, and the new password works", async () => {
    account.users.set("sam@example.com", { password: "forgotten1", id: "user-1" });
    account.signedIn = { email: "sam@example.com", id: "user-1" };
    window.localStorage.setItem(SYNCED_ACCOUNT_KEY, "user-1");
    account.opened = "reset";
    const opening = open();
    await settle();
    expect(root.querySelector(".sign-in-heading")?.textContent).toBe("Choose a new password");
    expect(session).toBeUndefined();

    const form = root.querySelector<HTMLFormElement>(".new-password-form")!;
    root.querySelector<HTMLInputElement>("#new-password")!.value = "fresh-start1";
    root.querySelector<HTMLInputElement>("#confirm-password")!.value = "fresh-start2";
    form.requestSubmit();
    expect(status()).toBe("The passwords don't match. Type them again.");
    root.querySelector<HTMLInputElement>("#confirm-password")!.value = "fresh-start1";
    form.requestSubmit();
    await opening;
    expect(session?.email).toBe("sam@example.com");

    await account.signOut();
    await expect(account.signIn("sam@example.com", "forgotten1")).rejects.toBeDefined();
    await account.signIn("sam@example.com", "fresh-start1");
    expect(account.signedIn?.email).toBe("sam@example.com");
  });

  it("explains a reset link that has expired", async () => {
    account.opened = "expired";
    await open();
    expect(root.querySelector(".sign-in-heading")?.textContent).toBe("Reset your password");
    expect(status()).toBe("That reset link has expired or was already used. Request a new one below.");
  });

  it("changes the password only with the right current password", async () => {
    await open();
    await submit("Create account", "sam@example.com", "secret1");
    await expect(session!.changePassword("wrong-one", "brandnew1")).rejects.toThrow("current password isn't right");
    await session!.changePassword("secret1", "brandnew1");
    expect(account.users.get("sam@example.com")?.password).toBe("brandnew1");
  });

  it("deletes the account only with the right password, then clears this phone, and the old account no longer works", async () => {
    await open();
    await submit("Create account", "sam@example.com", "secret1");
    plantOnThisPhone("A test idea");
    await session!.signOut();
    reload.mockClear();
    await open();
    await submit("Sign in", "sam@example.com", "secret1");
    expect(account.gardens.get("user-1")!.journal.ideas.map((idea) => idea.text)).toEqual(["A test idea"]);

    await expect(session!.deleteAccount("wrong-one")).rejects.toThrow(WRONG_PASSWORD_MESSAGE);
    expect(account.users.has("sam@example.com")).toBe(true);
    expect(reload).not.toHaveBeenCalled();

    await session!.deleteAccount("secret1");
    expect(account.users.has("sam@example.com")).toBe(false);
    expect(account.gardens.has("user-1")).toBe(false);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(SYNCED_ACCOUNT_KEY)).toBeNull();
    expect(reload).toHaveBeenCalled();
    await expect(account.signIn("sam@example.com", "secret1")).rejects.toEqual({ code: "invalid_credentials" });
  });

  it("won't sign out while the latest changes can't be saved, so nothing is lost", async () => {
    await open();
    await submit("Create account", "sam@example.com", "secret1");
    plantOnThisPhone("Not saved to the account yet");
    account.failSaves = true;
    await expect(session!.signOut()).rejects.toThrow("still signed in");
    expect(account.signedIn).not.toBeNull();
    expect(ideaTexts()).toEqual(["Not saved to the account yet"]);
    expect(reload).not.toHaveBeenCalled();
  });
});
