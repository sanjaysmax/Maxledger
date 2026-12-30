import { describe, expect, it } from "vitest";
import type { CashDistribution, DistributionMember, TeamMember } from "../../types";
import { CUSTOM_OPTION } from "./eventCategories";
import { money } from "../money/format";
import { eventToFormValues, planSaveEvent, type EventFormValues } from "./cashEventEdits";

const team = (id: string, name: string): TeamMember => ({
  id,
  name,
  createdAt: 1,
  updatedAt: 1
});

const TEAM = [team("t1", "Asha"), team("t2", "Ravi"), team("t3", "Meena")];

const form = (overrides: Partial<EventFormValues> = {}): EventFormValues => ({
  eventName: "Wedding",
  eventDate: "2026-12-10",
  expectedDate: "",
  selectedClients: [],
  location: "",
  category: "",
  customCategory: "",
  inTime: "",
  outTime: "",
  notes: "",
  split: "equal",
  total: "1000",
  selected: ["t1", "t2"],
  amounts: {},
  ...overrides
});

const counter = () => {
  let n = 0;
  return () => `id-${(n += 1)}`;
};

const run = (
  overrides: Partial<EventFormValues> = {},
  extra: Partial<Parameters<typeof planSaveEvent>[0]> = {}
) =>
  planSaveEvent({
    form: form(overrides),
    editingId: null,
    distributions: [],
    teamMembers: TEAM,
    categoryChoices: ["Wedding", "Gala"],
    now: 5000,
    makeId: counter(),
    ...extra
  });

const invalidMessage = (plan: ReturnType<typeof run>) =>
  plan.kind === "invalid" ? plan.message : "(not invalid)";

const savedList = (plan: ReturnType<typeof run>): CashDistribution[] => {
  if (plan.kind !== "saved") throw new Error(`expected saved, got ${plan.kind}`);
  return plan.distributions;
};

describe("planSaveEvent: checks before saving", () => {
  it("asks for an event name (spaces only do not count)", () => {
    expect(invalidMessage(run({ eventName: "   " }))).toBe("Enter an event name.");
  });

  it("asks for the event date", () => {
    expect(invalidMessage(run({ eventDate: "" }))).toBe("Choose the event date.");
  });

  it("refuses an impossible expected payment date but allows it empty", () => {
    expect(invalidMessage(run({ expectedDate: "2026-02-30" }))).toBe(
      "Enter a valid expected payment date, or clear it."
    );
    expect(run({ expectedDate: "" }).kind).toBe("saved");
    expect(run({ expectedDate: "2026-12-20" }).kind).toBe("saved");
  });

  it("refuses a custom category with no name", () => {
    expect(invalidMessage(run({ category: CUSTOM_OPTION, customCategory: "  " }))).toBe(
      "Enter a name for the custom category, or pick another one."
    );
  });

  it("needs at least one team member", () => {
    expect(invalidMessage(run({ selected: [] }))).toBe(
      "Select at least one team member."
    );
  });

  it("checks in the same order as the form reads: name before date before members", () => {
    expect(invalidMessage(run({ eventName: "", eventDate: "", selected: [] }))).toBe(
      "Enter an event name."
    );
    expect(invalidMessage(run({ eventDate: "", selected: [] }))).toBe(
      "Choose the event date."
    );
  });
});

describe("planSaveEvent: equal split", () => {
  it("refuses a total that is not an amount", () => {
    expect(invalidMessage(run({ total: "abc" }))).toBe(
      "Enter a valid total amount for equal split."
    );
    expect(invalidMessage(run({ total: "" }))).toBe(
      "Enter a valid total amount for equal split."
    );
  });

  it("refuses a total too small to split", () => {
    expect(invalidMessage(run({ total: "0.01" }))).toBe(
      "That total is too small to split between everyone selected."
    );
  });

  it("gives the leftover paisa to the first person: 1000 between 3 is 333.34, 333.33, 333.33", () => {
    const [saved] = savedList(run({ total: "1000", selected: ["t1", "t2", "t3"] }));

    expect(saved.members.map(m => m.allocatedAmount)).toEqual([333.34, 333.33, 333.33]);
  });
});

