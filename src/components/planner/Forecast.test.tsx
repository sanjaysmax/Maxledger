// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, type, unmountAll } from "../../testing/render";
import Forecast from "./Forecast";

vi.mock("../../services/planner/plannerStart", async importOriginal => ({
  ...(await importOriginal<object>()),
  loadPlannerStart: async () => null,
  savePlannerStart: vi.fn()
}));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 5, 15, 12));
});
afterEach(() => {
  unmountAll();
  vi.useRealTimers();
});

async function open() {
  render(
    <Forecast
      transactions={[]}
      pendingPayments={[]}
      recurringEntries={[]}
      cashDistributions={[]}
      deletedTransactionIds={[]}
    />
  );
  // Let the saved starting amount be read.
  await act(async () => undefined);
}

describe("Forecast", () => {
  it("says there is nothing to forecast when there are no records", async () => {
    await open();

    expect(document.body.textContent).toContain("Nothing to forecast yet");
  });

  it("asks for a valid custom range when the end is before the start", async () => {
    await open();
    await click(buttonNamed("Custom"));

    type(document.querySelectorAll(".pl-custom input")[1], "2026-06-01");

    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      "same day or later"
    );
  });
});
