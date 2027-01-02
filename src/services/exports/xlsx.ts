/**
 * Minimal, dependency-free .xlsx writer.
 *
 * Produces a real Office Open XML workbook (uncompressed ZIP container) that
 * opens in Excel, Google Sheets, LibreOffice and Numbers. It supports text,
 * numbers, currency and date columns, bold header rows, optional totals rows,
 * frozen headers, auto-filters and auto-sized columns.
 */

import { formatDateTime12 } from "../money/format";

export type CellValue = string | number | boolean | null | undefined;

export interface SheetDefinition {
  /** Worksheet tab name (sanitised automatically, max 31 characters). */
  name: string;
  /** Header row, written in row 1. */
  headers: string[];
  /** Data rows. Each row should have the same length as `headers`. */
  rows: CellValue[][];
  /** Zero-based column indexes that should use a number format with 2 decimals. */
  moneyColumns?: number[];
  /**
   * Single cells that use the money format, for sheets where one column mixes
   * money with text or percentages. `row` is the zero-based data row (the
   * header is not counted); `column` is the zero-based column.
   */
  moneyCells?: Array<{ row: number; column: number }>;
  /** Zero-based column indexes that contain "YYYY-MM-DD" strings. */
  dateColumns?: number[];
  /** When true the final row is rendered in bold (for totals). */
  totalsRow?: boolean;
}

const encoder = new TextEncoder();

/* ---------- CRC32 ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);

  for (let n = 0; n < 256; n += 1) {
    let c = n;

    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }

    table[n] = c >>> 0;
  }

  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;

  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

/* ---------- ZIP (stored, no compression) ---------- */

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

function buildZip(entries: ZipEntry[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  // 2026-01-01 00:00:00 in MS-DOS format; the exact value is irrelevant.
  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8 names
    local.setUint16(8, 0, true); // stored
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, size, true);
    local.setUint32(22, size, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);

    const localHeader = new Uint8Array(local.buffer);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(8, 0x0800, true);
    central.setUint16(10, 0, true);
    central.setUint16(12, dosTime, true);
    central.setUint16(14, dosDate, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, size, true);
    central.setUint32(24, size, true);
    central.setUint16(28, nameBytes.length, true);
    central.setUint16(30, 0, true);
    central.setUint16(32, 0, true);
    central.setUint16(34, 0, true);
    central.setUint16(36, 0, true);
    central.setUint32(38, 0, true);
    central.setUint32(42, offset, true);

    localParts.push(localHeader, nameBytes, entry.data);
    centralParts.push(new Uint8Array(central.buffer), nameBytes);

    offset += localHeader.length + nameBytes.length + size;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(4, 0, true);
  end.setUint16(6, 0, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  end.setUint16(20, 0, true);

  const parts = [...localParts, ...centralParts, new Uint8Array(end.buffer)];
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);

  let position = 0;

  for (const part of parts) {
    output.set(part, position);
    position += part.length;
  }

  return output;
}

/* ---------- XML helpers ---------- */

function escapeXml(value: string): string {
  return (
    value
      // Remove characters that are illegal in XML 1.0.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
  );
}

function columnLetters(index: number): string {
  let n = index + 1;
  let letters = "";

  while (n > 0) {
    const remainder = (n - 1) % 26;
    letters = String.fromCharCode(65 + remainder) + letters;
    n = Math.floor((n - 1) / 26);
  }

  return letters;
}

function sheetName(raw: string, used: Set<string>): string {
  const cleaned =
    raw
      .replace(/[\\/?*[\]:]/g, " ")
      .replace(/^'+|'+$/g, "")
      .trim() || "Sheet";

  let base = cleaned.slice(0, 31);
  let candidate = base;
  let counter = 2;

  while (used.has(candidate.toLowerCase())) {
    const suffix = ` (${counter})`;
    base = cleaned.slice(0, 31 - suffix.length);
    candidate = base + suffix;
    counter += 1;
  }

  used.add(candidate.toLowerCase());

  return candidate;
}

function dateSerial(value: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);

  if (!match) return null;

  const time = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));

  if (!Number.isFinite(time)) return null;

  return Math.round(time / 86400000) + 25569;
}

/* ---------- Style indexes (see styles.xml below) ---------- */

const STYLE_HEADER = 1;
const STYLE_MONEY = 2;
const STYLE_DATE = 3;
const STYLE_BOLD = 4;
const STYLE_BOLD_MONEY = 5;
const STYLE_TEXT = 6;
const STYLE_TEXT_ALT = 7;
const STYLE_MONEY_ALT = 8;
const STYLE_DATE_ALT = 9;
const STYLE_TITLE = 10;
const STYLE_SUBTITLE = 11;

