import { useEffect, useMemo, useState, type FormEvent } from "react";
import CashCategoryManager from "./CashCategoryManager";
import CashClientManager from "./CashClientManager";
import CashEventHistory from "./CashEventHistory";
import CashEventForm from "./CashEventForm";
import CashExportCard from "./CashExportCard";
import CashPaymentSheet from "./CashPaymentSheet";
import CashReports, { type ReportTab } from "./CashReports";
import CashTeamManager from "./CashTeamManager";
import CountUp from "./CountUp";
import MoneyText from "./MoneyText";
import { useBackClose } from "../hooks/useBackClose";
import { useStableCallback } from "../hooks/useStableCallback";
import {
  categoryNames,
  clearCategoryOnEvents,
  countEventsByCategory,
  matchesCategoryFilter,
  NO_CATEGORY,
  renameCategoryOnEvents
} from "../services/eventCategories";
import { exportCashDistributionExcel, exportTeamListExcel } from "../services/excel";
import { buildTeamList } from "../services/teamList";
import {
  planAddCategory,
  planAddClient,
  planAddTeamMember,
  planRenameCategory,
  planRenameClient,
  planRenameTeamMember
} from "../services/cashListEdits";
import {
  eventToFormValues,
  planSaveEvent,
  type SplitMode
} from "../services/cashEventEdits";
import { countEventsByClient, renameClientOnEvents } from "../services/eventClients";
import { scopeEventsInPeriod, type ExportScopeMode } from "../services/cashExportScope";
import {
  exportCSV,
  exportPDF,
  exportTeamListCsv,
  exportTeamListPdf
} from "../services/cashFileExports";
import {
  memberOptionsFor,
  paymentsInEvents,
  totalsForEvents
} from "../services/cashReportData";
import {
  eventPaid,
  eventPending,
  compareByExpectedDate,
  eventStatus,
  memberPaid,
  memberPending,
  type PaymentFilter
} from "../services/distributionMath";
import { labelWithEmoji } from "../services/emoji";
import { formatDate, money, today } from "../services/format";
import { round2, sumMoney } from "../services/money";
import {
  computePeriodRange,
  eventsInRange,
  type PeriodMode,
  type PeriodValues
} from "../services/periodRange";
import type {
  CashDistribution,
  DistributionMember,
  DistributionPayment,
  EventCategory,
  PendingPayment,
  TeamMember,
  EventClient,
  Transaction
} from "../types";
import { isReducedMotion } from "../services/motionPref";
import { confirmAction } from "../services/confirm";
import { showToast } from "../services/toast";

interface Props {
  distributions: CashDistribution[];
  teamMembers: TeamMember[];
  eventCategories: EventCategory[];
  onCategoriesChange: (
    categories: EventCategory[],
    distributions: CashDistribution[]
  ) => void;
  eventClients: EventClient[];
  /** `payments` is given when a rename must reach pending payments too. */
  onClientsChange: (
    clients: EventClient[],
    distributions: CashDistribution[],
    payments?: PendingPayment[]
  ) => void;
  onDistributionsChange: (items: CashDistribution[]) => void;
  onTeamMembersChange: (items: TeamMember[]) => void;
  /** Customer payments, so an event can be linked to the money it earned. */
  pendingPayments: PendingPayment[];
  onPendingPaymentsChange: (items: PendingPayment[]) => void;
  /** Ledger transactions, for expenses linked to an event. */
  transactions: Transaction[];
  expenseCategories: string[];
  onAddEventExpense: (expense: Transaction) => void;
}

/** Which person's payment the Record Payment sheet is for (see CashPaymentSheet). */
interface PaymentTarget {
  key: string;
  eventId: string;
  memberId: string;
  initialAmount: string;
}

const makeId = () => crypto.randomUUID();

