import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { JournalData } from "./ideaStore";

/** The shortest password an account can have (Supabase's own minimum). */
export const MIN_PASSWORD_LENGTH = 6;

/** What to say when the password typed to confirm Delete account isn't the account's password. */
export const WRONG_PASSWORD_MESSAGE = "That password isn't right. Check it and try again.";

/** A garden as it's saved to an account: every idea and tag, plus the doodle (null if blank). */
export interface SavedGarden {
  journal: JournalData;
  doodle: string | null;
}

/**
 * Signing in and keeping each person's garden in their account, so it follows them to any device.
 * The app talks to this instead of Supabase directly, so tests can stand in a fake.
 */
export interface AccountService {
  /** The signed-in person's email, or null if no one is signed in on this device. */
  currentEmail(): Promise<string | null>;
  /** The signed-in person's account id, used to tell accounts apart on one device. */
  currentUserId(): Promise<string | null>;
  createAccount(email: string, password: string): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  /** Emails a link for choosing a new password. Says nothing about whether the email has an account. */
  sendPasswordReset(email: string): Promise<void>;
  /**
   * How this page was opened: from a password reset link ("reset", now signed in to choose a new
   * password), from a reset link that no longer works ("expired"), or normally (null).
   */
  openedFrom(): "reset" | "expired" | null;
  /** Sets a new password for the signed-in account, as after opening a reset link. */
  setNewPassword(newPassword: string): Promise<void>;
  /** Changes the password after checking the current one, so an unlocked phone alone can't change it. */
  changePassword(currentPassword: string, newPassword: string): Promise<void>;
  /**
   * Permanently deletes the signed-in account and its saved garden, after checking the password, so an
   * unlocked phone alone can't erase someone's ideas. Signs this device out afterward.
   */
  deleteAccount(password: string): Promise<void>;
  /** The garden saved in the account, or null if this account hasn't saved one yet. */
  loadGarden(): Promise<SavedGarden | null>;
  saveGarden(garden: SavedGarden): Promise<void>;
}

/** Explains a sign-in problem in plain words, from Supabase's error codes and messages. */
export function explainAccountError(error: unknown): string {
  const { code, message, status } = (error ?? {}) as { code?: string; message?: string; status?: number };
  const text = `${code ?? ""} ${message ?? ""}`.toLowerCase();
  if (text.includes("invalid_credentials") || text.includes("invalid login credentials")) {
    return "That email and password don't match. Check them and try again.";
  }
  if (text.includes("user_already_exists") || text.includes("already registered")) {
    return "There's already an account with that email. Sign in instead.";
  }
  if (text.includes("same_password") || text.includes("different from the old")) {
    return "Choose a new password that's different from your current one.";
  }
  if (text.includes("weak_password") || text.includes("password should be")) {
    return "Choose a longer password, at least 6 characters.";
  }
  if (text.includes("email_address_invalid") || text.includes("invalid format")) {
    return "That doesn't look like an email address. Check it and try again.";
  }
  if (text.includes("over_email_send_rate_limit") || text.includes("email rate limit")) {
    return "Too many emails have been sent in the last hour. Try again in a while.";
  }
  if (text.includes("over_request_rate_limit") || text.includes("rate limit") || status === 429) {
    return "Too many tries in a row. Wait a minute and try again.";
  }
  if (text.includes("failed to fetch") || text.includes("network")) {
    return "Couldn't reach the server. Check your internet connection and try again.";
  }
  return "Something went wrong. Try again in a moment.";
}

/** The real account service, backed by Supabase sign-in and the `journals` table. */
export function createSupabaseAccount(url: string, publishableKey: string, win: Window = window): AccountService {
  // A reset link opens the app with its details after the #; read them before Supabase clears them.
  const linkDetails = win.location.hash;
  const opened = linkDetails.includes("type=recovery")
    ? "reset"
    : linkDetails.includes("error_code=") || linkDetails.includes("error=access_denied")
      ? "expired"
      : null;
  // The session is kept in this browser's storage and renewed automatically, so people stay signed in
  // until they sign out. The "implicit" link style lets a reset email work even when it opens in a
  // different browser from the one that asked for it, as on an iPhone with the app on the home screen.
  const supabase: SupabaseClient = createClient(url, publishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit" },
  });

  async function userId(): Promise<string | null> {
    const { data } = await supabase.auth.getSession();
    return data.session?.user.id ?? null;
  }

  return {
    async currentEmail() {
      const { data } = await supabase.auth.getSession();
      return data.session?.user.email ?? null;
    },
    currentUserId: userId,
    async createAccount(email, password) {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error !== null) {
        throw error;
      }
      // With email confirmation off, signing up signs the person in. If it's ever turned back on,
      // there's no session yet, so say what to do instead of failing silently.
      if (data.session === null) {
        throw new Error("Check your email to confirm your account, then sign in.");
      }
    },
    async signIn(email, password) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error !== null) {
        throw error;
      }
    },
    async signOut() {
      const { error } = await supabase.auth.signOut();
      if (error !== null) {
        throw error;
      }
    },
    async sendPasswordReset(email) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${win.location.origin}${win.location.pathname}`,
      });
      if (error !== null) {
        throw error;
      }
    },
    openedFrom: () => opened,
    async setNewPassword(newPassword) {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error !== null) {
        throw error;
      }
    },
    async changePassword(currentPassword, newPassword) {
      const { data } = await supabase.auth.getSession();
      const email = data.session?.user.email;
      if (email === undefined) {
        throw new Error("Sign in again to change your password.");
      }
      // Signing in again with the current password proves it's really the account's owner.
      const check = await supabase.auth.signInWithPassword({ email, password: currentPassword });
      if (check.error !== null) {
        throw new Error("Your current password isn't right. Check it and try again.");
      }
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error !== null) {
        throw error;
      }
    },
    async deleteAccount(password) {
      const { data } = await supabase.auth.getSession();
      const email = data.session?.user.email;
      if (email === undefined) {
        throw new Error("Sign in again to delete your account.");
      }
      // Signing in again with the password proves it's really the account's owner.
      const check = await supabase.auth.signInWithPassword({ email, password });
      if (check.error !== null) {
        throw new Error(WRONG_PASSWORD_MESSAGE);
      }
      // A database function (see supabase/delete-my-account.sql) deletes only the caller's own account and garden.
      const { error } = await supabase.rpc("delete_my_account");
      if (error !== null) {
        throw error;
      }
      // The account is gone on the server, so just forget it on this device.
      await supabase.auth.signOut({ scope: "local" });
    },
    async loadGarden() {
      const id = await userId();
      if (id === null) {
        return null;
      }
      const { data, error } = await supabase.from("journals").select("journal, doodle").eq("user_id", id).maybeSingle();
      if (error !== null) {
        throw error;
      }
      return data === null ? null : { journal: data.journal as JournalData, doodle: (data.doodle as string | null) ?? null };
    },
    async saveGarden({ journal, doodle }) {
      const id = await userId();
      if (id === null) {
        throw new Error("Sign in again to keep saving to your account.");
      }
      const { error } = await supabase
        .from("journals")
        .upsert({ user_id: id, journal, doodle, updated_at: new Date().toISOString() });
      if (error !== null) {
        throw error;
      }
    },
  };
}
