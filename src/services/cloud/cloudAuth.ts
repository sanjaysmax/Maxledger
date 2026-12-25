import type { User } from "@supabase/supabase-js";
import { Capacitor } from "@capacitor/core";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import { isRecentSignIn } from "./recentSignIn";
import { supabase } from "./supabaseClient";
import { SUPABASE_CONFIGURED } from "./supabaseConfig";

/**
 * Sign-in and sign-out.
 *
 * Google sign-in on the phone still uses the native Google picker. Its ID token
 * is handed to Supabase. Accounts that were linked to the old Firebase account
 * keep their old id for local data (user_metadata.legacy_uid, see toAppUser).
 */

/** Same shape the screens used with Firebase, so they barely change. */
export interface AppUser {
  /**
   * The id local data on this phone is stored under. For accounts that existed
   * before the move to Supabase it stays the old Firebase id; for new accounts
   * it is the Supabase id. Cloud calls never use it (Supabase uses the session).
   */
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  metadata: { creationTime?: string; lastSignInTime?: string };
}

// ---------------------------------------------------------------- sign-in state

const asText = (value: unknown): string | null =>
  typeof value === "string" && value ? value : null;

function toAppUser(user: User): AppUser {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const created = user.created_at;
  const last = user.last_sign_in_at ?? created;
  const sameMoment = Math.abs(Date.parse(last) - Date.parse(created)) < 60_000;

  return {
    uid: asText(meta.legacy_uid) ?? user.id,
    email: user.email ?? null,
    displayName: asText(meta.full_name) ?? asText(meta.name),
    photoURL: asText(meta.avatar_url) ?? asText(meta.picture),
    emailVerified: Boolean(user.email_confirmed_at),
    metadata: {
      creationTime: created,
      lastSignInTime: sameMoment ? created : last
    }
  };
}

export const auth: { currentUser: AppUser | null } = { currentUser: null };

type AuthListener = (user: AppUser | null) => void;

const listeners = new Set<AuthListener>();
let initialized = false;
let currentKey = "";
let holdEvents = false;

function publish(user: User | null): void {
  const next = user ? toAppUser(user) : null;
  const key = next ? [next.uid, next.email, next.displayName].join("|") : "";

  // Token refreshes fire often. Only tell the screens when something changed.
  if (initialized && key === currentKey) return;

  initialized = true;
  currentKey = key;
  auth.currentUser = next;
  listeners.forEach(listener => listener(next));
}

/** A new account is one created in the last 10 minutes. */
const NEW_ACCOUNT_MS = 10 * 60 * 1000;

/**
 * Asks the server to send the one-time welcome email. The server decides
 * whether to send (only once per account, only for new Google accounts), so
 * calling this on every sign-in is safe. It never blocks sign-in and never
 * shows an error. It runs on the next tick because Supabase must not be called
 * from inside its own auth listener.
 */
function requestWelcomeEmail(user: User): void {
  if (!isRecentSignIn(user.created_at, Date.now(), NEW_ACCOUNT_MS)) return;

  setTimeout(() => {
    try {
      void Promise.resolve(supabase.functions.invoke("welcome-email")).catch(
        () => undefined
      );
    } catch {
      // The welcome email is a nice extra. Never let it affect sign-in.
    }
  }, 0);
}

supabase.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_IN" && session?.user) {
    requestWelcomeEmail(session.user);
  }

  if (holdEvents) return;
  publish(session?.user ?? null);
});

export function onAuthStateChanged(
  _auth: typeof auth,
  callback: AuthListener
): () => void {
  listeners.add(callback);
  if (initialized) callback(auth.currentUser);

  return () => {
    listeners.delete(callback);
  };
}

/**
 * The Supabase user id of the signed-in session, given only while that session
 * still belongs to `expected` (the AppUser.uid the data came from). Work queued
 * for one account therefore never reaches another one.
 */
export async function cloudUserId(expected: string): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;

  if (!user) throw new Error("You are not signed in.");

  if (toAppUser(user).uid !== expected) {
    throw new Error("The signed-in account changed. Nothing was sent.");
  }

  return user.id;
}

// ------------------------------------------------------------------- Google
export async function pickGoogleAccount(): Promise<string> {
  const result = await FirebaseAuthentication.signInWithGoogle({
    skipNativeAuth: true,
    useCredentialManager: false
  });

  const idToken = result.credential?.idToken;

  if (!idToken) {
    throw new Error("Google sign-in did not return an ID token.");
  }

  return idToken;
}

export async function signInWithGoogle(): Promise<void> {
  if (!SUPABASE_CONFIGURED) {
    throw new Error("Cloud sign-in is not set up yet (Supabase keys are missing).");
  }

  if (!Capacitor.isNativePlatform()) {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: window.location.origin,
        queryParams: { prompt: "select_account" }
      }
    });

    if (error) throw new Error(error.message);
    return;
  }

  const idToken = await pickGoogleAccount();

  holdEvents = true;

  try {
    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: "google",
      token: idToken
    });

    if (error || !data.user) {
      throw new Error(error?.message ?? "Sign-in failed.");
    }

    publish(data.user);
  } finally {
    holdEvents = false;
  }
}

export async function logout(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // The Supabase sign-out below is what matters.
    }
  }

  await supabase.auth.signOut();
}
