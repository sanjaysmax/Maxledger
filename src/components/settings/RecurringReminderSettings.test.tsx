// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import RecurringReminderSettings from "./RecurringReminderSettings";
import { click, render, unmountAll } from "../../testing/render";

const api = vi.hoisted(() => ({
  disableRecurringReminders: vi.fn(),
  enableRecurringReminders: vi.fn(),
  getRecurringReminderPrefs: vi.fn(),
  paymentRemindersAvailable: vi.fn(),
  setRecurringDaysBefore: vi.fn()
}));
vi.mock("../../services/reminders/paymentReminders", () => api);

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  api.paymentRemindersAvailable.mockReturnValue(true);
  api.getRecurringReminderPrefs.mockResolvedValue({ enabled: false, daysBefore: 1 });
});
afterEach(unmountAll);

async function open() {
  const host = render(<RecurringReminderSettings recurring={[]} payments={[]} />);
  await act(async () => {});
  return host;
}
const toggle = (host: HTMLElement) => click(host.querySelector("[role=switch]"));
const days = (host: HTMLElement) => host.querySelector("select");
async function pickDays(host: HTMLElement, value: string) {
  await act(async () => {
    days(host)!.value = value;
    days(host)!.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

describe("RecurringReminderSettings", () => {
  it("shows nothing where reminders are not available", async () => {
    api.paymentRemindersAvailable.mockReturnValue(false);
    expect((await open()).textContent).toBe("");
  });

  it("turns reminders on and then off", async () => {
    api.enableRecurringReminders.mockResolvedValue("enabled");
    const host = await open();
    await toggle(host);
    expect(days(host)?.value).toBe("1");
    await toggle(host);
    expect(api.disableRecurringReminders).toHaveBeenCalledOnce();
    expect(days(host)).toBeNull();
  });

  it("stays off and says why when notifications are blocked", async () => {
    api.enableRecurringReminders.mockResolvedValue("denied");
    const host = await open();
    await toggle(host);
    expect(host.querySelector("[role=alert]")?.textContent).toContain("blocked");
    expect(days(host)).toBeNull();
  });

  it("saves the chosen day and puts the old one back if saving fails", async () => {
    api.getRecurringReminderPrefs.mockResolvedValue({ enabled: true, daysBefore: 1 });
    const host = await open();
    await pickDays(host, "3");
    expect(api.setRecurringDaysBefore).toHaveBeenLastCalledWith(3, [], []);
    expect(days(host)?.value).toBe("3");

    api.setRecurringDaysBefore.mockRejectedValue(new Error("no"));
    await pickDays(host, "0");
    expect(days(host)?.value).toBe("3");
    expect(host.querySelector("[role=alert]")).not.toBeNull();
  });
});
