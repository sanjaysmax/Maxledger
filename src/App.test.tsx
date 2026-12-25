// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any -- the saved ledger is read loosely */
// App-level tests: the real screens, with the saved ledger and cloud sync faked.
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonNamed, click, render, unmountAll } from "./testing/render";
import { EMPTY_DATA } from "./appConfig";
import App from "./App";

const store = vi.hoisted(() => ({
  load: vi.fn(),
  latest: undefined as any,
  saveEye: vi.fn()
}));

vi.mock("./services/saving/storage", async importOriginal => ({
  ...(await importOriginal<object>()),
  loadData: store.load
}));
vi.mock("./hooks/data/useCloudSync", () => ({
  useCloudSync: ({ data }: { data: unknown }) => {
    store.latest = data;
    return { syncState: "idle", retrySync: vi.fn() };
  }
}));
vi.mock("./hooks/data/useReminderSync", () => ({ useReminderSync: vi.fn() }));
vi.mock("./services/ui/balanceVisibility", () => ({
  loadBalanceVisible: async () => true,
  saveBalanceVisible: store.saveEye
}));

const entry = {
  id: "t1",
  type: "income",
  title: "Shoot",
  amount: 800,
  category: "Salary",
  date: "2026-01-05",
  createdAt: 1,
  updatedAt: 1
};

const settle = (ms = 0) => act(async () => new Promise(done => setTimeout(done, ms)));

async function open(extra: object = {}) {
  const categories = [{ id: "c1", name: "Salary", type: "income" }];
  const data = { ...EMPTY_DATA, categories, transactions: [entry], ...extra };
  store.load.mockResolvedValue(data);
  render(<App />);
  await settle();
}

const field = (name: string) =>
  document.querySelector<HTMLInputElement>(`form [name="${name}"]`)!;
const submit = () =>
  act(async () => {
    field("title").closest("form")!.requestSubmit();
  });
const titles = () => store.latest.transactions.map((item: any) => item.title);

beforeEach(() => {
  window.scrollTo = vi.fn() as typeof window.scrollTo;
  window.matchMedia = ((query: string) => ({
    matches: query.includes("reduce"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  })) as unknown as typeof window.matchMedia;
  vi.clearAllMocks();
});
afterEach(() => {
  unmountAll();
  document.body.style.overflow = "";
});

describe("App", () => {
  it("shows the unreadable screen and loads nothing", async () => {
    const { LocalDataUnreadableError } = await import("./services/saving/storage");
    store.load.mockRejectedValue(new LocalDataUnreadableError());
    render(<App />);
    await settle();
    expect(document.querySelector("nav")).toBeNull();
  });

  it("does not open an empty ledger after any other load failure", async () => {
    store.load.mockRejectedValue(new Error("x"));
    render(<App />);
    await settle();
    expect(document.querySelector("nav")).toBeNull();
    expect(document.body.textContent).toContain("Your ledger could not be opened");
  });

  it("hides amounts after the eye is tapped and saves the choice", async () => {
    await open();
    expect(document.body.textContent).toContain("₹800");
    await click(buttonNamed("Hide balance"));
    expect(document.body.textContent).not.toContain("₹800");
    expect(store.saveEye).toHaveBeenCalledWith(false);
  });

  it("adds an entry after showing the missing fields", async () => {
    await open();
    await click(buttonNamed("Add income"));
    expect(document.body.style.overflow).toBe("hidden");
    await submit();
    expect(titles()).toEqual(["Shoot"]);
    field("title").value = "Album";
    await submit();
    expect(field("amount").getAttribute("aria-invalid")).toBe("true");
    field("amount").value = "250.5";
    await submit();
    expect(titles()).toEqual(["Album", "Shoot"]);
    expect(store.latest.transactions[0].amount).toBe(250.5);
    await settle(400);
    expect(document.querySelector("form [name=title]")).toBeNull();
    expect(document.body.textContent).toContain("Saved");
    expect(document.body.style.overflow).toBe("");
  });

  it("edits an entry, keeping its id", async () => {
    await open();
    await click(document.querySelector('[aria-label^="Edit Shoot"]'));
    expect(field("amount").value).toBe("800");
    field("title").value = "Shoot 2";
    await submit();
    expect(titles()).toEqual(["Shoot 2"]);
    expect(store.latest.transactions[0].id).toBe("t1");
  });

  it("changes only the name of income from a pending payment", async () => {
    await open({ transactions: [{ ...entry, paymentId: "p1" }] });
    await click(document.querySelector('[aria-label^="Edit Shoot"]'));
    field("title").value = "Renamed";
    await submit();
    expect(store.latest.transactions[0]).toMatchObject({
      title: "Renamed",
      amount: 800,
      paymentId: "p1"
    });
  });

  it("deletes an entry", async () => {
    await open();
    await click(document.querySelector('[aria-label="Delete Shoot"]'));
    expect(titles()).toEqual([]);
  });

  it("creates a due automatic recurring entry once", async () => {
    const date = new Date().toLocaleDateString("en-CA");
    await open({
      recurringEntries: [
        {
          id: "r1",
          name: "Rent",
          type: "expense",
          amount: 100,
          category: "Food",
          frequency: "monthly",
          startDate: date,
          nextDueDate: date,
          mode: "automatic",
          status: "active",
          createdAt: 1,
          updatedAt: 1
        }
      ]
    });
    await settle();
    expect(titles().filter((title: string) => title === "Rent")).toHaveLength(1);
  });

  it("switches tabs from the bottom bar", async () => {
    await open();
    const tab = document.querySelectorAll<HTMLElement>(".bottom-nav button")[1];
    await click(tab);
    expect(document.querySelector('[aria-label^="Edit Shoot"]')).toBeNull();
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });
});
