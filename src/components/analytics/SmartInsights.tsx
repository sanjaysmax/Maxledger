import { useMemo, useState } from "react";
import { CircleAlert, CircleCheck, Info, Lightbulb } from "lucide-react";
import type {
  Budget,
  Category,
  PendingPayment,
  RecurringEntry,
  Transaction
} from "../../types";
import EmptyState from "../shared/EmptyState";
import FilterChips from "../shared/FilterChips";
import { useInsightsEntrance } from "../../hooks/analytics/useInsightsEntrance";
import { useToday } from "../../hooks/shared/useToday";
import { formatDate, money } from "../../services/money/format";
import { buildInsights } from "../../services/insights/insightsExtra";
import {
  TONE_LABEL,
  countTones,
  filterAnnouncement,
  filterChips,
  groupInsights,
  resolveFilter,
  summaryText,
  visibleInsights,
  type ToneFilter
} from "../../services/insights/insightsView";
import type { RecommendationTone } from "../../services/insights/recommendations";

interface Props {
  transactions: Transaction[];
  pendingPayments: PendingPayment[];
  budgets: Budget[];
  categories: Category[];
  recurringEntries?: RecurringEntry[];
}

const TONE_ICON = {
  watch: CircleAlert,
  info: Info,
  good: CircleCheck
} satisfies Record<RecommendationTone, typeof Info>;

/**
 * Smart insights: plain-rule observations about the person's own records.
 * Everything is worked out on the device from existing data, nothing is
 * stored, and each card says how its figure was calculated.
 */
export default function SmartInsights({
  transactions,
  pendingPayments,
  budgets,
  categories,
  recurringEntries
}: Props) {
  // Changes at local midnight, so "up to today" and overdue wording stay right.
  const today = useToday();

  const [filter, setFilter] = useState<ToneFilter>("all");

  // First visit of the session only: the blocks rise in one after another
  // (existing mx-rise-in and mx-stagger). Never replays, off in Reduced motion.
  const entering = useInsightsEntrance();
  const rise = entering ? "mx-rise-in" : "";

  const items = useMemo(
    () =>
      visibleInsights(
        buildInsights(
          { transactions, pendingPayments, budgets, categories, recurringEntries },
          today
        )
      ),
    [transactions, pendingPayments, budgets, categories, recurringEntries, today]
  );

  const counts = useMemo(() => countTones(items), [items]);
  const chips = useMemo(() => filterChips(counts, items.length), [counts, items.length]);
  // If the chosen group disappears (data changed), fall back to All.
  const active = resolveFilter(filter, chips);
  const groups = useMemo(() => groupInsights(items, active), [items, active]);
  const summary = summaryText(counts);

  const hasRecords = transactions.length > 0 || pendingPayments.length > 0;

  if (!hasRecords) {
    return (
      <EmptyState
        icon={<Lightbulb size={28} strokeWidth={1.5} />}
        title="No insights yet"
        hint="Add some income, expenses or pending payments. Insights appear once there is enough real data to compare."
      />
    );
  }

  return (
    <section
      className={`si-page${entering ? " mx-stagger" : ""}`}
      aria-label="Smart insights"
    >
      <p className={`si-note ${rise}`}>
        Worked out on this device from your records up to {formatDate(today)}.
        Observations, not advice.
      </p>

      {items.length > 0 && (
        <section
          className={`si-hero mx-card mx-card--hero ${rise}`}
          aria-label="Insights summary"
        >
          <h2 className="si-hero-figure">{summary.title}</h2>
          {summary.sub && <p className="si-hero-sub">{summary.sub}</p>}
        </section>
      )}

      {items.length > 1 && chips.length > 2 && (
        <div className={rise}>
          {/* Heard after the filter changes; nothing is read when the screen opens. */}
          <p className="mx-sr-only" role="status">
            {filterAnnouncement(active, counts, items.length)}
          </p>
          <FilterChips
            chips={chips}
            value={active}
            onChange={setFilter}
            label="Filter insights"
          />
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState
          compact
          icon={<CircleCheck size={24} strokeWidth={1.5} />}
          title="Nothing to flag right now"
          hint="Nothing in your records needs attention. Some insights also need a few months of history before they can be shown."
        />
      ) : (
        <div className={`si-groups ${rise}`}>
          {groups.map(group => {
            const Icon = TONE_ICON[group.tone];

            return (
              <section
                key={group.tone}
                className={`si-group si-${group.tone}`}
                aria-label={TONE_LABEL[group.tone]}
              >
                {active === "all" && (
                  <h3 className="si-group-title">
                    <span className="si-group-icon" aria-hidden="true">
                      <Icon size={16} strokeWidth={1.75} />
                    </span>
                    {TONE_LABEL[group.tone]}
                    <span className="si-group-count">{group.entries.length}</span>
                  </h3>
                )}

                <ul className="si-list">
                  {group.entries.map(item => (
                    <li key={item.id} className={`si-card si-${item.tone}`}>
                      <h4 className="si-card-title">{item.title}</h4>

                      {item.amount !== null && (
                        <strong
                          className={`si-amount${item.amount < 0 ? " si-amount-neg" : ""}`}
                        >
                          {item.amount < 0
                            ? `-${money(-item.amount)}`
                            : money(item.amount)}
                        </strong>
                      )}

                      <p>{item.explanation}</p>

                      <details className="si-details">
                        <summary>How this was calculated</summary>
                        <dl>
                          <dt>Compared with</dt>
                          <dd>{item.comparison}</dd>
                          <dt>Method</dt>
                          <dd>{item.method}</dd>
                          <dt>Generated</dt>
                          <dd>{formatDate(item.generatedOn)}</dd>
                        </dl>
                      </details>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}