/** For each money style: the ones for negative, negative lakhs and negative crores. */
const NEGATIVE_STYLES: Record<number, [number, number, number]> = {
  [STYLE_MONEY]: [12, 13, 14],
  [STYLE_BOLD_MONEY]: [15, 16, 17],
  [STYLE_MONEY_ALT]: [18, 19, 20]
};

function styleFor(style: number, value: CellValue): number {
  const negative = NEGATIVE_STYLES[style];

  if (!negative || typeof value !== "number" || value >= 0) return style;
  if (value > -100000) return negative[0];

  return value > -10000000 ? negative[1] : negative[2];
}

// Title banner and generated line sit above the header row.
const HEADER_ROW = 3;

// Money uses Indian digit grouping (12,34,567.00). Excel allows only two
// conditions in one format, so negative amounts get their own styles.
const MONEY_FORMAT =
  "[&gt;=10000000]##\\,##\\,##\\,##0.00;[&gt;=100000]##\\,##\\,##0.00;##,##0.00";

// Positive;negative sections, chosen per cell by the size of the amount.
const NEGATIVE_SMALL = "##,##0.00;-##,##0.00";
const NEGATIVE_LAKH = "##\\,##\\,##0.00;-##\\,##\\,##0.00";
const NEGATIVE_CRORE = "##\\,##\\,##\\,##0.00;-##\\,##\\,##\\,##0.00";

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="5"><numFmt numFmtId="164" formatCode="dd\\-mmm\\-yyyy"/><numFmt numFmtId="165" formatCode="${MONEY_FORMAT}"/><numFmt numFmtId="168" formatCode="${NEGATIVE_SMALL}"/><numFmt numFmtId="166" formatCode="${NEGATIVE_LAKH}"/><numFmt numFmtId="167" formatCode="${NEGATIVE_CRORE}"/></numFmts>
<fonts count="4">
<font><sz val="11"/><color rgb="FF141A17"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="11"/><color rgb="FF141A17"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="15"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>
<font><sz val="9"/><color rgb="FF9DB0A6"/><name val="Calibri"/><family val="2"/></font>
</fonts>
<fills count="6">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEEF2F0"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF8FAF9"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFEEF2F0"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF101613"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="5">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left/><right/><top/><bottom style="thin"><color rgb="FFE6EBE8"/></bottom><diagonal/></border>
<border><left/><right/><top style="thin"><color rgb="FF0E8A56"/></top><bottom style="medium"><color rgb="FF0E8A56"/></bottom><diagonal/></border>
<border><left/><right/><top/><bottom style="medium"><color rgb="FF0E8A56"/></bottom><diagonal/></border>
<border><left/><right/><top/><bottom style="medium"><color rgb="FF1CB877"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="21">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
<xf numFmtId="0" fontId="1" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="165" fontId="1" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="165" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="164" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf>
<xf numFmtId="0" fontId="2" fillId="5" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf>
<xf numFmtId="0" fontId="3" fillId="5" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" indent="1"/></xf>
<xf numFmtId="168" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="168" fontId="1" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="166" fontId="1" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="167" fontId="1" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="168" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="166" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="167" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/* ---------- Worksheet XML ---------- */

function cellXml(
  reference: string,
  value: CellValue,
  style: number,
  asDate: boolean
): string {
  const styleAttr = style ? ` s="${style}"` : "";

  if (value === null || value === undefined || value === "") {
    return style ? `<c r="${reference}"${styleAttr}/>` : "";
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    return `<c r="${reference}"${styleAttr}><v>${value}</v></c>`;
  }

  if (typeof value === "boolean") {
    return `<c r="${reference}"${styleAttr} t="b"><v>${value ? 1 : 0}</v></c>`;
  }

  if (asDate) {
    const serial = dateSerial(value);

    if (serial !== null) {
      return `<c r="${reference}"${styleAttr}><v>${serial}</v></c>`;
    }
  }

  const text = escapeXml(value);
  const preserve = /^\s|\s$|\n/.test(text) ? ' xml:space="preserve"' : "";

  return `<c r="${reference}"${styleAttr} t="inlineStr"><is><t${preserve}>${text}</t></is></c>`;
}

function displayLength(value: CellValue, asDate: boolean): number {
  if (value === null || value === undefined) return 0;
  if (asDate) return 12;
  if (typeof value === "number") return value.toFixed(2).length + 2;
  return String(value).length;
}

