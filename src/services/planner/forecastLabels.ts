// Short texts the Planner forecast shows on its chart and lists.
import type { Bucket } from "./forecast";

export const compact = (value: number): string => {
  const size = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  if (size >= 10_000_000) return `${sign}${(size / 10_000_000).toFixed(1)}Cr`;
  if (size >= 100_000) return `${sign}${(size / 100_000).toFixed(1)}L`;
  if (size >= 1_000) return `${sign}${(size / 1_000).toFixed(0)}k`;

  return `${value}`;
};

export const shortDate = (value: string): string =>
  new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short"
  });

export const bucketLabel = (bucket: Bucket): string =>
  bucket.granularity === "week"
    ? shortDate(bucket.label)
    : new Date(`${bucket.label}-01T00:00:00`).toLocaleDateString("en-IN", {
        month: "short",
        year: "2-digit"
      });
