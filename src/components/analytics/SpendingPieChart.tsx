import { useMemo } from "react";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip } from "recharts";
import { readChartTheme, spendingColor } from "../../services/insights/chartTheme";

export interface SpendingSlice {
  name: string;
  value: number;
}

interface Props {
  /** Slices in rank order, biggest first. The last one may be "Other". */
  data: SpendingSlice[];
  /** False when the person chose reduced motion. */
  animate: boolean;
  formatMoney: (amount: number) => string;
  /** Colour for the slice at this rank. Defaults to the red spending ramp. */
  colorFor?: (index: number) => string;
}

/**
 * Donut chart of spending by category. Loaded on demand with the other charts.
 * Slice colours come from spendingColor(rank), the same colours the category
 * list uses for its dots, so the two always match.
 */
export default function SpendingPieChart({
  data,
  animate,
  formatMoney,
  colorFor = spendingColor
}: Props) {
  const theme = useMemo(() => readChartTheme(), []);

  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Tooltip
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
        <Pie
          data={data}
          dataKey="value"
          nameKey="name"
          innerRadius={58}
          outerRadius={92}
          paddingAngle={data.length > 1 ? 2 : 0}
          stroke={theme.tooltipBg}
          strokeWidth={2}
          isAnimationActive={animate}
          animationDuration={320}
          animationEasing="ease-out"
        >
          {data.map((slice, index) => (
            <Cell key={slice.name} fill={colorFor(index)} />
          ))}
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  );
}
