import { useLayoutEffect, useMemo, useRef } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid
} from "recharts";
import { readChartTheme } from "../../services/insights/chartTheme";

export interface TrendChartPoint {
  /** Short label such as "Dec" or "Dec 26". */
  month: string;
  income: number;
  expenses: number;
}

/** Width of the value axis, in px. */
const Y_AXIS_WIDTH = 52;

/** Narrowest room one month may have before the chart scrolls sideways. */
const MIN_BAND = 36;

interface Props {
  data: TrendChartPoint[];
  /** False when the person chose reduced motion. */
  animate: boolean;
  formatMoney: (amount: number) => string;
  formatCompact: (amount: number) => string;
  /** Open scrolled to the newest month (monthly and custom periods). */
  startAtEnd?: boolean;
}

/**
 * The main chart on the Analytics screen: income against expenses by month.
 * Loaded on demand so the chart library is not part of the first download.
 *
 * Quiet by design: hairline horizontal grid, no axis lines, monospaced
 * labels, bars no thicker than 24 px with a 4 px rounded top and a 2 px gap
 * between them. Arrow keys move through the months and show the tooltip.
 */
export default function AnalyticsTrendChart({
  data,
  animate,
  formatMoney,
  formatCompact,
  startAtEnd = false
}: Props) {
  const theme = useMemo(() => readChartTheme(), []);
  const scrollRef = useRef<HTMLDivElement>(null);

  // On a narrow screen the newest month is the one that matters, so show it.
  // Runs again when the period (and so the months) change.
  const monthsKey = `${data[0]?.month ?? ""}|${data.length}`;
  useLayoutEffect(() => {
    const box = scrollRef.current;
    if (box) box.scrollLeft = startAtEnd ? box.scrollWidth : 0;
  }, [startAtEnd, monthsKey]);

  // Each month keeps a minimum width, so labels such as "Dec 26" never collide
  // or get skipped. On a wide panel this is narrower than the panel and has no
  // effect; on a 360 px phone the chart scrolls sideways inside its panel.
  // The longest label sets how much room a month needs.
  const longest = data.reduce((max, point) => Math.max(max, point.month.length), 0);
  const band = Math.max(MIN_BAND, Math.ceil(longest * 6.6) + 8);
  const minWidth = Y_AXIS_WIDTH + data.length * band;

  const tick = { fontSize: 11, fill: theme.axis, fontFamily: theme.mono };

  return (
    <div className="an-chart-scroll" ref={scrollRef}>
      <div style={{ minWidth }}>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart
            data={data}
            margin={{ top: 12, right: 4, left: 0, bottom: 0 }}
            barGap={2}
            accessibilityLayer
          >
            <CartesianGrid vertical={false} stroke={theme.grid} />
            <XAxis dataKey="month" axisLine={false} tickLine={false} tick={tick} />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={tick}
              width={Y_AXIS_WIDTH}
              tickFormatter={(value: number) =>
                value < 10000 ? formatMoney(value) : formatCompact(value)
              }
            />
            <Tooltip
              cursor={{ fill: theme.cursor }}
              formatter={value => formatMoney(Number(value))}
              contentStyle={{
                background: theme.tooltipBg,
                border: `1px solid ${theme.tooltipBorder}`,
                borderRadius: 10,
                color: theme.text
              }}
              itemStyle={{ color: theme.text }}
              labelStyle={{ color: theme.text }}
            />
            <Bar
              dataKey="income"
              name="Income"
              fill={theme.income}
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={animate}
              animationDuration={320}
              animationEasing="ease-out"
            />
            <Bar
              dataKey="expenses"
              name="Expenses"
              fill={theme.expense}
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              isAnimationActive={animate}
              animationDuration={320}
              animationEasing="ease-out"
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
