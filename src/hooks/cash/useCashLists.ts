import { useMemo, type Dispatch, type SetStateAction } from "react";
import {
  planAddCategory,
  planAddClient,
  planRenameCategory,
  planRenameClient,
  planRenameTeamMember
} from "../../services/cash/cashListEdits";
import { confirmAction } from "../../services/ui/confirm";
import {
  clearCategoryOnEvents,
  countEventsByCategory,
  renameCategoryOnEvents
} from "../../services/cash/eventCategories";
import {
  countEventsByClient,
  renameClientOnEvents
} from "../../services/cash/eventClients";
import { showToast } from "../../services/ui/toast";
import type {
  CashDistribution,
  EventCategory,
  EventClient,
  PendingPayment,
  TeamMember
} from "../../types";
import { makeId } from "../../services/data/ids";
import { useLatest } from "../shared/useLatest";

/** Adding, renaming and deleting team members, clients and event categories. */
export function useCashLists({
  distributions,
  teamMembers,
  eventCategories,
  eventClients,
  pendingPayments,
  onCategoriesChange,
  onClientsChange,
  onTeamMembersChange,
  setSelected,
  setSelectedClients,
  category,
  setCategory,
  categoryFilter,
  setCategoryFilter
}: {
  distributions: CashDistribution[];
  teamMembers: TeamMember[];
  eventCategories: EventCategory[];
  eventClients: EventClient[];
  pendingPayments: PendingPayment[];
  onCategoriesChange: (
    categories: EventCategory[],
    distributions: CashDistribution[]
  ) => void;
  onClientsChange: (
    clients: EventClient[],
    distributions: CashDistribution[],
    payments?: PendingPayment[]
  ) => void;
  onTeamMembersChange: (items: TeamMember[]) => void;
  setSelected: Dispatch<SetStateAction<string[]>>;
  setSelectedClients: Dispatch<SetStateAction<string[]>>;
  category: string;
  setCategory: Dispatch<SetStateAction<string>>;
  categoryFilter: string;
  setCategoryFilter: Dispatch<SetStateAction<string>>;
}) {
  const latest = useLatest({
    distributions,
    teamMembers,
    eventCategories,
    eventClients,
    categoryFilter,
    category,
    onCategoriesChange,
    onClientsChange,
    onTeamMembersChange
  });

  const categoryCounts = useMemo(
    () => countEventsByCategory(distributions),
    [distributions]
  );

  const clientCounts = useMemo(() => countEventsByClient(distributions), [distributions]);

  function saveTeamMemberEdit(id: string, name: string): boolean {
    const plan = planRenameTeamMember(teamMembers, id, name, Date.now());

    if (!plan.ok) {
      if (plan.message) showToast(plan.message);
      return false;
    }

    onTeamMembersChange(plan.members);
    return true;
  }

  async function deleteTeamMember(id: string) {
    const member = teamMembers.find(item => item.id === id);
    if (!member) return;

    if (
      !(await confirmAction(
        `Delete ${member.name} from the team list? Existing event history will remain.`,
        { title: "Delete team member", confirmLabel: "Delete", danger: true }
      ))
    )
      return;

    const now = latest.current;
    now.onTeamMembersChange(now.teamMembers.filter(item => item.id !== id));

    setSelected(previous => previous.filter(item => item !== id));
  }

  function addClient(name: string): boolean {
    const plan = planAddClient(eventClients, name, Date.now(), makeId());

    if (!plan.ok) {
      if (plan.message) showToast(plan.message);
      return false;
    }

    onClientsChange(plan.clients, distributions);
    return true;
  }

  // A client typed into the event form's picker is saved to the client list.
  function createClientFromForm(name: string) {
    const now = Date.now();
    onClientsChange(
      [...eventClients, { id: makeId(), name, createdAt: now, updatedAt: now }],
      distributions
    );
  }

  function saveClientEdit(id: string, name: string): boolean {
    const now = Date.now();
    const plan = planRenameClient(eventClients, id, name, now);

    if (!plan.ok) {
      if (plan.message) showToast(plan.message);
      return false;
    }

    onClientsChange(
      plan.clients,
      renameClientOnEvents(distributions, plan.oldName, plan.name, now),
      renameClientOnEvents(pendingPayments, plan.oldName, plan.name, now)
    );

    setSelectedClients(previous =>
      previous.map(item =>
        item.toLowerCase() === plan.oldName.toLowerCase() ? plan.name : item
      )
    );

    return true;
  }

  async function deleteClient(id: string) {
    const item = eventClients.find(entry => entry.id === id);
    if (!item) return;

    if (
      !(await confirmAction(
        `Delete ${item.name} from the client list? Existing events keep the name.`,
        { title: "Delete client", confirmLabel: "Delete", danger: true }
      ))
    )
      return;

    const now = latest.current;
    now.onClientsChange(
      now.eventClients.filter(entry => entry.id !== id),
      now.distributions
    );
  }

  function addCategory(name: string, emoji: string): boolean {
    const plan = planAddCategory(eventCategories, name, emoji, Date.now(), makeId());

    if (!plan.ok) {
      if (plan.message) showToast(plan.message);
      return false;
    }

    onCategoriesChange(plan.categories, distributions);
    return true;
  }

  function saveCategoryEdit(id: string, name: string, emoji: string): boolean {
    const now = Date.now();
    const plan = planRenameCategory(eventCategories, id, name, emoji, now);

    if (!plan.ok) {
      if (plan.message) showToast(plan.message);
      return false;
    }

    onCategoriesChange(
      plan.categories,
      renameCategoryOnEvents(distributions, plan.oldName, plan.name, now)
    );

    if (categoryFilter.toLowerCase() === plan.oldName.toLowerCase()) {
      setCategoryFilter(plan.name);
    }

    return true;
  }

  async function deleteCategory(id: string) {
    const item = eventCategories.find(entry => entry.id === id);
    if (!item) return;

    const used = categoryCounts.get(item.name.toLowerCase()) || 0;

    if (
      !(await confirmAction(
        used > 0
          ? `Delete the "${item.name}" category? ${used} event${used === 1 ? "" : "s"} will become uncategorised. The events and their payments are kept.`
          : `Delete the "${item.name}" category?`,
        { title: "Delete category", confirmLabel: "Delete", danger: true }
      ))
    )
      return;

    const now = latest.current;
    // Another phone may have renamed it while the question was open.
    const name = now.eventCategories.find(entry => entry.id === id)?.name ?? item.name;
    now.onCategoriesChange(
      now.eventCategories.filter(entry => entry.id !== id),
      clearCategoryOnEvents(now.distributions, name, Date.now())
    );

    if (now.categoryFilter.toLowerCase() === name.toLowerCase()) {
      setCategoryFilter("all");
    }

    if (now.category.toLowerCase() === name.toLowerCase()) {
      setCategory("");
    }
  }

  return {
    categoryCounts,
    clientCounts,
    saveTeamMemberEdit,
    deleteTeamMember,
    addClient,
    createClientFromForm,
    saveClientEdit,
    deleteClient,
    addCategory,
    saveCategoryEdit,
    deleteCategory
  };
}