function worksheetXml(sheet: SheetDefinition): string {
  const money = new Set(sheet.moneyColumns || []);
  const moneyCells = new Set(
    (sheet.moneyCells || []).map(cell => `${cell.row}:${cell.column}`)
  );
  const dates = new Set(sheet.dateColumns || []);
  const columnCount = Math.max(
    sheet.headers.length,
    ...sheet.rows.map(row => row.length)
  );

  const widths: number[] = [];

  for (let c = 0; c < columnCount; c += 1) {
    let width = displayLength(sheet.headers[c], false) + 2;

    for (const row of sheet.rows) {
      width = Math.max(width, displayLength(row[c], dates.has(c)) + 2);
    }

    widths.push(Math.min(Math.max(width + 2, 12), 55));
  }

  const colsXml = widths
    .map(
      (width, index) =>
        `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`
    )
    .join("");

  const headerCells = sheet.headers
    .map((header, c) =>
      cellXml(`${columnLetters(c)}${HEADER_ROW}`, header, STYLE_HEADER, false)
    )
    .join("");

  const lastDataIndex = sheet.rows.length - 1;

  const bodyRows = sheet.rows
    .map((row, r) => {
      const isTotals = Boolean(sheet.totalsRow) && r === lastDataIndex;
      const cells: string[] = [];

      for (let c = 0; c < columnCount; c += 1) {
        const isMoney = money.has(c) || moneyCells.has(`${r}:${c}`);
        const isDate = dates.has(c);

        // Every other row is lightly shaded so long lists are easy to follow.
        const alt = r % 2 === 1;
        let style = alt ? STYLE_TEXT_ALT : STYLE_TEXT;

        if (isTotals) style = isMoney ? STYLE_BOLD_MONEY : STYLE_BOLD;
        else if (isMoney) style = alt ? STYLE_MONEY_ALT : STYLE_MONEY;
        else if (isDate) style = alt ? STYLE_DATE_ALT : STYLE_DATE;

        cells.push(
          cellXml(
            `${columnLetters(c)}${r + HEADER_ROW + 1}`,
            row[c],
            styleFor(style, row[c]),
            isDate
          )
        );
      }

      return `<row r="${r + HEADER_ROW + 1}">${cells.join("")}</row>`;
    })
    .join("");

  const lastColumn = columnLetters(Math.max(columnCount - 1, 0));
  const lastRow = sheet.rows.length + HEADER_ROW;
  const filter =
    sheet.rows.length > 1 && !sheet.totalsRow
      ? `<autoFilter ref="A${HEADER_ROW}:${lastColumn}${lastRow}"/>`
      : "";

  // Every banner cell is styled so the dark fill spans the merged width.
  const banner = (row: number, text: string, style: number, height: number) =>
    `<row r="${row}" ht="${height}" customHeight="1">${Array.from(
      { length: columnCount },
      (_, c) => cellXml(`${columnLetters(c)}${row}`, c ? "" : text, style, false)
    ).join("")}</row>`;
  const titleRows =
    banner(1, sheet.name, STYLE_TITLE, 30) +
    banner(2, `MaxLedger - Generated ${formatDateTime12()}`, STYLE_SUBTITLE, 18);
  const merges =
    columnCount > 1
      ? `<mergeCells count="2"><mergeCell ref="A1:${lastColumn}1"/><mergeCell ref="A2:${lastColumn}2"/></mergeCells>`
      : "";

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><tabColor rgb="FF1CB877"/><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="${HEADER_ROW}" topLeftCell="A${HEADER_ROW + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${colsXml}</cols><sheetData>${titleRows}<row r="${HEADER_ROW}" ht="22" customHeight="1">${headerCells}</row>${bodyRows}</sheetData>${filter}${merges}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

/* ---------- Public API ---------- */

export function buildXlsx(sheets: SheetDefinition[]): Uint8Array {
  const definitions = sheets.length
    ? sheets
    : [{ name: "Sheet1", headers: ["No data"], rows: [] }];

  const used = new Set<string>();
  const names = definitions.map(sheet => sheetName(sheet.name, used));

  const entries: ZipEntry[] = [];

  const add = (name: string, content: string) =>
    entries.push({ name, data: encoder.encode(content) });

  add(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${definitions
      .map(
        (_, index) =>
          `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join("")}</Types>`
  );

  add(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`
  );

  add(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names
      .map(
        (name, index) =>
          `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`
      )
      .join("")}</sheets></workbook>`
  );

  add(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${definitions
      .map(
        (_, index) =>
          `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`
      )
      .join(
        ""
      )}<Relationship Id="rId${definitions.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
  );

  add("xl/styles.xml", STYLES_XML);

  definitions.forEach((sheet, index) => {
    add(`xl/worksheets/sheet${index + 1}.xml`, worksheetXml(sheet));
  });

  return buildZip(entries);
}