export default function CashDistribution({
  distributions,
  teamMembers,
  eventCategories,
  onCategoriesChange,
  eventClients,
  onClientsChange,
  onDistributionsChange,
  onTeamMembersChange,
  pendingPayments,
  onPendingPaymentsChange,
  transactions,
  expenseCategories,
  onAddEventExpense
}: Props) {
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

  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
  const [moreMenuEventId, setMoreMenuEventId] = useState<string | null>(null);
  const [eventSearch, setEventSearch] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [filterDate, setFilterDate] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("all");
  const [teamFilter, setTeamFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const [exportMode, setExportMode] = useState<ExportScopeMode>("all");
  // What the Export card downloads: the event details, or the team list.
  const [exportContent, setExportContent] = useState<"events" | "team">("events");
  const [exportTeamAmounts, setExportTeamAmounts] = useState(false);
  // "By period" export: its own Day / Month / Year / Custom range choice, so
  // changing it never moves the Period Summary above.
  // "all" exports every date; the other choices narrow the export to that period.
  const [exportPeriodChoice, setExportPeriodChoice] = useState<"all" | PeriodMode>("all");
  const exportPeriodMode: PeriodMode =
    exportPeriodChoice === "all" ? "monthly" : exportPeriodChoice;
  const [exportDay, setExportDay] = useState(today());
  const [exportMonth, setExportMonth] = useState(today().slice(0, 7));
  const [exportYear, setExportYear] = useState(today().slice(0, 4));
  const [exportFrom, setExportFrom] = useState(`${today().slice(0, 7)}-01`);
  const [exportTo, setExportTo] = useState(today());
  const [exportCategories, setExportCategories] = useState<string[]>([]);
  const [exportMemberId, setExportMemberId] = useState("");
  const [exportClients, setExportClients] = useState<string[]>([]);

  const [eventSort, setEventSort] = useState("expectedDate");

  // Set while the Record Payment sheet is open. The sheet keeps its own typed text;
  // a new key each time it opens makes it start fresh.
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null);

  // The phone's Back button closes the event form (the payment sheet handles its own).
  useBackClose(formOpen, resetForm);

  const [reportTab, setReportTab] = useState<ReportTab>("events");
  const [periodMode, setPeriodMode] = useState<PeriodMode>("monthly");
  const [selectedMonth, setSelectedMonth] = useState(today().slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(today().slice(0, 4));
  const [selectedDay, setSelectedDay] = useState(today());
  const [customFrom, setCustomFrom] = useState(`${today().slice(0, 7)}-01`);
  const [customTo, setCustomTo] = useState(today());
  const [reportSearch, setReportSearch] = useState("");

  // Opening the form (New Event, or Edit on a card far down the list) brings it into view.
  useEffect(() => {
    if (!formOpen) return;

    document.getElementById("cash-event-form")?.scrollIntoView({
      behavior: isReducedMotion() ? "auto" : "smooth",
      block: "start"
    });
    // Keyboard and screen-reader users land in the form, not on the button.
    document.getElementById("cash-event-name")?.focus({ preventScroll: true });
  }, [formOpen]);

  const stats = useMemo(() => totalsForEvents(distributions), [distributions]);

  const periodRange = useMemo(
    () =>
      computePeriodRange(periodMode, {
        day: selectedDay,
        month: selectedMonth,
        year: selectedYear,
        from: customFrom,
        to: customTo
      }),
    [periodMode, selectedDay, selectedMonth, selectedYear, customFrom, customTo]
  );

  const periodEvents = useMemo(
    () => eventsInRange(distributions, periodRange),
    [distributions, periodRange]
  );

  const periodPayments = useMemo(() => paymentsInEvents(periodEvents), [periodEvents]);

  const periodSummary = useMemo(
    () => ({ ...totalsForEvents(periodEvents), eventCount: periodEvents.length }),
    [periodEvents]
  );

  const categoryChoices = useMemo(
    () => categoryNames(eventCategories),
    [eventCategories]
  );

  // The category name with its emoji, for dropdowns. The saved value stays the plain name.
  const categoryLabel = (name: string) => labelWithEmoji(name, eventCategories);

  const activeFilters: { key: string; label: string; clear: () => void }[] = [];

  if (eventSearch.trim()) {
    activeFilters.push({
      key: "search",
      label: `Search: ${eventSearch.trim()}`,
      clear: () => setEventSearch("")
    });
  }
  if (filterDate) {
    activeFilters.push({
      key: "date",
      label: `Date: ${formatDate(filterDate)}`,
      clear: () => setFilterDate("")
    });
  }
  if (teamFilter !== "all") {
    activeFilters.push({
      key: "team",
      label: `Member: ${teamMembers.find(m => m.id === teamFilter)?.name || "Unknown"}`,
      clear: () => setTeamFilter("all")
    });
  }
  if (categoryFilter !== "all") {
    activeFilters.push({
      key: "category",
      label: `Category: ${categoryFilter === NO_CATEGORY ? "No category" : categoryFilter}`,
      clear: () => setCategoryFilter("all")
    });
  }

  function clearAllFilters() {
    setEventSearch("");
    setFilterDate("");
    setPaymentFilter("all");
    setTeamFilter("all");
    setCategoryFilter("all");
  }

  const yearOptions = useMemo(() => {
    const years = new Set<string>([today().slice(0, 4)]);

    distributions.forEach(event => {
      if (event.eventAttendedDate) {
        years.add(event.eventAttendedDate.slice(0, 4));
      }

      event.members.forEach(member => {
        (member.payments || []).forEach(payment => {
          if (payment.paidDate) {
            years.add(payment.paidDate.slice(0, 4));
          }
        });
      });
    });

    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [distributions]);

  const categoryCounts = useMemo(
    () => countEventsByCategory(distributions),
    [distributions]
  );

  // People who can be picked for a member export: the current team plus
  // anyone who still appears in event history after being removed.
  const exportMemberOptions = useMemo(
    () => memberOptionsFor(teamMembers, distributions),
    [teamMembers, distributions]
  );

  const exportPeriodValues = useMemo<PeriodValues>(
    () => ({
      day: exportDay,
      month: exportMonth,
      year: exportYear,
      from: exportFrom,
      to: exportTo
    }),
    [exportDay, exportMonth, exportYear, exportFrom, exportTo]
  );

  const exportPeriodRange = useMemo(
    () => computePeriodRange(exportPeriodMode, exportPeriodValues),
    [exportPeriodMode, exportPeriodValues]
  );

  const exportSelection = useMemo(
    () =>
      scopeEventsInPeriod(
        distributions,
        {
          mode: exportMode,
          category: "",
          categories: exportCategories,
          memberId: exportMemberId,
          clients: exportClients,
          memberName: exportMemberOptions.find(person => person.id === exportMemberId)
            ?.name
        },
        exportPeriodChoice === "all" ? null : exportPeriodRange
      ),
    [
      distributions,
      exportMode,
      exportPeriodChoice,
      exportPeriodRange,
      exportCategories,
      exportMemberId,
      exportClients,
      exportMemberOptions
    ]
  );

  const clientCounts = useMemo(() => countEventsByClient(distributions), [distributions]);

  const exportTeamCount = useMemo(
    () => buildTeamList(exportSelection.events).length,
    [exportSelection]
  );

  const exportPeriodInvalid = exportPeriodChoice !== "all" && exportPeriodRange.invalid;

  const exportNeedsChoice =
    (exportMode === "category" && exportCategories.length === 0) ||
    (exportMode === "member" && !exportMemberId) ||
    (exportMode === "client" && exportClients.length === 0) ||
    exportPeriodInvalid;

  function runExport(kind: "excel" | "pdf" | "csv") {
    if (exportNeedsChoice) {
      showToast(
        exportPeriodInvalid
          ? `Choose a valid ${exportPeriodChoice === "custom" ? "date range" : "period"} to export.`
          : exportMode === "category"
            ? "Pick at least one category to export."
            : exportMode === "client"
              ? "Pick at least one client to export."
              : "Pick a team member to export."
      );
      return;
    }

    if (exportSelection.events.length === 0) {
      showToast("No events match this selection.");
      return;
    }

    const { events, label } = exportSelection;

    if (exportContent === "team") {
      if (exportTeamCount === 0) {
        showToast("No team members in this selection.");
        return;
      }

      if (kind === "excel") {
        void exportTeamListExcel(events, label, exportTeamAmounts);
      } else if (kind === "pdf") {
        void exportTeamListPdf(events, label, exportTeamAmounts);
      } else {
        void exportTeamListCsv(events, label, exportTeamAmounts);
      }

      return;
    }

    if (kind === "excel") {
      void exportCashDistributionExcel(events, label);
    } else if (kind === "pdf") {
      void exportPDF(events, label);
    } else {
      void exportCSV(events, label);
    }
  }

  const filteredEvents = useMemo(
    () =>
      distributions.filter(event => {
        const query = eventSearch.trim().toLowerCase();

        const matchesName =
          !query ||
          event.eventName.toLowerCase().includes(query) ||
          (event.clientName || "").toLowerCase().includes(query) ||
          (event.location || "").toLowerCase().includes(query) ||
          (event.category || "").toLowerCase().includes(query);

        const matchesDate = !filterDate || event.eventAttendedDate === filterDate;

        const matchesStatus =
          paymentFilter === "all" || eventStatus(event) === paymentFilter;

        const matchesTeam =
          teamFilter === "all" ||
          event.members.some(member => member.teamMemberId === teamFilter);

        const matchesCategory = matchesCategoryFilter(event, categoryFilter);

        return (
          matchesName && matchesDate && matchesStatus && matchesTeam && matchesCategory
        );
      }),
    [distributions, eventSearch, filterDate, paymentFilter, teamFilter, categoryFilter]
  );

  const sortedEvents = useMemo(() => {
    const items = [...filteredEvents];

    switch (eventSort) {
      case "expectedDate":
        return items.sort(compareByExpectedDate);

      case "pendingFirst":
        return items.sort((a, b) => {
          const aOpen = eventPending(a) > 0 ? 1 : 0;
          const bOpen = eventPending(b) > 0 ? 1 : 0;
          if (aOpen !== bOpen) return bOpen - aOpen;
          return (b.eventAttendedDate || "").localeCompare(a.eventAttendedDate || "");
        });

      case "oldest":
        return items.sort((a, b) =>
          (a.eventAttendedDate || "").localeCompare(b.eventAttendedDate || "")
        );

      case "pending":
        return items.sort((a, b) => eventPending(b) - eventPending(a));

      case "paid":
        return items.sort((a, b) => eventPaid(b) - eventPaid(a));

      default:
        return items.sort((a, b) =>
          (b.eventAttendedDate || "").localeCompare(a.eventAttendedDate || "")
        );
    }
  }, [filteredEvents, eventSort]);

  const memberReports = useMemo(
    () =>
      teamMembers.map(person => {
        const rows = distributions.flatMap(event =>
          event.members
            .filter(member => member.teamMemberId === person.id)
            .map(member => ({
              event: event.eventName,
              date: event.eventAttendedDate,
              allocated: member.allocatedAmount,
              paid: memberPaid(member),
              pending: memberPending(member)
            }))
        );

        return {
          ...person,
          rows,
          eventCount: rows.length,
          allocated: sumMoney(rows.map(row => row.allocated)),
          paid: sumMoney(rows.map(row => row.paid)),
          pending: sumMoney(rows.map(row => row.pending))
        };
      }),
    [teamMembers, distributions]
  );

  const filteredMemberReports = memberReports.filter(member =>
    member.name.toLowerCase().includes(reportSearch.toLowerCase())
  );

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

    onTeamMembersChange(teamMembers.filter(item => item.id !== id));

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

    onClientsChange(
      eventClients.filter(entry => entry.id !== id),
      distributions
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

    onCategoriesChange(
      eventCategories.filter(entry => entry.id !== id),
      clearCategoryOnEvents(distributions, item.name, Date.now())
    );

    if (categoryFilter.toLowerCase() === item.name.toLowerCase()) {
      setCategoryFilter("all");
    }

    if (category.toLowerCase() === item.name.toLowerCase()) {
      setCategory("");
    }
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

  function duplicateEvent(event: CashDistribution) {
    const now = Date.now();

    const copy: CashDistribution = {
      ...event,
      id: makeId(),
      eventName: `${event.eventName} (Copy)`,
      createdAt: now,
      updatedAt: now,
      members: event.members.map(member => ({
        ...member,
        id: makeId(),
        payments: []
      }))
    };

    onDistributionsChange([copy, ...distributions]);
    setExpandedEventId(copy.id);
  }

  // No confirm dialog: the app shows an "Undo" toast for a few seconds instead.
  function deleteEvent(id: string) {
    const event = distributions.find(item => item.id === id);
    if (!event) return;

    onDistributionsChange(distributions.filter(item => item.id !== id));

    if (expandedEventId === id) setExpandedEventId(null);
  }

  function openPayment(event: CashDistribution, member: DistributionMember) {
    setPaymentTarget({
      key: makeId(),
      eventId: event.id,
      memberId: member.id,
      initialAmount: String(memberPending(member))
    });
  }

  // No confirm dialog: the app shows an "Undo" toast for a few seconds instead.
  function deletePayment(eventId: string, memberId: string, paymentId: string) {
    onDistributionsChange(
      distributions.map(event =>
        event.id !== eventId
          ? event
          : {
              ...event,
              updatedAt: Date.now(),
              members: event.members.map(member =>
                member.id !== memberId
                  ? member
                  : {
                      ...member,
                      payments: (member.payments || []).filter(
                        payment => payment.id !== paymentId
                      )
                    }
              )
            }
      )
    );
  }

  // Pay All records pending amounts as paid in MaxLedger.
  // It does not transfer money.
  async function payAllPendingMembers(event: CashDistribution) {
    const pendingMembers = event.members.filter(member => memberPending(member) > 0);

    if (pendingMembers.length === 0) {
      showToast("There are no pending payments for this event.");
      return;
    }

    const totalPending = eventPending(event);

    if (
      !(await confirmAction(
        `Record ${money(totalPending)} as paid for all ${pendingMembers.length} pending team members?`,
        { title: "Record all payments", confirmLabel: "Record payments" }
      ))
    )
      return;

    const now = Date.now();

    const updatedEvent: CashDistribution = {
      ...event,
      updatedAt: now,
      members: event.members.map(member => {
        const pending = memberPending(member);
        if (pending <= 0) return member;

        const payment: DistributionPayment = {
          id: makeId(),
          amount: round2(pending),
          paidDate: today(),
          referenceNote: "Recorded using Pay All",
          createdAt: now
        };

        return {
          ...member,
          payments: [...(member.payments || []), payment]
        };
      })
    };

    onDistributionsChange(
      distributions.map(item => (item.id === event.id ? updatedEvent : item))
    );

    showToast(
      `${money(totalPending)} recorded as paid for ${pendingMembers.length} team members.`
    );
  }

  function scrollToExport() {
    const reduce = isReducedMotion();

    document.getElementById("cash-export")?.scrollIntoView({
      behavior: reduce ? "auto" : "smooth",
      block: "start"
    });
  }

  // Stable handlers for the memoised event cards: each always runs the latest
  // version, so typing in the form no longer re-renders every card.
  const stableOpenPayment = useStableCallback(openPayment);
  const stablePayAll = useStableCallback(payAllPendingMembers);
  const stableDeletePayment = useStableCallback(deletePayment);
  const stableOpenEdit = useStableCallback(openEditEvent);
  const stableDuplicate = useStableCallback(duplicateEvent);
  const stableDelete = useStableCallback(deleteEvent);

  const collectedPercent =
    stats.allocated > 0 ? Math.min(100, (stats.paid / stats.allocated) * 100) : 0;

  return (
    <div className="cash-page-midnight cash7">
      <header className="cash-header">
        <div className="cash-muted">
          Track event payments, team allocations and pending balances.
        </div>
        <div className="cash-actions">
          <button
            type="button"
            className="cash-button cash-button-primary"
            aria-expanded={formOpen}
            aria-controls={formOpen ? "cash-event-form" : undefined}
            onClick={startNew}
          >
            + New Event
          </button>
          <button type="button" className="cash-button" onClick={scrollToExport}>
            Export
          </button>
        </div>
      </header>

      <div
        className="cx-hero mx-card mx-card--hero"
        role="region"
        aria-label="Cash summary"
      >
        <p className="cx-eyebrow">Total Pending</p>
        <strong className="cx-hero-amount">
          <CountUp value={stats.pending} id="cash-pending">
            {shown => (
              <MoneyText
                text={money(shown)}
                sizeFrom={money(stats.pending)}
                className="mx-money--display"
              />
            )}
          </CountUp>
        </strong>

        <div className="cx-collect" role="group" aria-label="Collection progress">
          <div className="cx-collect-row">
            <span>Collected</span>
            <strong>
              {stats.allocated > 0 ? `${collectedPercent.toFixed(0)}%` : "—"}
            </strong>
          </div>
          <div
            className="cx-bar"
            role="progressbar"
            aria-label="Collected so far"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(collectedPercent)}
          >
            <span
              className="cx-bar-fill mx-grow-x"
              style={{ width: `${collectedPercent}%` }}
            />
          </div>
        </div>

        <div className="cx-hero-stats">
          <div className="cx-stat mx-card-inner">
            <span>Total Allocated</span>
            <strong>
              <CountUp value={stats.allocated} id="cash-allocated">
                {shown => (
                  <MoneyText text={money(shown)} sizeFrom={money(stats.allocated)} />
                )}
              </CountUp>
            </strong>
          </div>
          <div className="cx-stat mx-card-inner">
            <span>Total Paid</span>
            <strong className="cx-paid">
              <CountUp value={stats.paid} id="cash-paid">
                {shown => <MoneyText text={money(shown)} sizeFrom={money(stats.paid)} />}
              </CountUp>
            </strong>
          </div>
        </div>
      </div>

      {/* Event form */}
      {formOpen && (
        <CashEventForm
          editingId={editingId}
          eventName={eventName}
          setEventName={setEventName}
          eventDate={eventDate}
          setEventDate={setEventDate}
          expectedDate={expectedDate}
          setExpectedDate={setExpectedDate}
          location={location}
          setLocation={setLocation}
          category={category}
          setCategory={setCategory}
          customCategory={customCategory}
          setCustomCategory={setCustomCategory}
          categoryChoices={categoryChoices}
          categoryLabel={categoryLabel}
          inTime={inTime}
          setInTime={setInTime}
          outTime={outTime}
          setOutTime={setOutTime}
          notes={notes}
          setNotes={setNotes}
          split={split}
          setSplit={setSplit}
          total={total}
          setTotal={setTotal}
          customTotal={customTotal}
          eventClients={eventClients}
          selectedClients={selectedClients}
          setSelectedClients={setSelectedClients}
          onCreateClient={createClientFromForm}
          teamMembers={teamMembers}
          selected={selected}
          amounts={amounts}
          setAmounts={setAmounts}
          memberSearch={memberSearch}
          setMemberSearch={setMemberSearch}
          newMemberName={newMemberName}
          setNewMemberName={setNewMemberName}
          onAddTeamMember={addTeamMember}
          onToggleMember={toggleMember}
          onSave={saveEvent}
          onCancel={resetForm}
        />
      )}

      {/* EVENT HISTORY */}
      <CashEventHistory
        eventSearch={eventSearch}
        setEventSearch={setEventSearch}
        showFilters={showFilters}
        setShowFilters={setShowFilters}
        activeFilters={activeFilters}
        clearAllFilters={clearAllFilters}
        filterDate={filterDate}
        setFilterDate={setFilterDate}
        paymentFilter={paymentFilter}
        setPaymentFilter={setPaymentFilter}
        eventSort={eventSort}
        setEventSort={setEventSort}
        teamFilter={teamFilter}
        setTeamFilter={setTeamFilter}
        teamMembers={teamMembers}
        categoryFilter={categoryFilter}
        setCategoryFilter={setCategoryFilter}
        categoryChoices={categoryChoices}
        categoryLabel={categoryLabel}
        distributions={distributions}
        sortedEvents={sortedEvents}
        eventCategories={eventCategories}
        pendingPayments={pendingPayments}
        onPendingPaymentsChange={onPendingPaymentsChange}
        transactions={transactions}
        expenseCategories={expenseCategories}
        onAddEventExpense={onAddEventExpense}
        expandedEventId={expandedEventId}
        setExpandedEventId={setExpandedEventId}
        moreMenuEventId={moreMenuEventId}
        setMoreMenuEventId={setMoreMenuEventId}
        startNew={startNew}
        openPayment={stableOpenPayment}
        payAllPendingMembers={stablePayAll}
        deletePayment={stableDeletePayment}
        openEditEvent={stableOpenEdit}
        duplicateEvent={stableDuplicate}
        deleteEvent={stableDelete}
        filteredEventCount={filteredEvents.length}
        onClearFilters={() => {
          setEventSearch("");
          setFilterDate("");
          setPaymentFilter("all");
          setTeamFilter("all");
          setCategoryFilter("all");
        }}
      />
      {/* EXPORT (bottom of page) */}
      <CashExportCard
        exportContent={exportContent}
        setExportContent={setExportContent}
        exportTeamAmounts={exportTeamAmounts}
        setExportTeamAmounts={setExportTeamAmounts}
        exportMode={exportMode}
        setExportMode={setExportMode}
        categoryChoices={categoryChoices}
        categoryLabel={categoryLabel}
        exportCategories={exportCategories}
        setExportCategories={setExportCategories}
        eventClients={eventClients}
        exportClients={exportClients}
        setExportClients={setExportClients}
        exportMemberId={exportMemberId}
        setExportMemberId={setExportMemberId}
        exportMemberOptions={exportMemberOptions}
        exportPeriodChoice={exportPeriodChoice}
        setExportPeriodChoice={setExportPeriodChoice}
        exportDay={exportDay}
        setExportDay={setExportDay}
        exportMonth={exportMonth}
        setExportMonth={setExportMonth}
        exportYear={exportYear}
        setExportYear={setExportYear}
        yearOptions={yearOptions}
        exportFrom={exportFrom}
        setExportFrom={setExportFrom}
        exportTo={exportTo}
        setExportTo={setExportTo}
        exportPeriodInvalid={exportPeriodInvalid}
        exportNeedsChoice={exportNeedsChoice}
        exportTeamCount={exportTeamCount}
        exportEventCount={exportSelection.events.length}
        exportLabel={exportSelection.label}
        runExport={runExport}
      />
      <CashReports
        reportTab={reportTab}
        setReportTab={setReportTab}
        filteredMemberReports={filteredMemberReports}
        reportSearch={reportSearch}
        setReportSearch={setReportSearch}
        periodMode={periodMode}
        setPeriodMode={setPeriodMode}
        selectedDay={selectedDay}
        setSelectedDay={setSelectedDay}
        selectedMonth={selectedMonth}
        setSelectedMonth={setSelectedMonth}
        selectedYear={selectedYear}
        setSelectedYear={setSelectedYear}
        yearOptions={yearOptions}
        customFrom={customFrom}
        setCustomFrom={setCustomFrom}
        customTo={customTo}
        setCustomTo={setCustomTo}
        periodRange={periodRange}
        periodSummary={periodSummary}
        periodPaymentCount={periodPayments.length}
      />
      {/* Team, client and category lists live together, closed until needed. */}
      <details className="cash-manage" id="cash-manage">
        <summary>
          <span className="cash-manage-title">
            <strong>Manage lists</strong>
            <small>
              {teamMembers.length} team · {eventClients.length} clients ·{" "}
              {eventCategories.length} categories
            </small>
          </span>
        </summary>
        {/* Team member management */}
        <CashTeamManager
          teamMembers={teamMembers}
          search={memberSearch}
          onSearchChange={setMemberSearch}
          onRename={saveTeamMemberEdit}
          onDelete={deleteTeamMember}
        />
        {/* Client management */}
        <CashClientManager
          clients={eventClients}
          counts={clientCounts}
          onAdd={addClient}
          onRename={saveClientEdit}
          onDelete={deleteClient}
        />
        {/* Category management */}
        <CashCategoryManager
          categories={eventCategories}
          counts={categoryCounts}
          labelFor={categoryLabel}
          onAdd={addCategory}
          onRename={saveCategoryEdit}
          onDelete={deleteCategory}
        />
      </details>

      {/* Record Payment: a bottom sheet, the same as the add / edit transaction sheet */}
      {paymentTarget && (
        <CashPaymentSheet
          key={paymentTarget.key}
          distributions={distributions}
          eventId={paymentTarget.eventId}
          memberId={paymentTarget.memberId}
          initialAmount={paymentTarget.initialAmount}
          onDistributionsChange={onDistributionsChange}
          onClosed={() => setPaymentTarget(null)}
        />
      )}
    </div>
  );
}
