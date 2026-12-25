// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HelpCenter from "./HelpCenter";
import { HELP_TUTORIALS } from "../../services/help/helpContent";
import { findCategory, tutorialsInCategory } from "../../services/help/helpNav";
import { confirmAction } from "../../services/ui/confirm";
import { buttonNamed, click, render, type, unmountAll } from "../../testing/render";

// The phone's storage, the signed-in account and the confirm dialog are the edges.
const stored = vi.hoisted(() => new Map<string, string>());
vi.mock("@capacitor/preferences", () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: stored.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      stored.set(key, value);
    }
  }
}));
vi.mock("../../services/cloud/supabase", () => ({ auth: { currentUser: null } }));
vi.mock("../../services/ui/confirm", () => ({ confirmAction: vi.fn() }));

const KEY = "maxledger_help_progress_v1_guest";
const category = findCategory(HELP_TUTORIALS[0].categoryId)!;
const [first, second] = tutorialsInCategory(category.id);

const saved = () => JSON.parse(stored.get(KEY) ?? "{}");
const title = (host: HTMLElement) => host.querySelector("h2")?.textContent;
const buttonWith = (text: string) =>
  [...document.querySelectorAll("button")].find(b => b.textContent?.includes(text));

async function open(startTutorialId?: string) {
  const host = render(<HelpCenter startTutorialId={startTutorialId} />);
  await act(async () => undefined);
  return host;
}

beforeEach(() => {
  stored.clear();
  vi.mocked(confirmAction).mockReset();
  window.scrollTo = () => undefined;
});

afterEach(unmountAll);

describe("HelpCenter", () => {
  it("opens a section, then a tutorial, and goes back one level at a time", async () => {
    const host = await open();

    await click(buttonWith(category.summary));
    expect(title(host)).toBe(category.title);

    await click(buttonWith(first.summary));
    expect(title(host)).toBe(first.title);

    await click(buttonNamed(category.title));
    expect(title(host)).toBe(category.title);

    await click(buttonNamed("Help Center"));
    expect(title(host)).toBe("How can we help?");
  });

  it("starts on the home view when asked for a tutorial that does not exist", async () => {
    const host = await open("no-such-tutorial");

    expect(title(host)).toBe("How can we help?");
  });

  it("saves a tutorial marked as done, and can undo it", async () => {
    await open(first.id);

    await click(buttonNamed("Mark as done"));
    expect(saved().completed).toEqual([first.id]);

    await click(buttonNamed("Completed"));
    expect(saved().completed).toEqual([]);
  });

  it("marks the lesson done when moving to the next one", async () => {
    const host = await open(first.id);

    await click(buttonNamed("Next"));

    expect(title(host)).toBe(second.title);
    expect(saved().completed).toEqual([first.id]);
  });

  it("returns to the search results after reading a result", async () => {
    const host = await open();
    const search = host.querySelector("input");

    type(search, first.title);
    await click(buttonWith(first.summary));
    await click(buttonNamed("Search results"));

    expect(host.querySelector("input")?.value).toBe(first.title);
  });

  it("says when a search finds nothing, and clears it", async () => {
    const host = await open();

    type(host.querySelector("input"), "zzzzqqqq");
    expect(host.querySelector("[role=status]")?.textContent).toBe("No tutorials found.");

    await click(buttonNamed("Clear search"));
    expect(host.querySelector("input")?.value).toBe("");
  });

  it.each([
    [false, [first.id]],
    [true, []]
  ])("restarts progress only when confirmed (%s)", async (answer, completed) => {
    stored.set(KEY, JSON.stringify({ completed: [first.id], recent: [], current: null }));
    vi.mocked(confirmAction).mockResolvedValue(answer);
    await open();

    await click(buttonNamed("Restart tutorial"));

    expect(saved().completed).toEqual(completed);
  });
});
