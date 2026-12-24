export const PT = 0.352778; // millimetres per point
export const LINE = 1.35; // line height as a multiple of the font size
export const BANNER = "#101613"; // deep charcoal
export const EMERALD = "#1cb877";
export const BANNER_MUTED = "#9db0a6";

export interface PdfColors {
  ink: string;
  muted: string;
  line: string;
  rowLine: string;
  thBg: string;
  thInk: string;
  accent: string;
  statBg: string;
  footer: string;
  income: string;
  expense: string;
}

export type Align = "left" | "right" | "center";

export interface Column {
  header: string;
  /** Relative width. */
  weight: number;
  align?: Align;
}

export interface CellStyle {
  text: string;
  color?: string;
  bold?: boolean;
}

export type Cell = string | CellStyle;

export interface StatCard {
  label: string;
  value: string;
  tone?: "income" | "expense";
}

/** Mixes a #rrggbb colour with white. `amount` 0 is the colour, 1 is white. */
export function tint(hex: string, amount: number): string {
  const value = hex.replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map(c => c + c)
          .join("")
      : value;

  return `#${[0, 2, 4]
    .map(start => {
      const channel = parseInt(full.slice(start, start + 2), 16) || 0;
      return Math.round(channel + (255 - channel) * amount)
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

/** Replaces characters the built-in font cannot draw. */
export function toPdfText(value: unknown): { text: string; supported: boolean } {
  const text = String(value ?? "")
    .replace(/₹\s*-/g, "-Rs. ")
    .replace(/₹\s*/g, "Rs. ")
    .replace(/[—–−]/g, "-")
    .replace(/·/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, "...")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\r/g, "")
    // Emoji and invisible marks cannot be drawn in Helvetica; drop them.
    .replace(/\ufe0e|\ufe0f/g, "")
    .replace(/\u200b|\u200c|\u200d|\u200e|\u200f|\u2060/g, "")
    .replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\u2B00-\u2BFF]+ ?/gu, "");

  // Printable ASCII, newline, and Latin-1 letters are safe in Helvetica.
  const supported = !/[^\n\x20-\x7E¡-ÿ]/.test(text);

  return { text, supported };
}

/** Splits text into lines no wider than `maxWidth`. Honors "\n". */
export function wrapText(
  text: string,
  maxWidth: number,
  measure: (value: string) => number
): string[] {
  const lines: string[] = [];

  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(" ");
    let current = "";

    const push = (value: string) => {
      // A single word wider than the column is broken by characters.
      let rest = value;

      while (rest && measure(rest) > maxWidth && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && measure(rest.slice(0, cut)) > maxWidth) cut -= 1;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }

      current = rest;
    };

    for (const word of words) {
      if (current === "") {
        push(word);
      } else if (measure(`${current} ${word}`) <= maxWidth) {
        current = `${current} ${word}`;
      } else {
        lines.push(current);
        current = "";
        push(word);
      }
    }

    lines.push(current);
  }

  return lines;
}
