import { useState } from "react";
import { scopeBills, scopePending } from "../../services/cash/myBills";
import { NO_CLIENT, type ExportScopeMode } from "../../services/cash/cashExportScope";
import { NO_CATEGORY } from "../../services/cash/eventCategories";
import { splitClients } from "../../services/cash/clientList";
import { computePeriodRange } from "../../services/dates/periodRange";
import { exportMyBills } from "../../services/exports/myBillPdf";
import { today } from "../../services/money/format";
import { showToast } from "../../services/ui/toast";
import type { CashDistribution, MyBill, PendingPayment } from "../../types";

/** The names found on the bills, sorted, with the "none" choice when a bill has none. */
function choices(perBill: string[][], none: string): string[] {
  const unique = new Map(perBill.flat().map(name => [name.toLowerCase(), name]));
  const names = [...unique.values()].sort((a, b) => a.localeCompare(b));
  return perBill.some(list => list.length === 0) ? [...names, none] : names;
}

function Chips({
  title,
  options,
  picked,
  noneLabel,
  none,
  onChange
}: {
  title: string;
  options: string[];
  picked: string[];
  noneLabel: string;
  none: string;
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="cash-field cash-export-categories">
      <span>{title} (pick one or more)</span>
      <div className="chip-row chip-row-wrap" role="group" aria-label={title}>
        {options.map(name => {
          const selected = picked.includes(name);
          return (
            <button
              key={name}
              type="button"
              className={`filter-chip${selected ? " filter-chip-active" : ""}`}
              aria-pressed={selected}
              onClick={() =>
                onChange(
                  selected ? picked.filter(item => item !== name) : [...picked, name]
                )
              }
            >
              {name === none ? noneLabel : name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Exports several bills as one PDF. Unsaved typing is not included. */
export default function BillExportCard({
  events: open,
  settled,
  bills,
  pending
}: {
  events: CashDistribution[];
  settled: CashDistribution[];
  bills: MyBill[];
  pending: PendingPayment[];
}) {
  const [withSettled, setWithSettled] = useState(false);
  const events = withSettled ? [...open, ...settled] : open;
  const [withPending, setWithPending] = useState(true);
  const [mode, setMode] = useState<ExportScopeMode>("all");
  const [categories, setCategories] = useState<string[]>([]);
  const [clients, setClients] = useState<string[]>([]);
  const [custom, setCustom] = useState(false);
  const [from, setFrom] = useState(() => `${today().slice(0, 7)}-01`);
  const [to, setTo] = useState(today);

  const period = custom
    ? computePeriodRange("custom", { day: "", month: "", year: "", from, to })
    : null;
  const scope = { mode, category: "", categories, memberId: "", clients };
  const { drafts, label } = scopeBills(events, bills, scope, period);
  const due = withPending ? scopePending(pending, scope, period) : [];
  const needsChoice =
    (mode === "category" && categories.length === 0) ||
    (mode === "client" && clients.length === 0);

  function runExport() {
    if (period?.invalid) return showToast("Choose a valid date range to export.");
    if (needsChoice) return showToast(`Pick at least one ${mode} to export.`);
    if (drafts.length === 0 && due.length === 0) {
      return showToast("No bills match this selection.");
    }

    void exportMyBills(drafts, label, due);
  }

  return (
    <details className="cash-section" id="cash-export">
      <summary className="mb-export-title">Export bills</summary>
      <div className="cash-muted" style={{ marginBottom: 12 }}>
        Download the listed bills as one PDF. Save edits first.
      </div>

      <div className="cash-form-grid" style={{ marginBottom: 12 }}>
        {settled.length > 0 && (
          <div className="cash-field">
            <label className="cash-check">
              <input
                type="checkbox"
                checked={withSettled}
                onChange={e => setWithSettled(e.target.checked)}
              />{" "}
              Include settled bills
            </label>
          </div>
        )}

        {pending.length > 0 && (
          <div className="cash-field">
            <label className="cash-check">
              <input
                type="checkbox"
                checked={withPending}
                onChange={e => setWithPending(e.target.checked)}
              />{" "}
              Include pending payments
            </label>
            {mode === "category" && (
              <span className="cash-muted">
                Pending payments have no event category, so they are left out.
              </span>
            )}
          </div>
        )}

        <div className="cash-field">
          <label htmlFor="mb-export-scope">Export</label>
          <select
            id="mb-export-scope"
            className="cash-input"
            value={mode}
            onChange={e => setMode(e.target.value as ExportScopeMode)}
          >
            <option value="all">All bills</option>
            <option value="category">By category</option>
            <option value="client">By client</option>
          </select>
        </div>

        {mode === "category" && (
          <Chips
            title="Categories"
            options={choices(
              events.map(event => (event.category ? [event.category] : [])),
              NO_CATEGORY
            )}
            picked={categories}
            none={NO_CATEGORY}
            noneLabel="No category"
            onChange={setCategories}
          />
        )}

        {mode === "client" && (
          <Chips
            title="Clients"
            options={choices(
              [
                ...events.map(event =>
                  splitClients(
                    bills.find(bill => bill.id === event.id)?.clientName ||
                      event.clientName
                  )
                ),
                ...(withPending
                  ? pending.map(payment => splitClients(payment.clientName))
                  : [])
              ],
              NO_CLIENT
            )}
            picked={clients}
            none={NO_CLIENT}
            noneLabel="No client"
            onChange={setClients}
          />
        )}

        <div className="cash-field">
          <label htmlFor="mb-export-period">Period</label>
          <select
            id="mb-export-period"
            className="cash-input"
            value={custom ? "custom" : "all"}
            onChange={e => setCustom(e.target.value === "custom")}
          >
            <option value="all">All time</option>
            <option value="custom">Custom range</option>
          </select>
        </div>

        {custom && (
          <>
            <div className="cash-field">
              <label htmlFor="mb-export-from">From</label>
              <input
                id="mb-export-from"
                className="cash-input"
                type="date"
                value={from}
                max={to || undefined}
                onChange={e => setFrom(e.target.value)}
              />
            </div>
            <div className="cash-field">
              <label htmlFor="mb-export-to">To</label>
              <input
                id="mb-export-to"
                className="cash-input"
                type="date"
                value={to}
                min={from || undefined}
                onChange={e => setTo(e.target.value)}
              />
            </div>
          </>
        )}
      </div>

      {period?.invalid ? (
        <p className="cash-period-warning">Choose a valid date range to export.</p>
      ) : (
        !needsChoice && (
          <div className="cash-muted" style={{ marginBottom: 12 }}>
            {drafts.length} {drafts.length === 1 ? "bill" : "bills"}
            {due.length > 0 &&
              ` and ${due.length} pending ${due.length === 1 ? "payment" : "payments"}`}{" "}
            will be exported ({label}).
          </div>
        )
      )}

      <div className="cash-actions">
        <button
          type="button"
          className="cash-button cash-button-primary"
          onClick={runExport}
        >
          Export bills PDF
        </button>
      </div>
    </details>
  );
}
