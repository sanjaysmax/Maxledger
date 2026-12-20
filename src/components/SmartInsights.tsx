import { useMemo, useState } from "react";
import { CircleAlert, CircleCheck, Info, Lightbulb } from "lucide-react";
import type { Budget, PendingPayment, RecurringEntry, Transaction } from "../types";
import EmptyState from "./EmptyState";
import FilterChips, { type FilterChip } from "./FilterChips";
import { formatDate, money } from "../services/format";
import { localToday } from "../services/pendingMath";
import { buildInsights } from "../services/insightsExtra";
import type { RecommendationTone } from "../services/recommendations";

interface Props {
  transactions: Transaction[];
  pendingPayments: PendingPayment[];
  budgets: Budget[];
  recurringEntries?: RecurringEntry[];
}

const TONE_LABEL: Record<RecommendationTone, string> = {
  watch: "Needs attention",
  info: "Worth knowing",
  good: "Going well"
};

type ToneFilter = "all" | RecommendationTone;

const TONE_RANK: Record<RecommendationTone, number> = { watch: 0, info: 1, good: 2 };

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
  recurringEntries
}: Props) {
  const today = localToday();

  const [filter, setFilter] = useState<ToneFilter>("all");

  const items = useMemo(() => {
    const built = buildInsights(
      { transactions, pendingPayments, budgets, recurringEntries },
      today
    );

    // Display only: the savings trend already states the same month's net figure,
    // so the single-month savings card is hidden when both exist.
    return built.some(item => item.id === "savings-trend")
      ? built.filter(item => item.id !== "savings-rate")
      : built;
  }, [transactions, pendingPayments, budgets, recurringEntries, today]);

  // Display order only: items that need attention first. The insights themselves are unchanged.
  const ordered = useMemo(
    () => [...items].sort((a, b) => TONE_RANK[a.tone] - TONE_RANK[b.tone]),
    [items]
  );
  const counts = useMemo(
    () => ({
      watch: items.filter(item => item.tone === "watch").length,
      info: items.filter(item => item.tone === "info").length,
      good: items.filter(item => item.tone === "good").length
    }),
    [items]
  );
  const chips: FilterChip<ToneFilter>[] = [
    { id: "all", label: "All", count: items.length },
    ...(counts.watch > 0
      ? [{ id: "watch" as const, label: "Needs attention", count: counts.watch }]
      : []),
    ...(counts.info > 0
      ? [{ id: "info" as const, label: "Worth knowing", count: counts.info }]
      : []),
    ...(counts.good > 0
      ? [{ id: "good" as const, label: "Going well", count: counts.good }]
      : [])
  ];

  // If the chosen group disappears (data changed), fall back to All.
  const active: ToneFilter = chips.some(chip => chip.id === filter) ? filter : "all";
  const visible =
    active === "all" ? ordered : ordered.filter(item => item.tone === active);

  // Display only: split the visible insights into one section per tone, in rank order.
  const groups = (Object.keys(TONE_RANK) as RecommendationTone[])
    .sort((a, b) => TONE_RANK[a] - TONE_RANK[b])
    .map(tone => ({ tone, entries: visible.filter(item => item.tone === tone) }))
    .filter(group => group.entries.length > 0);

  // Only the groups that have something in them; nothing is said about empty ones.
  const heroSub = [
    counts.info > 0 ? `${counts.info} worth knowing` : "",
    counts.good > 0 ? `${counts.good} going well` : ""
  ]
    .filter(Boolean)
    .join(" · ");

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
    <section className="si-page" aria-label="Smart insights">
      <p className="si-note">
        Worked out on this device from your records up to {formatDate(today)}.
        Observations, not advice.
      </p>

      {items.length > 0 && (
        <section className="si-hero mx-card mx-card--hero" aria-label="Insights summary">
          <h2 className="si-hero-figure">
            {counts.watch === 0
              ? "Nothing needs attention"
              : `${counts.watch} ${counts.watch === 1 ? "item needs" : "items need"} attention`}
          </h2>
          {heroSub && <p className="si-hero-sub">{heroSub}</p>}
        </section>
      )}

      {items.length > 1 && chips.length > 2 && (
        <FilterChips
          chips={chips}
          value={active}
          onChange={setFilter}
          label="Filter insights"
        />
      )}

      {items.length === 0 ? (
        <EmptyState
          compact
          icon={<CircleCheck size={24} strokeWidth={1.5} />}
          title="Nothing to flag right now"
          hint="Nothing in your records needs attention. Some insights also need a few months of history before they can be shown."
        />
      ) : (
        <div className="si-groups">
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
