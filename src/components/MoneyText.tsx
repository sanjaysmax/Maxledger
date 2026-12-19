/**
 * Renders an already formatted rupee string (from the screen's own money()
 * formatter, so grouping and rounding are unchanged) with a smaller, muted
 * rupee sign. Digits use tabular figures and never wrap; see premium/10-type.css.
 */
export default function MoneyText({
  text,
  className = "",
  sizeFrom
}: {
  text: string;
  className?: string;
  /**
   * The final text, while `text` is still counting up. The size step is chosen
   * from this, so a big figure does not change font size part-way through.
   */
  sizeFrom?: string;
}) {
  // A negative figure arrives as "−₹1,200": the minus stays full size, the
  // rupee sign after it is the small muted one.
  const minus = text.startsWith("−") ? "−" : "";
  const rest = minus ? text.slice(1) : text;
  const hasSign = rest.startsWith("₹");

  return (
    <span
      className={`mx-money${(sizeFrom ?? text).length > 11 ? " mx-money--long" : ""} ${className}`.trim()}
    >
      {minus}
      {hasSign && <span className="mx-money-sym">{"₹"}</span>}
      {hasSign ? rest.slice(1) : rest}
    </span>
  );
}