describe("planSaveEvent: custom amounts", () => {
  it("refuses an empty, zero or text allocation", () => {
    const message = "Enter an allocation above 0 for each selected member.";

    expect(invalidMessage(run({ split: "custom", amounts: { t1: "500" } }))).toBe(
      message
    );
    expect(
      invalidMessage(run({ split: "custom", amounts: { t1: "500", t2: "0" } }))
    ).toBe(message);
    expect(
      invalidMessage(run({ split: "custom", amounts: { t1: "500", t2: "x" } }))
    ).toBe(message);
  });

  it("saves each person's own amount and ignores the total box", () => {
    const [saved] = savedList(
      run({ split: "custom", total: "1", amounts: { t1: "700.5", t2: "299.5" } })
    );

    expect(saved.members.map(m => m.allocatedAmount)).toEqual([700.5, 299.5]);
  });

  it("ignores amounts typed for people who are no longer selected", () => {
    const [saved] = savedList(
      run({ split: "custom", selected: ["t2"], amounts: { t1: "9", t2: "250" } })
    );

    expect(saved.members).toHaveLength(1);
    expect(saved.members[0].teamMemberId).toBe("t2");
    expect(saved.members[0].allocatedAmount).toBe(250);
  });
});

describe("planSaveEvent: a new event", () => {
  it("puts the new event first and leaves the others as they were", () => {
    const old: CashDistribution = {
      id: "old",
      eventName: "Old",
      eventAttendedDate: "2026-01-01",
      members: [],
      createdAt: 1,
      updatedAt: 1
    };

    const list = savedList(run({}, { distributions: [old] }));

    expect(list).toHaveLength(2);
    expect(list[0].eventName).toBe("Wedding");
    expect(list[1]).toBe(old);
  });

  it("does not change the list it was given", () => {
    const original: CashDistribution[] = [];
    run({}, { distributions: original });

    expect(original).toEqual([]);
  });

  it("trims text, drops empty optional fields and stamps both times with now", () => {
    const [saved] = savedList(
      run({ eventName: "  Gala night ", location: "  ", notes: " ", inTime: "" })
    );

    expect(saved).toMatchObject({
      eventName: "Gala night",
      eventAttendedDate: "2026-12-10",
      createdAt: 5000,
      updatedAt: 5000
    });
    expect(saved.location).toBeUndefined();
    expect(saved.notes).toBeUndefined();
    expect(saved.inTime).toBeUndefined();
    expect(saved.outTime).toBeUndefined();
    expect(saved.expectedPaymentDate).toBeUndefined();
    expect(saved.clientName).toBeUndefined();
    expect(saved.category).toBeUndefined();
  });

  it("keeps filled optional fields", () => {
    const [saved] = savedList(
      run({
        location: " Hall 2 ",
        notes: " bring cables ",
        inTime: "09:00",
        outTime: "17:30",
        expectedDate: "2026-12-20"
      })
    );

    expect(saved).toMatchObject({
      location: "Hall 2",
      notes: "bring cables",
      inTime: "09:00",
      outTime: "17:30",
      expectedPaymentDate: "2026-12-20"
    });
  });

  it("joins clients with a comma and a space", () => {
    const [saved] = savedList(run({ selectedClients: ["Acme", "Zed"] }));

    expect(saved.clientName).toBe("Acme, Zed");
  });

  it("matches a typed custom category to a known one ignoring capitals", () => {
    const [saved] = savedList(run({ category: CUSTOM_OPTION, customCategory: "gala" }));

    expect(saved.category).toBe("Gala");
  });

  it("starts every member with no payments and the team's current name", () => {
    const [saved] = savedList(run({}));

    expect(saved.members.map(m => m.memberName)).toEqual(["Asha", "Ravi"]);
    expect(saved.members.every(m => m.payments?.length === 0)).toBe(true);
  });

  it("makes member ids first and the event id last", () => {
    const [saved] = savedList(run({}));

    expect(saved.members.map(m => m.id)).toEqual(["id-1", "id-2"]);
    expect(saved.id).toBe("id-3");
  });

  it("calls a person who is neither in the team nor in the event 'Unknown member'", () => {
    const [saved] = savedList(run({ selected: ["gone"], total: "100" }));

    expect(saved.members[0].memberName).toBe("Unknown member");
  });
});

