// @vitest-environment jsdom
/* eslint-disable @typescript-eslint/no-explicit-any -- stand-in props are untyped */
// Wiring tests for the Cash Distribution screen. The child components are replaced
// by stand-ins that keep their latest props, so each test drives the screen's own
// handlers and reads back what it passes down and saves.
import { act, useState, type ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, unmountAll } from "../../testing/render";
import type { CashDistribution as Event, PendingPayment } from "../../types";
import CashDistribution from "./CashDistribution";

const seen = vi.hoisted(() => ({}) as Record<string, Record<string, any>>);
const stub = vi.hoisted(() => (name: string) => ({
  default: (props: Record<string, any>) => {
    seen[name] = props;
    return null;
  }
}));
const toast = vi.hoisted(() => vi.fn());
const excel = vi.hoisted(() => vi.fn());
const teamCsv = vi.hoisted(() => vi.fn());

vi.mock("./CashEventForm", () => stub("form"));
vi.mock("./CashEventHistory", () => stub("history"));
vi.mock("./CashExportCard", () => stub("exportCard"));
vi.mock("./CashReports", () => stub("reports"));
vi.mock("./CashPaymentSheet", () => stub("sheet"));
vi.mock("./CashTeamManager", () => stub("team"));
vi.mock("./CashClientManager", () => stub("clients"));
vi.mock("./CashCategoryManager", () => stub("categories"));
vi.mock("../../services/ui/toast", () => ({ showToast: toast }));
vi.mock("../../services/ui/confirm", () => ({ confirmAction: async () => true }));
vi.mock("../../services/exports/excel", () => ({
  exportCashDistributionExcel: excel,
  exportTeamListExcel: vi.fn()
}));
vi.mock("../../services/exports/cashFileExports", () => ({
  exportCSV: vi.fn(),
  exportPDF: vi.fn(),
  exportTeamListCsv: teamCsv,
  exportTeamListPdf: vi.fn()
}));

const event = (id: string, name: string, date: string, paid = 0): Event => ({
  id,
  eventName: name,
  eventAttendedDate: date,
  clientName: "Acme",
  category: "Wedding",
  createdAt: 1,
  updatedAt: 1,
  members: [
    {
      id: `${id}-m`,
      teamMemberId: "t1",
      memberName: "Ravi",
      allocatedAmount: 500,
      payments: paid
        ? [{ id: `${id}-p`, amount: paid, paidDate: date, createdAt: 1 }]
        : []
    }
  ]
});

const saved = {
  events: [] as Event[],
  clientPayments: undefined as PendingPayment[] | undefined
};

function Screen() {
  const [distributions, setDistributions] = useState<Event[]>([
    event("a", "Alpha", "2026-01-10", 500),
    event("b", "Beta", "2026-02-10")
  ]);
  const [teamMembers, setTeamMembers] = useState([{ id: "t1", name: "Ravi" }]);
  const [clients, setClients] = useState([{ id: "c1", name: "Acme" }]);
  const [categories, setCategories] = useState([{ id: "k1", name: "Wedding" }]);
  saved.events = distributions;

  const props = {
    distributions,
    teamMembers,
    eventCategories: categories,
    onCategoriesChange: (next: typeof categories, events: Event[]) => {
      setCategories(next);
      setDistributions(events);
    },
    eventClients: clients,
    onClientsChange: (
      next: typeof clients,
      events: Event[],
      payments?: PendingPayment[]
    ) => {
      setClients(next);
      setDistributions(events);
      saved.clientPayments = payments;
    },
    onDistributionsChange: setDistributions,
    onTeamMembersChange: setTeamMembers,
    pendingPayments: [],
    onPendingPaymentsChange: vi.fn(),
    transactions: [],
    expenseCategories: [],
    onAddEventExpense: vi.fn()
  } as unknown as ComponentProps<typeof CashDistribution>;

  return <CashDistribution {...props} />;
}

const run = async (work: () => unknown) => {
  await act(async () => {
    await work();
  });
};
const names = (events: Event[]) => events.map(item => item.eventName);

beforeEach(() => {
  Object.keys(seen).forEach(key => delete seen[key]);
  vi.clearAllMocks();
  render(<Screen />);
});
afterEach(unmountAll);

