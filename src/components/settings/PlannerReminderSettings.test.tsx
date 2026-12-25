// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import PlannerReminderSettings from "./PlannerReminderSettings";
import { click, render, unmountAll } from "../../testing/render";
import type { PendingPayment, RecurringEntry } from "../../types";

const api = vi.hoisted(() => ({
  disablePlannerReminders: vi.fn(),
  enablePlannerReminders: vi.fn(),
  isPlannerRemindersEnabled: vi.fn(),
  paymentRemindersAvailable: vi.fn()
}));
vi.mock("../../services/reminders/paymentReminders", () => api);

// Only passed through to the reminder service, so the shape does not matter here.
const payments = [{ id: "p1" }] as PendingPayment[];
const recurring = [{ id: "r1" }] as RecurringEntry[];

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  api.paymentRemindersAvailable.mockReturnValue(true);
  api.isPlannerRemindersEnabled.mockResolvedValue(false);
});
afterEach(unmountAll);

async function open() {
  const host = render(
    <PlannerReminderSettings payments={payments} recurring={recurring} />
  );
  await act(async () => {});
  return host;
}
const control = (host: HTMLElement) =>
  host.querySelector<HTMLButtonElement>("[role=switch]")!;
const isOn = (host: HTMLElement) => control(host).getAttribute("aria-checked") === "true";
const alertText = (host: HTMLElement) => host.querySelector("[role=alert]")?.textContent;

describe("PlannerReminderSettings", () => {
  it("shows nothing where reminders are not available", async () => {
    api.paymentRemindersAvailable.mockReturnValue(false);
    expect((await open()).textContent).toBe("");
  });

  it("cannot be tapped until the saved setting has been read", async () => {
    api.isPlannerRemindersEnabled.mockReturnValue(new Promise(() => {}));
    const host = await open();
    expect(control(host).disabled).toBe(true);
  });

  it("shows the saved setting", async () => {
    api.isPlannerRemindersEnabled.mockResolvedValue(true);
    expect(isOn(await open())).toBe(true);
  });

  it("stays locked and says why when the setting cannot be read", async () => {
    api.isPlannerRemindersEnabled.mockRejectedValue(new Error("no"));
    const host = await open();
    expect(control(host).disabled).toBe(true);
    expect(alertText(host)).toContain("Could not read");
  });

  it("turns on and then off, passing payments and recurring entries", async () => {
    api.enablePlannerReminders.mockResolvedValue("enabled");
    const host = await open();
    await click(control(host));
    expect(isOn(host)).toBe(true);
    expect(api.enablePlannerReminders).toHaveBeenCalledWith(payments, recurring);
    await click(control(host));
    expect(isOn(host)).toBe(false);
    expect(api.disablePlannerReminders).toHaveBeenCalledWith(payments, recurring);
  });

  it.each([
    ["denied", "blocked"],
    ["unavailable", "not available on this device"]
  ])("stays off and explains when the phone answers %s", async (answer, words) => {
    api.enablePlannerReminders.mockResolvedValue(answer);
    const host = await open();
    await click(control(host));
    expect(isOn(host)).toBe(false);
    expect(alertText(host)).toContain(words);
  });

  it("stays on when turning off fails, and clears the message on retry", async () => {
    api.isPlannerRemindersEnabled.mockResolvedValue(true);
    api.disablePlannerReminders.mockRejectedValueOnce(new Error("no"));
    const host = await open();
    await click(control(host));
    expect(isOn(host)).toBe(true);
    expect(alertText(host)).toContain("Could not change");
    await click(control(host));
    expect(isOn(host)).toBe(false);
    expect(alertText(host)).toBeUndefined();
  });

  it("is locked while a change is being saved", async () => {
    api.enablePlannerReminders.mockReturnValue(new Promise(() => {}));
    const host = await open();
    await click(control(host));
    expect(control(host).disabled).toBe(true);
  });
});