describe("planSaveEvent: editing an event", () => {
  const oldMember = (id: string, teamMemberId: string, name: string, paid: number) =>
    ({
      id,
      teamMemberId,
      memberName: name,
      allocatedAmount: 500,
      payments: [{ id: `p-${id}`, amount: paid, paidDate: "2026-12-01", createdAt: 2 }]
    }) satisfies DistributionMember;

  const existing: CashDistribution = {
    id: "e1",
    eventName: "Before",
    eventAttendedDate: "2026-11-01",
    members: [
      oldMember("m1", "t1", "Asha", 200),
      // Unpaid, so tests can untick them: a paid member cannot be removed.
      { ...oldMember("m9", "t9", "Left Team", 50), payments: [] }
    ],
    createdAt: 111,
    updatedAt: 222
  };

  const other: CashDistribution = { ...existing, id: "e2", eventName: "Other" };

  it("replaces the event in place and keeps its id and created time", () => {
    const list = savedList(
      run(
        { eventName: "After", selected: ["t1"], split: "custom", amounts: { t1: "800" } },
        { editingId: "e1", distributions: [existing, other] }
      )
    );

    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({
      id: "e1",
      eventName: "After",
      createdAt: 111,
      updatedAt: 5000
    });
    expect(list[1]).toBe(other);
  });

  it("keeps the member's id and payment history, and changes only the amount", () => {
    const [saved] = savedList(
      run(
        { selected: ["t1"], split: "custom", amounts: { t1: "800" } },
        { editingId: "e1", distributions: [existing] }
      )
    );

    expect(saved.members).toHaveLength(1);
    expect(saved.members[0].id).toBe("m1");
    expect(saved.members[0].allocatedAmount).toBe(800);
    expect(saved.members[0].payments).toEqual(existing.members[0].payments);
  });

  it("drops a person who was unselected", () => {
    const [saved] = savedList(
      run(
        { selected: ["t1"], split: "custom", amounts: { t1: "800" } },
        { editingId: "e1", distributions: [existing] }
      )
    );

    expect(saved.members.some(m => m.teamMemberId === "t9")).toBe(false);
  });

  it("keeps the old name for a person who has left the team list", () => {
    const [saved] = savedList(
      run(
        { selected: ["t9"], split: "custom", amounts: { t9: "50" } },
        {
          editingId: "e1",
          distributions: [
            { ...existing, members: [oldMember("m9", "t9", "Left Team", 50)] }
          ]
        }
      )
    );

    expect(saved.members[0].memberName).toBe("Left Team");
    expect(saved.members[0].id).toBe("m9");
    expect(saved.members[0].payments).toHaveLength(1);
  });

  it("adds a newly selected person with a fresh id and no payments", () => {
    const [saved] = savedList(
      run(
        { selected: ["t1", "t2"], split: "custom", amounts: { t1: "500", t2: "300" } },
        { editingId: "e1", distributions: [existing] }
      )
    );

    expect(saved.members[0].id).toBe("m1");
    expect(saved.members[1].id).toBe("id-1");
    expect(saved.members[1].payments).toEqual([]);
  });

  it("does not make a new member id for someone already in the event", () => {
    const ids = counter();
    const plan = run(
      { selected: ["t1"], split: "custom", amounts: { t1: "800" } },
      { editingId: "e1", distributions: [existing], makeId: ids }
    );

    expect(savedList(plan)[0].id).toBe("e1");
    expect(ids()).toBe("id-1");
  });

  it("puts the event first when the edited id is no longer in the list", () => {
    const list = savedList(run({}, { editingId: "vanished", distributions: [other] }));

    expect(list).toHaveLength(2);
    expect(list[0].id).toBe("vanished");
    expect(list[1]).toBe(other);
  });
});

describe("planSaveEvent: removing someone who has been paid", () => {
  const paid: DistributionMember = {
    id: "m1",
    teamMemberId: "t1",
    memberName: "Asha",
    allocatedAmount: 500,
    payments: [
      { id: "p1", amount: 200, paidDate: "2026-12-01", createdAt: 2 },
      { id: "p2", amount: 100, paidDate: "2026-12-02", createdAt: 3 }
    ]
  };
  const unpaid: DistributionMember = {
    id: "m2",
    teamMemberId: "t2",
    memberName: "Ravi",
    allocatedAmount: 500,
    payments: []
  };
  const event: CashDistribution = {
    id: "e1",
    eventName: "Wedding",
    eventAttendedDate: "2026-12-10",
    members: [paid, unpaid],
    createdAt: 1,
    updatedAt: 1
  };
  const edit = (selected: string[]) =>
    run(
      { selected, split: "custom", amounts: { t1: "500", t2: "500" } },
      { editingId: "e1", distributions: [event] }
    );

  it("refuses, naming the person and the amount", () => {
    expect(invalidMessage(edit(["t2"]))).toBe(
      `Asha has payments of ${money(300)} in this event. Delete those payments before removing them.`
    );
  });

  it("still removes someone with no payments", () => {
    expect(savedList(edit(["t1"]))[0].members).toEqual([paid]);
  });
});