describe("CashDistribution screen", () => {
  it("edits an event, saves it and closes the form", async () => {
    await run(() => seen.history.openEditEvent(saved.events[1]));
    expect(seen.form.form.editingId).toBe("b");
    expect(seen.form.form.customTotal).toBe(500);
    await run(() => seen.form.form.set("eventName", "Beta 2"));
    await run(() => seen.form.form.saveEvent({ preventDefault: vi.fn() }));
    expect(seen.history.filters.sortedEvents).toHaveLength(2);
    expect(names(saved.events)).toContain("Beta 2");
  });

  it("adds a team member and selects them in the form", async () => {
    await run(() => seen.history.startNew());
    await run(() => seen.form.form.setMember("newName", "Meena"));
    await run(() => seen.form.form.addTeamMember());
    expect(seen.team.teamMembers).toHaveLength(2);
    expect(seen.form.form.values.selected).toHaveLength(1);
    expect(seen.form.form.member.newName).toBe("");
    await run(() => seen.team.onDelete(seen.form.form.values.selected[0]));
    expect(seen.form.form.values.selected).toEqual([]);
  });

  it("renames a client everywhere, including the open form", async () => {
    await run(() => seen.history.openEditEvent(saved.events[0]));
    await run(() => seen.clients.onRename("c1", "Zenith"));
    expect(saved.events.map(item => item.clientName)).toEqual(["Zenith", "Zenith"]);
    expect(seen.form.form.values.selectedClients).toEqual(["Zenith"]);
    expect(saved.clientPayments).toEqual([]);
  });

  it("keeps the category filter and form in step with renames and deletes", async () => {
    await run(() => seen.history.openEditEvent(saved.events[0]));
    await run(() => seen.history.filters.set("category", "Wedding"));
    await run(() => seen.categories.onRename("k1", "Party", ""));
    expect(seen.history.filters.values.category).toBe("Party");
    await run(() => seen.form.form.set("category", "Party"));
    await run(() => seen.categories.onDelete("k1"));
    expect(seen.history.filters.values.category).toBe("all");
    expect(seen.form.form.values.category).toBe("");
    expect(saved.events.map(item => item.category || "")).toEqual(["", ""]);
  });

  it("filters, sorts and clears the event list", async () => {
    await run(() => seen.history.filters.set("sort", "oldest"));
    expect(names(seen.history.filters.sortedEvents)).toEqual(["Alpha", "Beta"]);
    await run(() => seen.history.filters.set("search", "bet"));
    expect(names(seen.history.filters.sortedEvents)).toEqual(["Beta"]);
    expect(seen.history.filters.activeFilters).toHaveLength(1);
    await run(() => seen.history.filters.clearAllFilters());
    expect(seen.history.filters.filteredEvents).toHaveLength(2);
  });

  it("records Pay All and removes a payment", async () => {
    await run(() => seen.history.actions.card.payAll(saved.events[1]));
    const [payment] = saved.events[1].members[0].payments!;
    expect(payment.amount).toBe(500);
    await run(() => seen.history.actions.card.deletePayment("b", "b-m", payment.id));
    expect(saved.events[1].members[0].payments).toEqual([]);
  });

  it("opens the payment sheet with the pending amount", async () => {
    await run(() =>
      seen.history.actions.card.openPayment(saved.events[1], saved.events[1].members[0])
    );
    expect(seen.sheet.initialAmount).toBe("500");
    await run(() => seen.sheet.onClosed());
  });

  it("duplicates without payments, then deletes", async () => {
    await run(() => seen.history.actions.card.duplicate(saved.events[0]));
    const copy = saved.events[0];
    expect(copy.eventName).toBe("Alpha (Copy)");
    expect(copy.members[0].payments).toEqual([]);
    expect(seen.history.actions.open.expandedEventId).toBe(copy.id);
    await run(() => seen.history.actions.card.remove(copy.id));
    expect(names(saved.events)).toEqual(["Alpha", "Beta"]);
    expect(seen.history.actions.open.expandedEventId).toBeNull();
  });

  it("guards exports and passes the chosen events on", async () => {
    await run(() => seen.exportCard.exporter.set("mode", "member"));
    await run(() => seen.exportCard.exporter.runExport("excel"));
    expect(toast).toHaveBeenLastCalledWith("Pick a team member to export.");
    await run(() => seen.exportCard.exporter.set("mode", "all"));
    await run(() => seen.exportCard.exporter.runExport("excel"));
    expect(names(excel.mock.calls[0][0])).toEqual(["Alpha", "Beta"]);
    await run(() => seen.exportCard.exporter.set("content", "team"));
    await run(() => seen.exportCard.exporter.runExport("csv"));
    expect(teamCsv).toHaveBeenCalledOnce();
  });

  it("builds member and period reports", async () => {
    const [ravi] = seen.reports.reports.filteredMemberReports;
    expect([ravi.allocated, ravi.paid, ravi.pending]).toEqual([1000, 500, 500]);
    await run(() => seen.reports.reports.set("search", "zz"));
    expect(seen.reports.reports.filteredMemberReports).toEqual([]);
    await run(() => seen.reports.reports.set("periodMode", "yearly"));
    await run(() => seen.reports.reports.set("year", "2026"));
    expect(seen.reports.reports.periodSummary.eventCount).toBe(2);
    expect(seen.reports.reports.periodPayments).toHaveLength(1);
  });
});
