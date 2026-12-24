import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type AuthCallback = (event: string, session: { user: unknown } | null) => void;

const { state } = vi.hoisted(() => ({
  state: {
    callback: undefined as unknown,
    invoke: undefined as unknown
  }
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      onAuthStateChange: (callback: unknown) => {
        state.callback = callback;
        return { data: { subscription: { unsubscribe: () => undefined } } };
      },
      getSession: async () => ({ data: { session: null } })
    },
    functions: {
      invoke: (...args: unknown[]) =>
        (state.invoke as (...a: unknown[]) => unknown)(...args)
    }
  })
}));

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock("@capacitor/preferences", () => ({ Preferences: {} }));
vi.mock("@capacitor-firebase/authentication", () => ({ FirebaseAuthentication: {} }));

const NOW = new Date("2026-12-18T10:00:00.000Z").getTime();

const userCreatedAgo = (ms: number) => ({
  id: "u1",
  email: "a@example.com",
  created_at: new Date(NOW - ms).toISOString(),
  app_metadata: { provider: "google" },
  user_metadata: { name: "Asha Rao" }
});

async function signIn(user: unknown, event = "SIGNED_IN") {
  (state.callback as AuthCallback)(event, { user });
  await vi.runAllTimersAsync();
}

describe("welcome email request (audit 028)", () => {
  let invoke: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    invoke = vi.fn(async () => ({ data: { sent: true }, error: null }));
    state.invoke = invoke;
    vi.resetModules();
    await import("./supabase");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks the server for the welcome email when a new account signs in", async () => {
    await signIn(userCreatedAgo(60 * 1000));

    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledWith("welcome-email");
  });

  it("does not ask for an account older than 10 minutes", async () => {
    await signIn(userCreatedAgo(11 * 60 * 1000));

    expect(invoke).not.toHaveBeenCalled();
  });

  it("only asks on a real sign-in, not on a token refresh", async () => {
    await signIn(userCreatedAgo(60 * 1000), "TOKEN_REFRESHED");

    expect(invoke).not.toHaveBeenCalled();
  });

  it("never lets a failed request affect sign-in (rejected promise)", async () => {
    invoke.mockRejectedValue(new Error("function down"));

    await expect(signIn(userCreatedAgo(60 * 1000))).resolves.toBeUndefined();
    expect(invoke).toHaveBeenCalledTimes(1);
  });

  it("never lets a failed request affect sign-in (throws at once)", async () => {
    invoke.mockImplementation(() => {
      throw new Error("not available");
    });

    await expect(signIn(userCreatedAgo(60 * 1000))).resolves.toBeUndefined();
  });
});
