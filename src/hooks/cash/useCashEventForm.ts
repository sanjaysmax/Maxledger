import { useMemo, useState, type FormEvent } from "react";
import {
  planSaveEvent,
  eventToFormValues,
  type EventFormValues
} from "../../services/cash/cashEventEdits";
import { planAddTeamMember } from "../../services/cash/cashListEdits";
import { today } from "../../services/money/format";
import { sumMoney } from "../../services/money/money";
import { showToast } from "../../services/ui/toast";
import type { CashDistribution, TeamMember } from "../../types";
import { useFields, type SetField } from "./useFields";

const makeId = () => crypto.randomUUID();

const blankEvent = (): EventFormValues => ({
  eventName: "",
  eventDate: today(),
  expectedDate: "",
  selectedClients: [],
  location: "",
  category: "",
  customCategory: "",
  inTime: "",
  outTime: "",
  notes: "",
  split: "equal",
  total: "",
  selected: [],
  amounts: {}
});

/** Typed text that helps pick members and is not saved with the event. */
const blankMember = () => ({ newName: "", search: "" });

type MemberDraft = ReturnType<typeof blankMember>;

/** What the event form may use. */
export interface CashEventFormState {
  formOpen: boolean;
  editingId: string | null;
  /** Everything saved with the event, changed with `set`. */
  values: EventFormValues;
  set: SetField<EventFormValues>;
  member: MemberDraft;
  setMember: SetField<MemberDraft>;
  customTotal: number;
  resetForm: () => void;
  startNew: () => void;
  toggleMember: (id: string) => void;
  addTeamMember: () => void;
  openEditEvent: (event: CashDistribution) => void;
  saveEvent: (event: FormEvent<HTMLFormElement>) => void;
}

/** The add / edit event form: what is typed, and opening, saving and closing it. */
export function useCashEventForm({
  distributions,
  teamMembers,
  categoryChoices,
  onDistributionsChange,
  onTeamMembersChange
}: {
  distributions: CashDistribution[];
  teamMembers: TeamMember[];
  categoryChoices: string[];
  onDistributionsChange: (items: CashDistribution[]) => void;
  onTeamMembersChange: (items: TeamMember[]) => void;
}): CashEventFormState {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [values, set, setValues] = useFields(blankEvent);
  const [member, setMember] = useFields(blankMember);
  const { selected, amounts } = values;

  function resetForm() {
    setFormOpen(false);
    setEditingId(null);
    setValues(blankEvent());
    setMember("newName", "");
    setMember("search", "");
  }

  function startNew() {
    resetForm();
    setFormOpen(true);
  }

  function toggleMember(id: string) {
    set("selected", previous =>
      previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]
    );
  }

  function addTeamMember() {
    const plan = planAddTeamMember(teamMembers, member.newName, Date.now(), makeId());

    if (!plan.ok) {
      if (plan.message) showToast(plan.message);
      return;
    }

    onTeamMembersChange(plan.members);
    set("selected", previous => [...previous, plan.member.id]);
    setMember("newName", "");
  }

  function openEditEvent(event: CashDistribution) {
    setEditingId(event.id);
    setValues(eventToFormValues(event, today()));
    setFormOpen(true);
  }

  // In Custom Amount mode the total is always the sum of the member amounts,
  // so adding or changing a person never causes a mismatch.
  const customTotal = useMemo(
    () => sumMoney(selected.map(id => Number(amounts[id]) || 0)),
    [selected, amounts]
  );

  function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const plan = planSaveEvent({
      form: values,
      editingId,
      distributions,
      teamMembers,
      categoryChoices,
      now: Date.now(),
      makeId
    });

    if (plan.kind === "invalid") {
      showToast(plan.message);
      return;
    }

    onDistributionsChange(plan.distributions);
    resetForm();
  }

  return {
    formOpen,
    editingId,
    /** Everything saved with the event, changed with `set`. */
    values,
    set,
    member,
    setMember,
    customTotal,
    resetForm,
    startNew,
    toggleMember,
    addTeamMember,
    openEditEvent,
    saveEvent
  };
}