describe("planSaveEvent: lowering an amount below what was paid", () => {
  const event = (allocatedAmount: number, paid: number): CashDistribution => ({
    id: "e1",
    eventName: "Wedding",
    eventAttendedDate: "2026-12-10",
    members: [
      {
        id: "m1",
        teamMemberId: "t1",
        memberName: "Asha",
        allocatedAmount,
        payments: [{ id: "p1", amount: paid, paidDate: "2026-12-01", createdAt: 2 }]
      }
    ],
    createdAt: 1,
    updatedAt: 1
  });
  const save = (from: CashDistribution, amount: string) =>
    run(
      { selected: ["t1"], split: "custom", amounts: { t1: amount } },
      { editingId: "e1", distributions: [from] }
    );

  it("refuses, naming the person and the amount paid", () => {
    expect(invalidMessage(save(event(1000, 800), "100"))).toBe(
      `Asha has already been paid ${money(800)}. Their amount cannot be lowered below that.`
    );
  });

  it("refuses the same through an equal split", () => {
    const plan = run(
      { selected: ["t1"], split: "equal", total: "100" },
      { editingId: "e1", distributions: [event(1000, 800)] }
    );

    expect(plan.kind).toBe("invalid");
  });

  it("allows lowering to exactly what was paid", () => {
    expect(save(event(1000, 800), "800").kind).toBe("saved");
  });

  it("still saves an already overpaid event when the amount is kept or raised", () => {
    expect(save(event(1000, 2000), "1000").kind).toBe("saved");
    expect(save(event(1000, 2000), "1500").kind).toBe("saved");
    expect(save(event(1000, 2000), "900").kind).toBe("invalid");
  });
});

describe("eventToFormValues", () => {
  const event: CashDistribution = {
    id: "e1",
    eventName: "Gala",
    eventAttendedDate: "2026-11-05",
    expectedPaymentDate: "2026-12-05",
    clientName: "Acme, Zed",
    location: "Hall",
    category: "Gala",
    inTime: "09:00",
    outTime: "18:00",
    notes: "n",
    members: [
      {
        id: "m1",
        teamMemberId: "t1",
        memberName: "Asha",
        allocatedAmount: 700.5,
        payments: []
      },
      {
        id: "m2",
        teamMemberId: "t2",
        memberName: "Ravi",
        allocatedAmount: 299.5,
        payments: []
      }
    ],
    createdAt: 1,
    updatedAt: 1
  };

  it("fills every field and switches to custom amounts", () => {
    expect(eventToFormValues(event, "2026-12-19")).toEqual({
      eventName: "Gala",
      eventDate: "2026-11-05",
      expectedDate: "2026-12-05",
      selectedClients: ["Acme", "Zed"],
      location: "Hall",
      category: "Gala",
      customCategory: "",
      inTime: "09:00",
      outTime: "18:00",
      notes: "n",
      split: "custom",
      total: "1000",
      selected: ["t1", "t2"],
      amounts: { t1: "700.5", t2: "299.5" }
    });
  });

  it("uses empty text for missing optional fields and the fallback date for a missing event date", () => {
    const bare: CashDistribution = {
      id: "e2",
      eventName: "Bare",
      eventAttendedDate: "",
      members: [],
      createdAt: 1,
      updatedAt: 1
    };

    expect(eventToFormValues(bare, "2026-12-19")).toMatchObject({
      eventDate: "2026-12-19",
      expectedDate: "",
      selectedClients: [],
      location: "",
      category: "",
      inTime: "",
      outTime: "",
      notes: "",
      total: "0",
      selected: [],
      amounts: {}
    });
  });
});
