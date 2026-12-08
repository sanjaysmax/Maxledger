/**
 * Spending slice colours: a red-to-rose ramp, so spending reads as red on every
 * chart. Slices are also told apart by the labelled list beside them and by
 * the tooltip, never by colour alone. The last colour is for "Other".
 */
const SPENDING_PALETTE = ["#ff8982", "#e5575f", "#ffb199", "#c23b57", "#ff6f91", "#f2a0a8"];
const SPENDING_OTHER = "#8a9a90";

/**
 * Income slice colours: a ramp of the app's theme green (--green #42df98), so
 * money in reads as green. Light and dark steps alternate so neighbouring
 * slices stay apart. Slices are also named in the list beside the chart.
 */
const INCOME_PALETTE = ["#42df98", "#1fa56a", "#8ef0c4", "#2fc983", "#bdf6dc", "#178457"];

/** Colour for the income source at this rank (0 is the biggest). Past the palette gets the neutral "Other" colour. */
export function incomeColor(index: number): string {
  return index < INCOME_PALETTE.length ? INCOME_PALETTE[index] : SPENDING_OTHER;
}

/** Number of named slices before the rest are grouped as "Other". */
export const SPENDING_SLICES = SPENDING_PALETTE.length;

/** Colour for the category at this rank (0 is the biggest). Ranks past the palette get the "Other" colour. */
export function spendingColor(index: number): string {
  return index < SPENDING_PALETTE.length ? SPENDING_PALETTE[index] : SPENDING_OTHER;
}

/**
 * Chart colours, read from the design tokens in tokens.css.
 *
 * Recharts draws SVG, and its colour props need real values, so they are read
 * once from the page's CSS variables instead of being copied here as hex. If
 * a token is renamed in tokens.css, the charts follow it.
 *
 * Green is money in and red is money out (the owner's choice). Green against
 * red is hard to tell apart for some colour-blind viewers, so the two series
 * are never separated by colour alone: the legend names them, income is always
 * the left bar, and the tooltip and the table view use labels.
 */
export interface ChartTheme {
  income: string;
  expense: string;
  grid: string;
  axis: string;
  text: string;
  tooltipBg: string;
  tooltipBorder: string;
  cursor: string;
  mono: string;
  /** Dashed estimate line. Neutral, so it is told apart by its dashes, not by colour. */
  estimate: string;
  /** The zero line on a balance chart. */
  zero: string;
}

export function readChartTheme(): ChartTheme {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string) => style.getPropertyValue(name).trim() || "currentColor";

  return {
    income: read("--green"),
    expense: read("--red"),
    grid: read("--border-subtle"),
    axis: read("--muted"),
    text: read("--text"),
    tooltipBg: read("--surface-3"),
    tooltipBorder: read("--border-strong"),
    cursor: read("--border-subtle"),
    mono: read("--font-mono"),
    estimate: read("--text-2"),
    zero: read("--border-strong")
  };
}
