import { useMemo, useState, type FormEvent } from "react";
import {
  planSaveEvent,
  eventToFormValues,
  type SplitMode
} from "../services/cashEventEdits";
import { planAddTeamMember } from "../services/cashListEdits";
import { today } from "../services/format";
import { sumMoney } from "../services/money";
import { showToast } from "../services/toast";
import type { CashDistribution, TeamMember } from "../types";

const makeId = () => crypto.randomUUID();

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
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [eventName, setEventName] = useState("");
  const [eventDate, setEventDate] = useState(today());
  const [expectedDate, setExpectedDate] = useState("");
  const [selectedClients, setSelectedClients] = useState<string[]>([]);
  const [location, setLocation] = useState("");
  const [category, setCategory] = useState("");
  const [customCategory, setCustomCategory] = useState("");
  const [inTime, setInTime] = useState("");
  const [outTime, setOutTime] = useState("");
  const [notes, setNotes] = useState("");

  const [split, setSplit] = useState<SplitMode>("equal");
  const [total, setTotal] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [amounts, setAmounts] = useState<Record<string, string>>({});

  const [newMemberName, setNewMemberName] = useState("");
  const [memberSearch, setMemberSearch] = useState("");

  function resetForm() {
    setFormOpen(false);
    setEditingId(null);
    setEventName("");
    setEventDate(today());
    setExpectedDate("");
    setSelectedClients([]);
    setLocation("");
    setCategory("");
    setCustomCategory("");
    setInTime("");
    setOutTime("");
    setNotes("");
    setSplit("equal");
    setTotal("");
    setSelected([]);
    setAmounts({});
    setNewMemberName("");
    setMemberSearch("");
  }

  function startNew() {
    resetForm();
    setFormOpen(true);
  }

  function toggleMember(id: string) {
    setSelected(previous =>
      previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id]
    );
  }

  function addTeamMember() {
    const plan = planAddTeamMember(teamMembers, newMemberName, Date.now(), makeId());

    if (!plan.ok) {
      if (plan.message) showToast(plan.message);
      return;
    }

    onTeamMembersChange(plan.members);
    setSelected(previous => [...previous, plan.member.id]);
    setNewMemberName("");
  }

  function openEditEvent(event: CashDistribution) {
    const values = eventToFormValues(event, today());

    setEditingId(event.id);
    setEventName(values.eventName);
    setEventDate(values.eventDate);
    setExpectedDate(values.expectedDate);
    setSelectedClients(values.selectedClients);
    setLocation(values.location);
    setCategory(values.category);
    setCustomCategory(values.customCategory);
    setInTime(values.inTime);
    setOutTime(values.outTime);
    setNotes(values.notes);
    setSelected(values.selected);
    setAmounts(values.amounts);
    setTotal(values.total);
    setSplit(values.split);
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
      form: {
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
      },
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
    setFormOpen,
    editingId,
    setEditingId,
    eventName,
    setEventName,
    eventDate,
    setEventDate,
    expectedDate,
    setExpectedDate,
    selectedClients,
    setSelectedClients,
    location,
    setLocation,
    category,
    setCategory,
    customCategory,
    setCustomCategory,
    inTime,
    setInTime,
    outTime,
    setOutTime,
    notes,
    setNotes,
    split,
    setSplit,
    total,
    setTotal,
    selected,
    setSelected,
    amounts,
    setAmounts,
    newMemberName,
    setNewMemberName,
    memberSearch,
    setMemberSearch,
    customTotal,
    resetForm,
    startNew,
    toggleMember,
    addTeamMember,
    openEditEvent,
    saveEvent
  };
}
