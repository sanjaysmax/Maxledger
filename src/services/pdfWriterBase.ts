import type { PdfSurface } from "./pdfSurface";
import { LINE, PT, toPdfText, type Align, type PdfColors } from "./pdfText";

/** Fonts, measuring and page breaks. The report blocks are in pdfWriter.ts. */
export class PdfWriterBase {
  /** True when some text could not be drawn with the built-in font. */
  unsupported = false;
  /** Last resort: draw "?" for characters the font lacks instead of failing. */
  lenient = false;

  readonly margin = 14;
  protected readonly top = 14;
  /** Where content starts on pages after the first (room for the running header). */
  protected readonly continuationTop = 24;
  /** Short text shown in the running header of pages 2 and up. */
  runningTitle = "";
  protected readonly bottomReserve = 16; // room for the page number
  protected y: number;
  protected readonly width: number;

  constructor(
    protected readonly s: PdfSurface,
    readonly colors: PdfColors
  ) {
    this.width = s.pageWidth - this.margin * 2;
    this.y = this.top;
  }

  /** The drawing surface, for chart code. */
  get surface(): PdfSurface {
    return this.s;
  }

  /** Whether charts can be drawn (the surface supports filled shapes). */
  get canDrawShapes(): boolean {
    return typeof this.s.polygon === "function";
  }

  /** Reserves `height` mm (moving to a new page if needed) and lets `draw` paint inside it. */
  block(height: number, draw: (x: number, top: number, width: number) => void) {
    this.ensure(height);
    draw(this.margin, this.y, this.width);
    this.y += height;
  }

  /* ---------- helpers ---------- */

  /** Text made safe for the built-in font; flags the PDF for the image fallback if it cannot be drawn. */
  safeText(value: unknown): string {
    return this.safe(value);
  }

  protected safe(value: unknown): string {
    const { text, supported } = toPdfText(value);
    if (!supported) {
      if (!this.lenient) this.unsupported = true;
      else return text.replace(/[^\n\x20-\x7E¡-ÿ]/g, "?");
    }
    return text;
  }

  protected font(size: number, bold = false, color = this.colors.ink) {
    this.s.setFont(bold ? "bold" : "normal");
    this.s.setFontSize(size);
    this.s.setTextColor(color);
  }

  protected measure(size: number, bold: boolean) {
    this.s.setFont(bold ? "bold" : "normal");
    this.s.setFontSize(size);
    return (value: string) => this.s.textWidth(value);
  }

  protected lineHeight(size: number) {
    return size * PT * LINE;
  }

  /** Baseline of a text line whose top edge is at `top`. */
  protected baseline(top: number, size: number) {
    return top + size * PT * 0.95;
  }

  protected get limit() {
    return this.s.pageHeight - this.bottomReserve;
  }

  get cursor() {
    return this.y;
  }

  protected ensure(height: number): boolean {
    if (this.y + height <= this.limit) return false;
    this.newPage();
    return true;
  }

  /**
   * Starts a new page if `height` mm will not fit in what is left of this one,
   * but only when it would fit on a fresh page. Longer blocks just flow on.
   */
  keepTogether(height: number) {
    if (height <= this.limit - this.continuationTop) this.ensure(height);
  }

  newPage() {
    this.s.addPage();
    this.y = this.continuationTop;
  }

  space(mm: number) {
    this.y += mm;
  }

  protected drawText(
    value: string,
    x: number,
    top: number,
    size: number,
    opts: { bold?: boolean; color?: string; align?: Align } = {}
  ) {
    this.font(size, opts.bold, opts.color);
    this.s.text(this.safe(value), x, this.baseline(top, size), opts.align);
  }
}
