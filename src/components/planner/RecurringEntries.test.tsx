// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "../../testing/render";
import type { RecurringEntry } from "../../types";
import RecurringEntries from "./RecurringEntries";

const confirmAction = vi.hoisted(() => vi.fn());
vi.mock("../../services/ui/confirm", () => ({ confirmAction }));
vi.mock("../../services/ui/motionPref", () => ({ isReducedMotion: () => true }));

beforeEach(() => {
  // jsdom has no scrolling; the sheet scrolls its error message into view.
  HTMLElement.prototype.scrollIntoView = () => undefined;
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 15, 12));
});
afterEach(() => {
  unmountAll();
  vi.useRealTimers();
});

const rent: RecurringEntry = {
  id: "r1",
  name: "Rent",
  type: "expense",
  amount: 5000,
  category: "Home",
  frequency: "monthly",
  startDate: "2026-06-10",
  nextDueDate: "2026-06-10",
  mode: "manual",
  status: "active",
  createdAt: 1,
  updatedAt: 1
};

function open(entries: RecurringEntry[]) {
  const actions = { onChange: vi.fn(), onConfirm: vi.fn(), onSkip: vi.fn() };
  render(
    <RecurringEntries
      entries={entries}
      categories={[{ id: "c1", name: "Home", type: "expense", color: "#000", icon: "x" }]}
      accounts={[]}
      {...actions}
    />
  );
  return actions;
}

const field = (name: string) =>
  document.querySelector<HTMLInputElement>(`form [name="${name}"]`)!;
const submit = () =>
  act(async () => {
    document.querySelector("form")!.requestSubmit();
  });

describe("RecurringEntries", () => {
  it("asks about a due entry and passes on its due date", async () => {
    const { onConfirm, onSkip, onChange } = open([rent]);

    await click(buttonNamed("Add Rent to transactions"));
    expect(onConfirm).toHaveBeenCalledWith("r1", "2026-06-10");

    await click(buttonNamed("Skip Rent this time"));
    expect(onSkip).toHaveBeenCalledWith("r1", "2026-06-10");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("saves a new entry as active, due on its start date", async () => {
    const { onChange } = open([]);

    await click(buttonNamed("Add recurring entry"));
    field("name").value = "Internet";
    field("amount").value = "799";
    field("startDate").value = "2026-07-01";
    await submit();

    expect(onChange.mock.calls[0][0]).toMatchObject([
      { name: "Internet", amount: 799, status: "active", nextDueDate: "2026-07-01" }
    ]);
  });

  it("refuses an end date before the start date", async () => {
    const { onChange } = open([]);

    await click(buttonNamed("Add recurring entry"));
    field("name").value = "Internet";
    field("amount").value = "799";
    field("startDate").value = "2026-07-01";
    field("endDate").value = "2026-06-01";
    // The date field blocks this in a browser. Send the event straight to the
    // form to check that the app refuses it as well.
    await act(async () => {
      document
        .querySelector("form")!
        .dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      "end date cannot be before"
    );
    expect(onChange).not.toHaveBeenCalled();
  });
});
