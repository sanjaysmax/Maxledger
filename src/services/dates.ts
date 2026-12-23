/** Small date helpers shared by services and screens. */

export const pad2 = (value: number): string => String(value).padStart(2, "0");

/** The local calendar date of a moment, as YYYY-MM-DD. */
export const dateKey = (date: Date): string =>
  `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

/** Whole days from one YYYY-MM-DD date to another. Negative if `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);

  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** The given hour on a YYYY-MM-DD day, in the phone's own time zone. */
export function atHour(day: string, hour: number, plusDays = 0): Date {
  const [year, month, date] = day.split("-").map(Number);

  return new Date(year, month - 1, date + plusDays, hour, 0, 0, 0);
}
