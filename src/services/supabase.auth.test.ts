import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type AuthCallback = (event: string, session: { user: unknown } | null) => void;

const h = vi.hoisted(() => ({
  native: { value: false },
  callback: { value: undefined as unknown },
  getSession: vi.fn(),
  signInWithOAuth: vi.fn(),
  signInWithIdToken: vi.fn(),
  signOut: vi.fn(),
  rpc: vi.fn(),
  googlePick: vi.fn(),
  firebaseSignOut: vi.fn()
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: (callback: unknown) => {
        h.callback.value = callback;
        return { data: { subscription: { unsubscribe: () => undefined } } };
      },
      getSession: h.getSession,
      signInWithOAuth: h.signInWithOAuth,
      signInWithIdToken: h.signInWithIdToken,
      signOut: h.signOut
    },
    rpc: h.rpc
  })
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => h.native.value, isPluginAvailable: () => false }
}));
vi.mock("@capacitor/preferences", () => ({ Preferences: {} }));
vi.mock("@capacitor-firebase/authentication", () => ({
  FirebaseAuthentication: { signInWithGoogle: h.googlePick, signOut: h.firebaseSignOut }
}));

// An old account, so the welcome email request stays out of these tests.
const supabaseUser = (over: Record<string, unknown> = {}) => ({
  id: "sb1",
  email: "Asha@Example.com",
  created_at: "2020-01-01T00:00:00.000Z",
  last_sign_in_at: new Date().toISOString(),
  user_metadata: { full_name: "Asha Rao", legacy_uid: "fb1" },
  ...over
});

const idTokenFor = (email: string) => "h." + btoa(JSON.stringify({ email })) + ".s";

async function load() {
  vi.resetModules();
  return import("./supabase");
}

function fire(event: string, user: unknown) {
  (h.callback.value as AuthCallback)(event, user ? { user } : null);
}

beforeEach(() => {
  h.native.value = false;
  h.getSession.mockReset().mockResolvedValue({ data: { session: null } });
  h.signInWithOAuth.mockReset().mockResolvedValue({ error: null });
  h.signInWithIdToken.mockReset();
  h.signOut.mockReset().mockResolvedValue({ error: null });
  h.rpc.mockReset().mockResolvedValue({ error: null });
  h.googlePick.mockReset();
  h.firebaseSignOut.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sign-in state", () => {
  it("tells listeners about the signed-in person, using the old local id", async () => {
    const { onAuthStateChanged, auth } = await load();
    const listener = vi.fn();
    onAuthStateChanged(auth, listener);

    fire("SIGNED_IN", supabaseUser());

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0]).toMatchObject({
      uid: "fb1",
      email: "Asha@Example.com",
      displayName: "Asha Rao"
    });
    expect(auth.currentUser?.uid).toBe("fb1");
  });

  it("stays quiet on a token refresh that changes nothing", async () => {
    const { onAuthStateChanged, auth } = await load();
    const listener = vi.fn();
    onAuthStateChanged(auth, listener);

    fire("SIGNED_IN", supabaseUser());
    fire("TOKEN_REFRESHED", supabaseUser());

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("tells listeners when the person signs out", async () => {
    const { onAuthStateChanged, auth } = await load();
    const listener = vi.fn();
    onAuthStateChanged(auth, listener);

    fire("SIGNED_IN", supabaseUser());
    fire("SIGNED_OUT", null);

    expect(listener).toHaveBeenLastCalledWith(null);
    expect(auth.currentUser).toBeNull();
  });

  it("gives a late listener the current person at once, and stops after unsubscribe", async () => {
    const { onAuthStateChanged, auth } = await load();
    fire("SIGNED_IN", supabaseUser());

    const late = vi.fn();
    const stop = onAuthStateChanged(auth, late);

    expect(late).toHaveBeenCalledTimes(1);

    stop();
    fire("SIGNED_OUT", null);

    expect(late).toHaveBeenCalledTimes(1);
  });
});

