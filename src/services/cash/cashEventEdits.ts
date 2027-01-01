import type { CashDistribution, DistributionMember, TeamMember } from "../../types";
import { parseAllocation, splitEqually } from "../money/amountInput";
import { joinClients, splitClients } from "./clientList";
import { eventAllocated, memberPaid } from "./distributionMath";
import { CUSTOM_OPTION, resolveCategory } from "./eventCategories";
import { money } from "../money/format";
import { round2 } from "../money/money";
import { isValidIsoDate, parseMoney } from "../money/validation";

/**
 * The rules for the Cash Distribution add/edit event form. They only decide:
 * the screen keeps its own typed text, toasts, saving and closing.
 */

export type SplitMode = "equal" | "custom";

/** Everything typed into the event form, as the screen holds it. */
export interface EventFormValues {
  eventName: string;
  eventDate: string;
  expectedDate: string;
  selectedClients: string[];
  location: string;
  category: string;
  customCategory: string;
  inTime: string;
  outTime: string;
  notes: string;
  split: SplitMode;
  total: string;
  selected: string[];
  amounts: Record<string, string>;
}

/** The form values for editing a saved event (Custom Amount mode, as before). */
export function eventToFormValues(
  event: CashDistribution,
  fallbackDate: string
): EventFormValues {
  return {
    eventName: event.eventName,
    eventDate: event.eventAttendedDate || fallbackDate,
    expectedDate: event.expectedPaymentDate || "",
    selectedClients: splitClients(event.clientName),
    location: event.location || "",
    category: event.category || "",
    customCategory: "",
    inTime: event.inTime || "",
    outTime: event.outTime || "",
    notes: event.notes || "",
    split: "custom",
    total: String(eventAllocated(event)),
    selected: event.members.map(member => member.teamMemberId),
    amounts: Object.fromEntries(
      event.members.map(member => [member.teamMemberId, String(member.allocatedAmount)])
    )
  };
}

export type SaveEventPlan =
  /** Something is missing or wrong: show the message and keep the form open. */
  | { kind: "invalid"; message: string }
  /** The new list, with the event added first or replaced in place. */
  | { kind: "saved"; distributions: CashDistribution[] };

export function planSaveEvent(input: {
  form: EventFormValues;
  /** The id of the event being edited, or null for a new one. */
  editingId: string | null;
  distributions: CashDistribution[];
  teamMembers: TeamMember[];
  /** Category names already known, so a typed name takes the saved spelling. */
  categoryChoices: string[];
  now: number;
  makeId: () => string;
}): SaveEventPlan {
  const { form, editingId, distributions, teamMembers, categoryChoices, now, makeId } =
    input;

  const {
    eventName,
    eventDate,
    expectedDate,
    selectedClients,
    location,
    category,
    customCategory,
    inTime,
    outTime,
    notes,
    split,
    total,
    selected,
    amounts
  } = form;

  if (!eventName.trim()) {
    return { kind: "invalid", message: "Enter an event name." };
  }

  if (!eventDate) {
    return { kind: "invalid", message: "Choose the event date." };
  }

  if (expectedDate && !isValidIsoDate(expectedDate)) {
    return {
      kind: "invalid",
      message: "Enter a valid expected payment date, or clear it."
    };
  }

  if (category === CUSTOM_OPTION && !customCategory.trim()) {
    return {
      kind: "invalid",
      message: "Enter a name for the custom category, or pick another one."
    };
  }

  if (selected.length === 0) {
    return { kind: "invalid", message: "Select at least one team member." };
  }

  const allocationAmounts: Record<string, number> = {};

  if (split === "equal") {
    const totalValue = parseMoney(total);

    if (totalValue === null) {
      return { kind: "invalid", message: "Enter a valid total amount for equal split." };
    }

    const shares = splitEqually(totalValue, selected.length);

    if (!shares) {
      return {
        kind: "invalid",
        message: "That total is too small to split between everyone selected."
      };
    }

    selected.forEach((id, index) => {
      allocationAmounts[id] = shares[index];
    });
  } else {
    for (const id of selected) {
      const value = parseAllocation(amounts[id] ?? "");

      if (value === null) {
        return {
          kind: "invalid",
          message: "Enter an allocation above 0 for each selected member."
        };
      }

      allocationAmounts[id] = value;
    }
  }

  const existing = editingId
    ? distributions.find(item => item.id === editingId)
    : undefined;

  // Removing a paid member would delete their payments, and any wallet expense.
  const removedPaid = existing?.members.find(
    member => !selected.includes(member.teamMemberId) && memberPaid(member) > 0
  );

  if (removedPaid) {
    return {
      kind: "invalid",
      message: `${removedPaid.memberName} has payments of ${money(memberPaid(removedPaid))} in this event. Delete those payments before removing them.`
    };
  }

  const members: DistributionMember[] = selected.map(id => {
    const oldMember = existing?.members.find(member => member.teamMemberId === id);

    const person = teamMembers.find(member => member.id === id);

    const allocatedAmount = round2(allocationAmounts[id] || 0);

    return {
      id: oldMember?.id || makeId(),
      teamMemberId: id,
      memberName: person?.name || oldMember?.memberName || "Unknown member",
      allocatedAmount,
      payments: oldMember?.payments || [],
      // Stamped only when the amount changes, so saving the form for another
      // reason cannot beat an amount changed on a second phone.
      updatedAt:
        oldMember?.allocatedAmount === allocatedAmount ? oldMember.updatedAt : now
    };
  });

  // Only a lowered amount is refused, so an already overpaid event can still be saved.
  const belowPaid = members.find(member => {
    const before = existing?.members.find(item => item.id === member.id);

    return (
      before !== undefined &&
      member.allocatedAmount < before.allocatedAmount &&
      member.allocatedAmount < memberPaid(member)
    );
  });

  if (belowPaid) {
    return {
      kind: "invalid",
      message: `${belowPaid.memberName} has already been paid ${money(memberPaid(belowPaid))}. Their amount cannot be lowered below that.`
    };
  }

  const savedEvent: CashDistribution = {
    id: editingId || makeId(),
    eventName: eventName.trim(),
    eventAttendedDate: eventDate,
    expectedPaymentDate: expectedDate || undefined,
    clientName: joinClients(selectedClients) || undefined,
    location: location.trim() || undefined,
    category: resolveCategory(category, customCategory, categoryChoices),
    inTime: inTime || undefined,
    outTime: outTime || undefined,
    members,
    notes: notes.trim() || undefined,
    createdAt: existing?.createdAt || now,
    updatedAt: now
  };

  return {
    kind: "saved",
    distributions: existing
      ? distributions.map(item => (item.id === existing.id ? savedEvent : item))
      : [savedEvent, ...distributions]
  };
}
