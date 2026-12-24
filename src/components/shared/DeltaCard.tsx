import type { ReactNode } from "react";

/** One small figure under a label, used in the insight rows. */
export default function DeltaCard({
  label,
  value,
  className
}: {
  label: string;
  value: ReactNode;
  /** Colour class for the figure, for example "an-tone-income". */
  className?: string;
}) {
  return (
    <article className="an-delta">
      <span>{label}</span>
      <p className={className}>{value}</p>
    </article>
  );
}