describe("signInWithGoogle", () => {
  it("on the web asks Supabase to open Google sign-in", async () => {
    vi.stubGlobal("window", { location: { origin: "https://app.example" } });
    const { signInWithGoogle } = await load();

    await signInWithGoogle();

    expect(h.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "https://app.example",
        queryParams: { prompt: "select_account" }
      }
    });
  });

  it("on the web shows the error Supabase gives", async () => {
    vi.stubGlobal("window", { location: { origin: "https://app.example" } });
    h.signInWithOAuth.mockResolvedValue({ error: { message: "provider disabled" } });
    const { signInWithGoogle } = await load();

    await expect(signInWithGoogle()).rejects.toThrow("provider disabled");
  });

  it("on the phone stops when Google returns no ID token", async () => {
    h.native.value = true;
    h.googlePick.mockResolvedValue({ credential: {} });
    const { signInWithGoogle } = await load();

    await expect(signInWithGoogle()).rejects.toThrow("did not return an ID token");
    expect(h.signInWithIdToken).not.toHaveBeenCalled();
  });

  it("on the phone shows the error Supabase gives and signs nobody in", async () => {
    h.native.value = true;
    h.googlePick.mockResolvedValue({ credential: { idToken: "tok" } });
    h.signInWithIdToken.mockResolvedValue({
      data: { user: null },
      error: { message: "bad token" }
    });
    const { signInWithGoogle, auth } = await load();

    await expect(signInWithGoogle()).rejects.toThrow("bad token");
    expect(auth.currentUser).toBeNull();
  });

  it("on the phone tells listeners once, even though Supabase also fires an event", async () => {
    h.native.value = true;
    h.googlePick.mockResolvedValue({ credential: { idToken: "tok" } });
    h.signInWithIdToken.mockImplementation(async () => {
      fire("SIGNED_IN", supabaseUser());
      return { data: { user: supabaseUser() }, error: null };
    });
    const { signInWithGoogle, onAuthStateChanged, auth } = await load();
    const listener = vi.fn();
    onAuthStateChanged(auth, listener);

    await signInWithGoogle();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(auth.currentUser?.uid).toBe("fb1");
  });
});

describe("logout", () => {
  it("on the web only signs out of Supabase", async () => {
    const { logout } = await load();

    await logout();

    expect(h.signOut).toHaveBeenCalledTimes(1);
    expect(h.firebaseSignOut).not.toHaveBeenCalled();
  });

  it("on the phone still signs out of Supabase when the Google sign-out fails", async () => {
    h.native.value = true;
    h.firebaseSignOut.mockRejectedValue(new Error("no plugin"));
    const { logout } = await load();

    await logout();

    expect(h.signOut).toHaveBeenCalledTimes(1);
  });
});

describe("deleteAccountAndCloudData", () => {
  it("refuses when nobody is signed in", async () => {
    const { deleteAccountAndCloudData } = await load();

    await expect(deleteAccountAndCloudData()).rejects.toThrow("not signed in");
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("on the web refuses an old sign-in and deletes nothing", async () => {
    const old = supabaseUser({ last_sign_in_at: "2020-01-01T00:00:00.000Z" });
    h.getSession.mockResolvedValue({ data: { session: { user: old } } });
    const { deleteAccountAndCloudData } = await load();
    fire("SIGNED_IN", old);

    await expect(deleteAccountAndCloudData()).rejects.toThrow("within 10 minutes");
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("on the web deletes after a recent sign-in and returns the local id", async () => {
    const fresh = supabaseUser();
    h.getSession.mockResolvedValue({ data: { session: { user: fresh } } });
    const { deleteAccountAndCloudData } = await load();
    fire("SIGNED_IN", fresh);

    await expect(deleteAccountAndCloudData()).resolves.toBe("fb1");

    expect(h.rpc).toHaveBeenCalledWith("delete_my_account");
    expect(h.signOut).toHaveBeenCalledWith({ scope: "local" });
  });

  it("on the phone refuses a different Google account and deletes nothing", async () => {
    h.native.value = true;
    h.googlePick.mockResolvedValue({
      credential: { idToken: idTokenFor("other@example.com") }
    });
    const { deleteAccountAndCloudData } = await load();
    fire("SIGNED_IN", supabaseUser());

    await expect(deleteAccountAndCloudData()).rejects.toThrow("same Google account");
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("on the phone accepts the same account whatever the letter case", async () => {
    h.native.value = true;
    h.googlePick.mockResolvedValue({
      credential: { idToken: idTokenFor("ASHA@example.COM") }
    });
    const { deleteAccountAndCloudData } = await load();
    fire("SIGNED_IN", supabaseUser());

    await expect(deleteAccountAndCloudData()).resolves.toBe("fb1");
    expect(h.rpc).toHaveBeenCalledWith("delete_my_account");
    expect(h.firebaseSignOut).toHaveBeenCalledTimes(1);
  });

  it("keeps the sign-in when the database refuses the delete", async () => {
    const fresh = supabaseUser();
    h.getSession.mockResolvedValue({ data: { session: { user: fresh } } });
    h.rpc.mockResolvedValue({ error: { message: "delete failed" } });
    const { deleteAccountAndCloudData } = await load();
    fire("SIGNED_IN", fresh);

    await expect(deleteAccountAndCloudData()).rejects.toThrow("delete failed");
    expect(h.signOut).not.toHaveBeenCalled();
  });
});
