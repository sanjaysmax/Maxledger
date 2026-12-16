/** How recent a sign-in must be to delete an account on the web. */
export const RECENT_SIGN_IN_MS = 10 * 60 * 1000;

/**
 * True when the sign-in at `lastSignInAt` (an ISO date from the server) is no
 * older than `maxAgeMs`. Missing or unreadable dates count as not recent, so
 * the check fails closed. A time slightly in the future is allowed, because the
 * phone clock and the server clock may differ a little.
 */
export function isRecentSignIn(
  lastSignInAt: string | null | undefined,
  now: number,
  maxAgeMs: number = RECENT_SIGN_IN_MS
): boolean {
  if (!lastSignInAt) return false;

  const signedIn = Date.parse(lastSignInAt);

  if (!Number.isFinite(signedIn)) return false;

  return now - signedIn <= maxAgeMs;
}
