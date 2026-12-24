import { Capacitor } from "@capacitor/core";
import { FirebaseAuthentication } from "@capacitor-firebase/authentication";
import { isRecentSignIn } from "./recentSignIn";
import { supabase } from "./supabaseClient";
import { auth, pickGoogleAccount } from "./cloudAuth";

/** Permanent deletion of an account and its cloud data. */

function emailInIdToken(idToken: string): string | null {
  try {
    const part = idToken.split(".")[1] ?? "";
    const padded = part.replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    const email = (JSON.parse(json) as { email?: unknown }).email;

    return typeof email === "string" ? email.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * Asks the person to pick their Google account again. Deleting an account is
 * sensitive, so we always confirm it is really them. Returns the Google token
 * (used to remove the old Firebase copy too), or null on the web where the
 * native picker does not exist.
 */
async function reauthenticateWithGoogle(): Promise<string | null> {
  const user = auth.currentUser;

  if (!user) throw new Error("You are not signed in.");

  if (!Capacitor.isNativePlatform()) {
    // The web has no native account picker. Instead the sign-in must be recent,
    // so a session left open on a shared browser cannot delete the account.
    const { data } = await supabase.auth.getSession();

    if (!isRecentSignIn(data.session?.user.last_sign_in_at, Date.now())) {
      throw new Error(
        "For your safety, sign out, sign in again, then delete your account within 10 minutes."
      );
    }

    return null;
  }

  const idToken = await pickGoogleAccount();
  const chosen = emailInIdToken(idToken);

  if (!chosen || chosen !== (user.email ?? "").toLowerCase()) {
    throw new Error("Please choose the same Google account you are signed in with.");
  }

  return idToken;
}

/**
 * Permanently deletes this account's cloud data (ledger, backups) and the
 * sign-in account itself. Returns
 * the id local data is stored under so the caller can wipe it from this device.
 *
 * Re-confirming the Google account comes first, so a cancelled sign-in leaves
 * everything untouched.
 */
export async function deleteAccountAndCloudData(): Promise<string> {
  const user = auth.currentUser;

  if (!user) throw new Error("You are not signed in.");

  const localId = user.uid;
  await reauthenticateWithGoogle();

  const { error } = await supabase.rpc("delete_my_account");

  if (error) throw new Error(error.message);

  if (Capacitor.isNativePlatform()) {
    try {
      await FirebaseAuthentication.signOut();
    } catch {
      // The account is already gone; a failed native sign-out is harmless.
    }
  }

  try {
    await supabase.auth.signOut({ scope: "local" });
  } catch {
    // The session is already invalid.
  }

  return localId;
}
