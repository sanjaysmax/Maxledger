/**
 * Who is signed in, signing in and signing out, as the screens see it. Screens
 * import this instead of the cloud modules.
 */
import { auth, logout, signInWithGoogle, type AppUser } from "./supabase";

export { signInWithGoogle, logout as signOut };

/** Read at the moment of the call, so it is correct straight after signing out. */
export const signedInUser = (): AppUser | null => auth.currentUser;
