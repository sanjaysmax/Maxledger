import { describe, expect, it } from "vitest";
import type { EventCategory, EventClient, TeamMember } from "../../types";
import {
  planAddCategory,
  planAddClient,
  planAddTeamMember,
  planRenameCategory,
  planRenameClient,
  planRenameTeamMember
} from "./cashListEdits";

const person = (id: string, name: string): TeamMember => ({
  id,
  name,
  createdAt: 1,
  updatedAt: 1
});
const client = (id: string, name: string): EventClient => ({
  id,
  name,
  createdAt: 1,
  updatedAt: 1
});
const category = (id: string, name: string, emoji?: string): EventCategory => ({
  id,
  name,
  emoji,
  createdAt: 1,
  updatedAt: 1
});

describe("planAddTeamMember", () => {
  it("adds a trimmed name with the given id and time", () => {
    const plan = planAddTeamMember([person("a", "Asha")], "  Bala ", 50, "new-id");

    expect(plan).toEqual({
      ok: true,
      member: { id: "new-id", name: "Bala", createdAt: 50, updatedAt: 50 },
      members: [
        person("a", "Asha"),
        { id: "new-id", name: "Bala", createdAt: 50, updatedAt: 50 }
      ]
    });
  });

  it("does nothing, with no message, for an empty name", () => {
    expect(planAddTeamMember([], "   ", 1, "x")).toEqual({ ok: false });
  });

  it("refuses a name already used, ignoring case", () => {
    expect(planAddTeamMember([person("a", "Asha")], "ASHA", 1, "x")).toEqual({
      ok: false,
      message: "This team member already exists."
    });
  });
});

describe("planRenameTeamMember", () => {
  const team = [person("a", "Asha"), person("b", "Bala")];

  it("renames one person and stamps the time, leaving others alone", () => {
    const plan = planRenameTeamMember(team, "b", " Balan ", 99);

    expect(plan).toEqual({
      ok: true,
      members: [person("a", "Asha"), { ...person("b", "Balan"), updatedAt: 99 }]
    });
  });

  it("does nothing for an empty name", () => {
    expect(planRenameTeamMember(team, "b", " ", 99)).toEqual({ ok: false });
  });

  it("refuses another person's name but allows keeping your own, in any case", () => {
    expect(planRenameTeamMember(team, "b", "asha", 99)).toEqual({
      ok: false,
      message: "Another team member already has that name."
    });
    expect(planRenameTeamMember(team, "b", "BALA", 99).ok).toBe(true);
  });
});

describe("planAddClient", () => {
  it("cleans commas and spaces out of the name", () => {
    const plan = planAddClient([], "  Raj,  Weddings ", 7, "c1");

    expect(plan).toEqual({
      ok: true,
      clients: [{ id: "c1", name: "Raj Weddings", createdAt: 7, updatedAt: 7 }]
    });
  });

  it("does nothing for an empty name and refuses a duplicate", () => {
    expect(planAddClient([], " , ", 1, "x")).toEqual({ ok: false });
    expect(planAddClient([client("a", "Raj Weddings")], "raj  weddings", 1, "x")).toEqual(
      {
        ok: false,
        message: "This client already exists."
      }
    );
  });
});

describe("planRenameClient", () => {
  const clients = [client("a", "Raj"), client("b", "Sam")];

  it("returns the new list plus the old and new names for the events", () => {
    expect(planRenameClient(clients, "a", "Rajan", 40)).toEqual({
      ok: true,
      oldName: "Raj",
      name: "Rajan",
      clients: [{ ...client("a", "Rajan"), updatedAt: 40 }, client("b", "Sam")]
    });
  });

  it("does nothing for an empty name or a missing client", () => {
    expect(planRenameClient(clients, "a", "", 40)).toEqual({ ok: false });
    expect(planRenameClient(clients, "zzz", "Rajan", 40)).toEqual({ ok: false });
  });

  it("refuses another client's name", () => {
    expect(planRenameClient(clients, "a", "SAM", 40)).toEqual({
      ok: false,
      message: "Another client already has that name."
    });
  });
});

describe("planAddCategory", () => {
  it("squeezes spaces and keeps the chosen emoji", () => {
    const plan = planAddCategory([], "  Day   Shoot ", "🎬", 5, "k1");

    expect(plan).toEqual({
      ok: true,
      categories: [
        { id: "k1", name: "Day Shoot", emoji: "🎬", createdAt: 5, updatedAt: 5 }
      ]
    });
  });

  it("leaves the emoji out when none is chosen", () => {
    const plan = planAddCategory([], "Concert", "", 5, "k1");

    expect(plan.ok && plan.categories[0].emoji).toBeUndefined();
  });

  it("does nothing for empty, refuses too long and duplicates", () => {
    expect(planAddCategory([], "  ", "", 1, "x")).toEqual({ ok: false });
    expect(planAddCategory([], "a".repeat(41), "", 1, "x")).toEqual({
      ok: false,
      message: "Category names can be up to 40 characters."
    });
    expect(planAddCategory([], "a".repeat(40), "", 1, "x").ok).toBe(true);
    expect(planAddCategory([category("a", "Concert")], "CONCERT", "", 1, "x")).toEqual({
      ok: false,
      message: "This category already exists."
    });
  });
});

describe("planRenameCategory", () => {
  const list = [category("a", "Concert", "🎤"), category("b", "Wedding")];

  it("renames, sets the emoji as given and returns old and new names", () => {
    expect(planRenameCategory(list, "a", "Live  Show", "🎸", 60)).toEqual({
      ok: true,
      oldName: "Concert",
      name: "Live Show",
      categories: [
        { id: "a", name: "Live Show", emoji: "🎸", createdAt: 1, updatedAt: 60 },
        category("b", "Wedding")
      ]
    });
  });

  it("keeps an empty emoji as empty, so the built-in one is not used", () => {
    const plan = planRenameCategory(list, "a", "Concert", "", 60);

    expect(plan.ok && plan.categories[0].emoji).toBe("");
  });

  it("does nothing for empty or missing, refuses too long and another's name", () => {
    expect(planRenameCategory(list, "a", " ", "", 1)).toEqual({ ok: false });
    expect(planRenameCategory(list, "zzz", "X", "", 1)).toEqual({ ok: false });
    expect(planRenameCategory(list, "a", "b".repeat(41), "", 1)).toEqual({
      ok: false,
      message: "Category names can be up to 40 characters."
    });
    expect(planRenameCategory(list, "a", "wedding", "", 1)).toEqual({
      ok: false,
      message: "Another category already has that name."
    });
  });
});
