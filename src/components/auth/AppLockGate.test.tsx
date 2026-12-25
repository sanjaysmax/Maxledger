// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import {
  getAppLockInfo,
  removeAppLock,
  verifyAppLockPin,
  type AppLockInfo
} from "../../services/security/appLock";
import { confirmAction } from "../../services/ui/confirm";
import { signedInUser, signOut } from "../../services/cloud/account";
import { wipeLocalDataForUser } from "../../services/cloud/accountDeletion";
import AppLockGate from "./AppLockGate";

// Storage, sign-in, the fingerprint and the dialog are the edges of this screen.
vi.mock("../../services/security/appLock", () => ({
  getAppLockInfo: vi.fn(),
  removeAppLock: vi.fn(),
  subscribeAppLock: () => () => undefined,
  verifyAppLockPin: vi.fn()
}));
vi.mock("../../services/security/secureClock", () => ({
  monotonicNowMs: () => Promise.resolve(null)
}));
vi.mock("../../services/security/biometric", () => ({ authenticateBiometric: vi.fn() }));
vi.mock("../../services/ui/confirm", () => ({ confirmAction: vi.fn() }));
vi.mock("../../services/cloud/account", () => ({
  signedInUser: vi.fn(),
  signOut: vi.fn()
}));
vi.mock("../../services/app/guestMode", () => ({ setGuestMode: vi.fn() }));
vi.mock("../../services/cloud/accountDeletion", () => ({
  wipeLocalDataForUser: vi.fn()
}));

const info: AppLockInfo = {
  enabled: true,
  hasPin: true,
  length: 4,
  delayMs: 60_000,
  biometric: false,
  waitSeconds: 0
};

let hidden = false;

const flush = () => act(async () => undefined);

async function show(lock: Partial<AppLockInfo> = {}) {
  vi.mocked(getAppLockInfo).mockResolvedValue({ ...info, ...lock });
  const host = render(
    <AppLockGate>
      <p>ledger</p>
    </AppLockGate>
  );
  await flush();
  return host;
}

const isLocked = (host: HTMLElement) =>
  host.querySelector<HTMLElement>(".app-lock-content")!.hidden;

const message = (host: HTMLElement) =>
  host.querySelector(".app-lock-message")?.textContent;

async function enterPin() {
  for (const digit of ["1", "2", "3", "4"]) await click(buttonNamed(digit));
}

async function away(ms: number) {
  for (const next of [true, false]) {
    hidden = next;
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    if (next) vi.setSystemTime(Date.now() + ms);
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  hidden = false;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
});

afterEach(() => {
  unmountAll();
  vi.useRealTimers();
});

describe("AppLockGate", () => {
  it("shows the app straight away when the lock is off", async () => {
    const host = await show({ enabled: false, hasPin: false });

    expect(isLocked(host)).toBe(false);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it("stays locked until the right PIN is entered", async () => {
    vi.mocked(verifyAppLockPin).mockResolvedValue({ ok: true });
    const host = await show();

    expect(isLocked(host)).toBe(true);
    await enterPin();

    expect(verifyAppLockPin).toHaveBeenCalledWith("1234");
    expect(isLocked(host)).toBe(false);
  });

  it("stays locked and says how many tries are left after a wrong PIN", async () => {
    vi.mocked(verifyAppLockPin).mockResolvedValue({ ok: false, wait: 0, remaining: 1 });
    const host = await show();

    await enterPin();

    expect(isLocked(host)).toBe(true);
    expect(message(host)).toBe("Wrong PIN. 1 try left before a wait.");
  });

  it("stays locked when the PIN cannot be checked", async () => {
    vi.mocked(verifyAppLockPin).mockRejectedValue(new Error("broken"));
    const host = await show();

    await enterPin();

    expect(isLocked(host)).toBe(true);
    expect(message(host)).toBe("Could not check the PIN. Please try again.");
  });

  it("blocks the keys during a wait and frees them afterwards", async () => {
    const host = await show({ waitSeconds: 2 });

    expect(buttonNamed("1")?.disabled).toBe(true);
    expect(message(host)).toBe("Try again in 2s.");

    await act(async () => vi.advanceTimersByTime(1000));
    await act(async () => vi.advanceTimersByTime(1000));

    expect(buttonNamed("1")?.disabled).toBe(false);
  });

  it("locks again only after being away for the chosen time", async () => {
    vi.mocked(verifyAppLockPin).mockResolvedValue({ ok: true });
    const host = await show();
    await enterPin();

    await away(59_000);
    expect(isLocked(host)).toBe(false);

    await away(60_000);
    expect(isLocked(host)).toBe(true);
  });
});

describe("Forgot PIN", () => {
  const forgot = async () => {
    await click(buttonNamed("Forgot PIN?"));
    await flush();
  };

  it("changes nothing when the person cancels", async () => {
    vi.mocked(confirmAction).mockResolvedValue(false);
    const host = await show();

    await forgot();

    expect(signOut).not.toHaveBeenCalled();
    expect(wipeLocalDataForUser).not.toHaveBeenCalled();
    expect(removeAppLock).not.toHaveBeenCalled();
    expect(isLocked(host)).toBe(true);
  });

  it("erases a guest ledger before removing the lock", async () => {
    vi.mocked(confirmAction).mockResolvedValue(true);
    vi.mocked(signedInUser).mockReturnValue(null);
    await show();

    await forgot();

    expect(wipeLocalDataForUser).toHaveBeenCalledWith("guest");
    expect(vi.mocked(wipeLocalDataForUser).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(removeAppLock).mock.invocationCallOrder[0]
    );
  });

  it("keeps the lock when the guest ledger cannot be erased", async () => {
    vi.mocked(confirmAction).mockResolvedValue(true);
    vi.mocked(signedInUser).mockReturnValue(null);
    vi.mocked(wipeLocalDataForUser).mockRejectedValue(new Error("blocked"));
    await show();

    await forgot();

    expect(removeAppLock).not.toHaveBeenCalled();
  });

  it("keeps the lock and the data when sign-out fails", async () => {
    vi.mocked(confirmAction).mockResolvedValue(true);
    vi.mocked(signOut).mockRejectedValue(new Error("offline"));
    const host = await show();

    await forgot();

    expect(wipeLocalDataForUser).not.toHaveBeenCalled();
    expect(removeAppLock).not.toHaveBeenCalled();
    expect(message(host)).toContain("Could not sign out");
  });
});
