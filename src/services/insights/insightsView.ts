/**
 * How the Insights screen arranges the insights it is given: which to hide,
 * how many there are per tone, the summary wording, the filter chips and the
 * groups. Display only. It never changes an insight or any figure.
 */
import type { Recommendation, RecommendationTone } from "./recommendations";

export type ToneFilter = "all" | RecommendationTone;

/** Display order: what needs attention first. */
export const TONE_ORDER: readonly RecommendationTone[] = ["watch", "info", "good"];

export const TONE_LABEL: Record<RecommendationTone, string> = {
  watch: "Needs attention",
  info: "Worth knowing",
  good: "Going well"
};

export type ToneCounts = Record<RecommendationTone, number>;

export interface InsightChip {
  id: ToneFilter;
  label: string;
  count: number;
}

export interface InsightGroup {
  tone: RecommendationTone;
  entries: Recommendation[];
}

/**
 * The savings trend already states the same month's net figure, so the
 * single-month savings card is left out when both exist.
 */
export function visibleInsights(built: readonly Recommendation[]): Recommendation[] {
  return built.some(item => item.id === "savings-trend")
    ? built.filter(item => item.id !== "savings-rate")
    : [...built];
}

export function countTones(items: readonly Recommendation[]): ToneCounts {
  const counts: ToneCounts = { watch: 0, info: 0, good: 0 };

  for (const item of items) counts[item.tone] += 1;

  return counts;
}

/** The summary card text. The second line names only groups that have items. */
export function summaryText(counts: ToneCounts): { title: string; sub: string } {
  const title =
    counts.watch === 0
      ? "Nothing needs attention"
      : `${counts.watch} ${counts.watch === 1 ? "item needs" : "items need"} attention`;
  const sub = [
    counts.info > 0 ? `${counts.info} worth knowing` : "",
    counts.good > 0 ? `${counts.good} going well` : ""
  ]
    .filter(Boolean)
    .join(" · ");

  return { title, sub };
}

/** "All" first, then one chip for each tone that has items. */
export function filterChips(counts: ToneCounts, total: number): InsightChip[] {
  return [
    { id: "all", label: "All", count: total },
    ...TONE_ORDER.filter(tone => counts[tone] > 0).map(tone => ({
      id: tone,
      label: TONE_LABEL[tone],
      count: counts[tone]
    }))
  ];
}

/** The chosen filter, or "all" when that group no longer exists. */
export function resolveFilter(
  chosen: ToneFilter,
  chips: readonly InsightChip[]
): ToneFilter {
  return chips.some(chip => chip.id === chosen) ? chosen : "all";
}

/** One group per tone in display order, only for tones that match the filter. */
export function groupInsights(
  items: readonly Recommendation[],
  active: ToneFilter
): InsightGroup[] {
  return TONE_ORDER.filter(tone => active === "all" || active === tone)
    .map(tone => ({ tone, entries: items.filter(item => item.tone === tone) }))
    .filter(group => group.entries.length > 0);
}

/** What a screen reader hears after the filter changes. */
export function filterAnnouncement(
  active: ToneFilter,
  counts: ToneCounts,
  total: number
): string {
  const shown = active === "all" ? total : counts[active];
  const noun = shown === 1 ? "insight" : "insights";

  return active === "all"
    ? `Showing all ${shown} ${noun}`
    : `Showing ${shown} ${noun}: ${TONE_LABEL[active]}`;
}
