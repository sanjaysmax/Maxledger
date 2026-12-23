// @vitest-environment jsdom
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { click, render, unmountAll } from "../testing/render";
import CashEventForm from "./CashEventForm";

afterEach(unmountAll);

// The client picker has its own Add button, so look beside the member name box.
const addMemberButton = () =>
  document.querySelector("#cash-new-member")?.parentElement?.querySelector("button");

function show() {
  const onToggleMember = vi.fn();
  const onAddTeamMember = vi.fn();
  const form = {
    editingId: "e1",
    eventName: "Wedding",
    setEventName: vi.fn(),
    eventDate: "2026-12-20",
    setEventDate: vi.fn(),
    expectedDate: "",
    setExpectedDate: vi.fn(),
    location: "",
    setLocation: vi.fn(),
    category: "",
    setCategory: vi.fn(),
    customCategory: "",
    setCustomCategory: vi.fn(),
    inTime: "",
    setInTime: vi.fn(),
    outTime: "",
    setOutTime: vi.fn(),
    notes: "",
    setNotes: vi.fn(),
    split: "custom",
    setSplit: vi.fn(),
    total: "",
    setTotal: vi.fn(),
    customTotal: 300,
    selectedClients: [],
    setSelectedClients: vi.fn(),
    selected: ["m1"],
    amounts: { m1: "300" },
    setAmounts: vi.fn(),
    memberSearch: "",
    setMemberSearch: vi.fn(),
    newMemberName: "",
    setNewMemberName: vi.fn(),
    addTeamMember: onAddTeamMember,
    toggleMember: onToggleMember,
    saveEvent: vi.fn(),
    resetForm: vi.fn()
  } as unknown as ComponentProps<typeof CashEventForm>["form"];
  const props: ComponentProps<typeof CashEventForm> = {
    form,
    categoryChoices: [],
    categoryLabel: name => name,
    eventClients: [],
    onCreateClient: vi.fn(),
    teamMembers: [
      { id: "m1", name: "Ravi" },
      { id: "m2", name: "Meena" }
    ] as ComponentProps<typeof CashEventForm>["teamMembers"]
  };
  render(<CashEventForm {...props} />);
  return { onToggleMember, onAddTeamMember };
}

describe("CashEventForm", () => {
  // The member list once lost its styles because this wrapper was missing.
  it("keeps the member list and Add button inside .client-picker", () => {
    show();
    const boxes = document.querySelectorAll('input[type="checkbox"]');
    expect(boxes).toHaveLength(2);
    boxes.forEach(box => expect(box.closest(".client-picker")).not.toBeNull());
    expect(addMemberButton()?.closest(".client-picker")).not.toBeNull();
  });

  it("asks for an amount only for selected members", () => {
    show();
    expect(document.querySelector('[aria-label="Allocation for Ravi"]')).not.toBeNull();
    expect(document.querySelector('[aria-label="Allocation for Meena"]')).toBeNull();
  });

  it("selects a member and adds a new one", async () => {
    const { onToggleMember, onAddTeamMember } = show();
    await click(document.querySelectorAll('input[type="checkbox"]')[1]);
    await click(addMemberButton());
    expect(onToggleMember).toHaveBeenCalledWith("m2");
    expect(onAddTeamMember).toHaveBeenCalledOnce();
  });
});
