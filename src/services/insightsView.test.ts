import { describe, expect, it } from "vitest";
import {
  TONE_LABEL,
  TONE_ORDER,
  countTones,
  filterAnnouncement,
  filterChips,
  groupInsights,
  resolveFilter,
  summaryText,
  visibleInsights
} from "./insightsView";
import type { Recommendation, RecommendationTone } from "./recommendations";

function item(id: string, tone: RecommendationTone): Recommendation {
  return {
    id,
    tone,
    title: id,
    explanation: "",
    amount: null,
    comparison: "",
    method: "",
    generatedOn: "2026-12-20"
  };
}

const mixed = [
  item("a", "good"),
  item("b", "watch"),
  item("c", "info"),
  item("d", "watch")
];

describe("visibleInsights", () => {
  it("hides the single-month savings card only when the trend exists", () => {
    const both = [item("savings-rate", "info"), item("savings-trend", "good")];

    expect(visibleInsights(both).map(i => i.id)).toEqual(["savings-trend"]);
    expect(visibleInsights([item("savings-rate", "info")]).map(i => i.id)).toEqual([
      "savings-rate"
    ]);
  });

  it("does not change the list it is given", () => {
    const input = [item("savings-rate", "info"), item("savings-trend", "good")];

    visibleInsights(input);
    expect(input).toHaveLength(2);
  });
});

describe("countTones and summaryText", () => {
  it("counts each tone", () => {
    expect(countTones(mixed)).toEqual({ watch: 2, info: 1, good: 1 });
  });

  it("says how many need attention, with correct singular and plural", () => {
    expect(summaryText({ watch: 1, info: 0, good: 0 }).title).toBe(
      "1 item needs attention"
    );
    expect(summaryText({ watch: 3, info: 0, good: 0 }).title).toBe(
      "3 items need attention"
    );
    expect(summaryText({ watch: 0, info: 2, good: 0 }).title).toBe(
      "Nothing needs attention"
    );
  });

  it("names only groups that have items", () => {
    expect(summaryText({ watch: 0, info: 2, good: 1 }).sub).toBe(
      "2 worth knowing · 1 going well"
    );
    expect(summaryText({ watch: 1, info: 0, good: 1 }).sub).toBe("1 going well");
    expect(summaryText({ watch: 1, info: 0, good: 0 }).sub).toBe("");
  });
});

describe("filterChips and resolveFilter", () => {
  it("lists All and the tones that exist, in display order", () => {
    const chips = filterChips(countTones(mixed), mixed.length);

    expect(chips.map(c => [c.id, c.count])).toEqual([
      ["all", 4],
      ["watch", 2],
      ["info", 1],
      ["good", 1]
    ]);
  });

  it("skips tones with no items", () => {
    expect(filterChips({ watch: 0, info: 2, good: 0 }, 2).map(c => c.id)).toEqual([
      "all",
      "info"
    ]);
  });

  it("falls back to All when the chosen group is gone", () => {
    const chips = filterChips({ watch: 0, info: 2, good: 0 }, 2);

    expect(resolveFilter("watch", chips)).toBe("all");
    expect(resolveFilter("info", chips)).toBe("info");
  });
});

describe("groupInsights", () => {
  it("groups in display order and keeps each group's own order", () => {
    const groups = groupInsights(mixed, "all");

    expect(groups.map(g => g.tone)).toEqual(["watch", "info", "good"]);
    expect(groups[0].entries.map(i => i.id)).toEqual(["b", "d"]);
  });

  it("returns only the chosen tone", () => {
    expect(groupInsights(mixed, "info").map(g => g.tone)).toEqual(["info"]);
  });

  it("returns nothing for no insights", () => {
    expect(groupInsights([], "all")).toEqual([]);
  });
});

describe("filterAnnouncement", () => {
  const counts = { watch: 2, info: 1, good: 0 };

  it("says how many are shown, with singular and plural", () => {
    expect(filterAnnouncement("all", counts, 3)).toBe("Showing all 3 insights");
    expect(filterAnnouncement("watch", counts, 3)).toBe(
      "Showing 2 insights: Needs attention"
    );
    expect(filterAnnouncement("info", counts, 3)).toBe(
      "Showing 1 insight: Worth knowing"
    );
  });
});

describe("display constants", () => {
  it("shows what needs attention first, and every tone has a label", () => {
    expect(TONE_ORDER).toEqual(["watch", "info", "good"]);

    for (const tone of TONE_ORDER) expect(TONE_LABEL[tone].length).toBeGreaterThan(0);
  });
});

describe("edge cases", () => {
  it("counts nothing for an empty list", () => {
    expect(countTones([])).toEqual({ watch: 0, info: 0, good: 0 });
  });

  it("offers only All when there are no insights, and All always resolves", () => {
    const chips = filterChips({ watch: 0, info: 0, good: 0 }, 0);

    expect(chips.map(c => c.id)).toEqual(["all"]);
    expect(resolveFilter("all", chips)).toBe("all");
  });

  it("keeps other insights when the savings-rate card is not present", () => {
    const list = [item("savings-trend", "good"), item("other", "watch")];

    expect(visibleInsights(list).map(i => i.id)).toEqual(["savings-trend", "other"]);
  });

  it("uses the singular for a single insight in All", () => {
    expect(filterAnnouncement("all", { watch: 0, info: 1, good: 0 }, 1)).toBe(
      "Showing all 1 insight"
    );
  });

  it("announces zero when a chosen tone has no items", () => {
    expect(filterAnnouncement("good", { watch: 1, info: 0, good: 0 }, 1)).toBe(
      "Showing 0 insights: Going well"
    );
  });

  it("does not change the list when grouping", () => {
    const input = [item("a", "good"), item("b", "watch")];

    groupInsights(input, "all");
    expect(input.map(i => i.id)).toEqual(["a", "b"]);
  });
});
