// @vitest-environment jsdom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CashCategoryManager from "./CashCategoryManager";
import { buttonNamed, click, render, type, unmountAll } from "../../testing/render";
import { EMOJI_CHOICES } from "../../services/categories/emoji";
import type { EventCategory } from "../../types";

const categories = [
  { id: "w", name: "Wedding", emoji: EMOJI_CHOICES[0] },
  { id: "b", name: "Birthday" }
] as EventCategory[];

const onAdd = vi.fn<(name: string, emoji: string) => boolean>();
const onRename = vi.fn<(id: string, name: string, emoji: string) => boolean>();
const onDelete = vi.fn<(id: string) => void>();

beforeEach(() => {
  vi.resetAllMocks();
  onAdd.mockReturnValue(true);
  onRename.mockReturnValue(true);
});
afterEach(unmountAll);

function open(list = categories, counts = new Map<string, number>()) {
  return render(
    <CashCategoryManager
      categories={list}
      counts={counts}
      labelFor={name => `label:${name}`}
      onAdd={onAdd}
      onRename={onRename}
      onDelete={onDelete}
    />
  );
}
const newName = (host: HTMLElement) =>
  host.querySelector<HTMLInputElement>("#cash-new-category")!;
const editName = (host: HTMLElement) =>
  host.querySelector<HTMLInputElement>("[aria-label='Category name']");
const rows = (host: HTMLElement) =>
  Array.from(host.querySelectorAll(".cash-team-row strong"), row => row.textContent);
/** The first Edit or Delete button belongs to the first row, which is Birthday. */
const first = (name: string) => buttonNamed(name);
/** The second Edit button belongs to Wedding. */
const editWedding = (host: HTMLElement) =>
  click(
    Array.from(host.querySelectorAll("button")).filter(b => b.textContent === "Edit")[1]
  );
const pickEmoji = (emoji: string) => click(buttonNamed(`Emoji ${emoji}`));

describe("CashCategoryManager", () => {
  it("lists categories by name with their event counts", () => {
    const host = open(categories, new Map([["wedding", 1]]));
    expect(rows(host)).toEqual(["label:Birthday (0 events)", "label:Wedding (1 event)"]);
  });

  it("searches by name, ignoring case and outer spaces", () => {
    const host = open();
    type(host.querySelector("#cash-search-categories"), "  WED ");
    expect(rows(host)).toEqual(["label:Wedding (0 events)"]);
  });

  it("says when there are no categories yet", () => {
    expect(open([]).textContent).toContain("No categories yet");
  });

  it("adds with the chosen emoji and then clears the form", async () => {
    const host = open();
    type(newName(host), "Puja");
    await pickEmoji(EMOJI_CHOICES[1]!);
    await click(buttonNamed("Add"));
    expect(onAdd).toHaveBeenCalledWith("Puja", EMOJI_CHOICES[1]);
    expect(newName(host).value).toBe("");
    expect(buttonNamed("None")?.getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps what was typed when the add is refused", async () => {
    onAdd.mockReturnValue(false);
    const host = open();
    type(newName(host), "Puja");
    await pickEmoji(EMOJI_CHOICES[1]!);
    await click(buttonNamed("Add"));
    expect(newName(host).value).toBe("Puja");
    expect(buttonNamed("None")?.getAttribute("aria-pressed")).toBe("false");
  });

  it("adds when Enter is pressed, but not on other keys", async () => {
    const host = open();
    type(newName(host), "Puja");
    const press = (key: string) =>
      act(async () => {
        newName(host).dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
      });
    await press("a");
    expect(onAdd).not.toHaveBeenCalled();
    await press("Enter");
    expect(onAdd).toHaveBeenCalledWith("Puja", "");
  });

  it("opens a row with its saved name and emoji, then saves the changes", async () => {
    const host = open();
    await editWedding(host);
    expect(editName(host)?.value).toBe("Wedding");
    type(editName(host), "Reception");
    await click(buttonNamed("Save"));
    expect(onRename).toHaveBeenCalledWith("w", "Reception", EMOJI_CHOICES[0]);
    expect(editName(host)).toBeNull();
  });

  it("stays in editing when the rename is refused", async () => {
    onRename.mockReturnValue(false);
    const host = open();
    await click(first("Edit"));
    type(editName(host), "Wedding");
    await click(buttonNamed("Save"));
    expect(editName(host)?.value).toBe("Wedding");
  });

  it("drops the typed changes on Cancel", async () => {
    const host = open();
    await click(first("Edit"));
    type(editName(host), "Something else");
    await click(buttonNamed("Cancel"));
    expect(onRename).not.toHaveBeenCalled();
    await click(first("Edit"));
    expect(editName(host)?.value).toBe("Birthday");
  });

  it("asks to delete the row that was tapped", async () => {
    open();
    await click(first("Delete"));
    expect(onDelete).toHaveBeenCalledWith("b");
  });
});
