import { Download } from "lucide-react";
import { NO_CLIENT } from "../../services/cash/cashExportScope";

interface Props {
  /** The date range is invalid, so nothing can be exported. */
  invalidRange: boolean;
  canExport: boolean;
  rowCount: number;
  /** Period and filters in words, shown under the filters. */
  exportLabel: string;

  categoryKeys: string[];
  activeCategories: string[];
  allCategories: boolean;
  onToggleCategory: (key: string) => void;
  onClearCategories: () => void;

  clientOptions: string[];
  activeClients: string[];
  allClients: boolean;
  /** Clients saved on a payment or event with no money received this period. */
  unusedClients: string[];
  onToggleClient: (name: string) => void;
  onClearClients: () => void;

  onExportPDF: () => void;
  onExportExcel: () => void;
  onExportCSV: () => void;
}

/** The collapsible "Export report" panel: category and client filters, then PDF, Excel and CSV. */
export default function ExportPanel({
  invalidRange,
  canExport,
  rowCount,
  exportLabel,
  categoryKeys,
  activeCategories,
  allCategories,
  onToggleCategory,
  onClearCategories,
  clientOptions,
  activeClients,
  allClients,
  unusedClients,
  onToggleClient,
  onClearClients,
  onExportPDF,
  onExportExcel,
  onExportCSV
}: Props) {
  return (
    <section className="analytics-panel an-export-panel" aria-label="Export report">
      <details className="an-export">
        <summary>
          <Download size={18} strokeWidth={1.5} aria-hidden="true" /> Export report
          <span>{canExport ? `${rowCount} rows` : "Nothing to export"}</span>
        </summary>

        <div className="analytics-export">
          <div
            className="analytics-export-categories"
            role="group"
            aria-label="Categories to export"
          >
            <span className="analytics-export-categories-title">Categories</span>
            <div className="chip-row chip-row-wrap">
              <button
                type="button"
                className={`filter-chip${allCategories ? " filter-chip-active" : ""}`}
                aria-pressed={allCategories}
                onClick={onClearCategories}
                disabled={invalidRange}
              >
                All categories
              </button>
              {categoryKeys.map(key => {
                const selected = activeCategories.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    className={`filter-chip${selected ? " filter-chip-active" : ""}`}
                    aria-pressed={selected}
                    onClick={() => onToggleCategory(key)}
                    disabled={invalidRange}
                  >
                    {key}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="analytics-export-categories"
            role="group"
            aria-label="Clients to export"
          >
            <span className="analytics-export-categories-title">Clients</span>
            {clientOptions.length === 0 ? (
              <p className="analytics-export-categories-title" role="status">
                {unusedClients.length > 0
                  ? `${unusedClients.join(", ")} ${
                      unusedClients.length === 1 ? "is" : "are"
                    } saved on a payment or event, but no money has been received for ${
                      unusedClients.length === 1 ? "it" : "them"
                    } in this period. Receive the payment and the client will show here.`
                  : "No clients on these transactions yet. Add a client to an event or pending payment and it will show here."}
              </p>
            ) : (
              <div className="chip-row chip-row-wrap">
                <button
                  type="button"
                  className={`filter-chip${allClients ? " filter-chip-active" : ""}`}
                  aria-pressed={allClients}
                  onClick={onClearClients}
                  disabled={invalidRange}
                >
                  All clients
                </button>
                {clientOptions.map(name => {
                  const selected = activeClients.includes(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      className={`filter-chip${selected ? " filter-chip-active" : ""}`}
                      aria-pressed={selected}
                      onClick={() => onToggleClient(name)}
                      disabled={invalidRange}
                    >
                      {name === NO_CLIENT ? "No client" : name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <p className="analytics-export-count" aria-live="polite">
            {invalidRange
              ? "Fix the date range to export."
              : `${rowCount} transaction${rowCount === 1 ? "" : "s"} · ${exportLabel}`}
          </p>

          <div className="analytics-export-buttons">
            <button
              type="button"
              className="add-button analytics-export-primary"
              onClick={onExportPDF}
              disabled={!canExport}
            >
              <Download size={18} strokeWidth={1.5} aria-hidden="true" /> PDF
            </button>
            <button
              type="button"
              className="add-button"
              onClick={onExportExcel}
              disabled={!canExport}
            >
              <Download size={18} strokeWidth={1.5} aria-hidden="true" /> Excel
            </button>
            <button
              type="button"
              className="add-button"
              onClick={onExportCSV}
              disabled={!canExport}
            >
              <Download size={18} strokeWidth={1.5} aria-hidden="true" /> CSV
            </button>
          </div>
        </div>
      </details>
    </section>
  );
}
