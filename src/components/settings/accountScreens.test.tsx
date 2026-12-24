// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import AccountSettings from "./AccountSettings";
import AppLockGate from "../auth/AppLockGate";
import ReportProblem from "./ReportProblem";
import SecuritySettings from "./SecuritySettings";

type User = { uid: string; email: string; emailVerified: boolean };

const cloud = vi.hoisted(() => ({
  auth: { currentUser: null as unknown },
  logout: vi.fn()
}));
const lock = vi.hoisted(() => ({ removeAppLock: vi.fn() }));
const wipe = vi.hoisted(() => vi.fn());
const setGuestMode = vi.hoisted(() => vi.fn());
const confirmAction = vi.hoisted(() => vi.fn());

vi.mock("../../services/cloud/supabase", () => cloud);
vi.mock("../../services/ui/confirm", () => ({ confirmAction }));
vi.mock("../../services/security/biometric", () => ({ authenticateBiometric: vi.fn() }));
vi.mock("../../services/app/guestMode", () => ({ setGuestMode }));
vi.mock("../../services/cloud/accountDeletion", () => ({
  wipeLocalDataForUser: wipe,
  deleteAccountPermanently: vi.fn()
}));
vi.mock("../../services/security/appLock", () => ({
  ...lock,
  getAppLockInfo: async () => ({
    enabled: true,
    hasPin: true,
    length: 4,
    biometric: false,
    waitSeconds: 0
  }),
  subscribeAppLock: () => () => undefined,
  unlockWithPin: vi.fn()
}));
vi.mock("./AppLockSettings", () => ({ default: () => null }));
vi.mock("./CrashReportSettings", () => ({ default: () => null }));

const user: User = { uid: "u1", email: "a@example.com", emailVerified: true };
const shown = () => document.body.textContent ?? "";
const settle = () => act(async () => new Promise(done => setTimeout(done, 0)));
const empty = {
  transactions: [],
  pendingPayments: [],
  categories: [],
  accounts: [],
  budgets: []
};

beforeEach(() => {
  cloud.auth.currentUser = user;
  cloud.logout.mockImplementation(async () => {
    cloud.auth.currentUser = null;
  });
  confirmAction.mockResolvedValue(true);
});

afterEach(() => {
  unmountAll();
  vi.resetAllMocks();
});

describe("screens that depend on who is signed in", () => {
  it("signs out from account settings", async () => {
    render(<AccountSettings currentData={empty} />);
    expect(shown()).toContain("a@example.com");
    await click(buttonNamed("Sign out"));

    expect(cloud.logout).toHaveBeenCalledOnce();
  });

  it("shows guest mode when nobody is signed in", () => {
    cloud.auth.currentUser = null;
    render(<AccountSettings currentData={empty} />);

    expect(shown()).toContain("Guest mode");
  });

  it("shows the sign-in on the security card", () => {
    render(<SecuritySettings />);

    expect(shown()).toContain("Google · a@example.com");
  });

  it("asks a guest to sign in before reporting a problem", async () => {
    cloud.auth.currentUser = null;
    render(<ReportProblem />);
    await click(document.querySelector("button"));

    expect(shown()).toContain("Sign in from the Account tab to send a report.");
  });

  async function forgetPin() {
    render(<AppLockGate>app</AppLockGate>);
    await settle();
    await click(buttonNamed("Forgot PIN?"));
    await settle();
  }

  it("keeps the phone copy when a signed-in person forgets the PIN", async () => {
    // The session is still there if sign-out did not clear it.
    cloud.logout.mockResolvedValue(undefined);
    await forgetPin();

    expect(wipe).not.toHaveBeenCalled();
    expect(lock.removeAppLock).toHaveBeenCalledOnce();
  });

  it("erases guest data before removing a guest's lock", async () => {
    cloud.auth.currentUser = null;
    await forgetPin();

    expect(wipe).toHaveBeenCalledWith("guest");
    expect(wipe.mock.invocationCallOrder[0]).toBeLessThan(
      lock.removeAppLock.mock.invocationCallOrder[0]
    );
  });
});
