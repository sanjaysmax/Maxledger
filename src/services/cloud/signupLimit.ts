/**
 * The database refuses new accounts past the limit
 * (supabase/migrations/0011_signup_limit.sql). Supabase Auth hides the reason
 * behind one general message, so it is reworded here.
 */
const BLOCKED = "Database error saving new user";

export const SIGNUP_CLOSED_MESSAGE =
  "We could not create a new account. MaxLedger is limited to 100 accounts and may be full. If you already have an account, sign in with that Google account.";

export function signInErrorMessage(message: string): string {
  return message.includes(BLOCKED) ? SIGNUP_CLOSED_MESSAGE : message;
}

/** On the web, a failed Google sign-in comes back as text in the page address. */
export function redirectErrorMessage(search: string, hash: string): string {
  const description =
    new URLSearchParams(hash.replace(/^#/, "")).get("error_description") ??
    new URLSearchParams(search).get("error_description");

  return description ? signInErrorMessage(description) : "";
}
