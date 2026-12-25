import { describe, expect, it } from "vitest";
import { buildXlsx, type SheetDefinition } from "./xlsx";

/*
 * A small, independent reader for the files buildXlsx makes. It does not share
 * any code with xlsx.ts (the CRC is computed bit by bit here, the writer uses a
 * lookup table), so a wrong byte in the writer shows up as a mismatch.
 */

interface ZipPart {
  name: string;
  data: Uint8Array;
  crcStored: number;
  crcLocal: number;
  localOffset: number;
}

function crc32Slow(bytes: Uint8Array): number {
  let crc = 0xffffffff;

  for (const byte of bytes) {
    crc ^= byte;

    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }

  return (crc ^ 0xffffffff) >>> 0;
}

function readZip(bytes: Uint8Array): ZipPart[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder("utf-8", { fatal: true });

  // The end record is the last 22 bytes (the writer adds no comment).
  const end = bytes.length - 22;

  expect(view.getUint32(end, true)).toBe(0x06054b50);

  const count = view.getUint16(end + 10, true);

  expect(view.getUint16(end + 8, true)).toBe(count);

  const centralSize = view.getUint32(end + 12, true);
  const centralStart = view.getUint32(end + 16, true);

  expect(centralStart + centralSize).toBe(end);

  const parts: ZipPart[] = [];
  let position = centralStart;

  for (let index = 0; index < count; index += 1) {
    expect(view.getUint32(position, true)).toBe(0x02014b50);

    const crcStored = view.getUint32(position + 16, true);
    const compressed = view.getUint32(position + 20, true);
    const size = view.getUint32(position + 24, true);
    const nameLength = view.getUint16(position + 28, true);
    const localOffset = view.getUint32(position + 42, true);
    const name = decoder.decode(bytes.slice(position + 46, position + 46 + nameLength));

    expect(compressed).toBe(size);
    expect(view.getUint16(position + 10, true)).toBe(0); // stored, not compressed

    expect(view.getUint32(localOffset, true)).toBe(0x04034b50);

    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtra = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtra;

    expect(decoder.decode(bytes.slice(localOffset + 30, dataStart - localExtra))).toBe(
      name
    );
    expect(view.getUint32(localOffset + 18, true)).toBe(size);
    expect(view.getUint32(localOffset + 22, true)).toBe(size);

    parts.push({
      name,
      data: bytes.slice(dataStart, dataStart + size),
      crcStored,
      crcLocal: view.getUint32(localOffset + 14, true),
      localOffset
    });

    position += 46 + nameLength;
  }

  expect(position).toBe(end);

  return parts;
}

/** Throws if the text is not well-formed XML (tags nested and closed, quoted attributes, valid &entities;). */
function assertWellFormedXml(xml: string, label: string) {
  const fail = (why: string): never => {
    throw new Error(`${label}: ${why}`);
  };

  const body = xml.replace(/^<\?xml[^>]*\?>\s*/, "");
  const stack: string[] = [];
  const tag = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_:][\w:.-]*="[^"<]*")*)\s*(\/?)>/y;
  let index = 0;
  let rootClosed = false;

  while (index < body.length) {
    if (body[index] === "<") {
      tag.lastIndex = index;
      const match = tag.exec(body);

      if (!match) return fail(`bad tag near "${body.slice(index, index + 40)}"`);

      const [whole, closing, name, , selfClosing] = match;

      if (rootClosed) fail("content after the root element");

      if (closing) {
        if (stack.pop() !== name) fail(`unexpected </${name}>`);
        if (stack.length === 0) rootClosed = true;
      } else if (!selfClosing) {
        stack.push(name);
      } else if (stack.length === 0) {
        rootClosed = true;
      }

      index += whole.length;
    } else {
      const next = body.indexOf("<", index);
      const text = body.slice(index, next === -1 ? body.length : next);

      if (/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(text)) {
        fail(`bad & in text "${text.slice(0, 40)}"`);
      }

      // eslint-disable-next-line no-control-regex
      if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text))
        fail("illegal character");

      index += text.length;
    }
  }

  if (stack.length > 0) fail(`<${stack[stack.length - 1]}> is never closed`);
  if (!rootClosed) fail("no root element");
}

const decode = (part: ZipPart) => new TextDecoder().decode(part.data);

function open(sheets: SheetDefinition[]) {
  const parts = readZip(buildXlsx(sheets));
  const byName = new Map(parts.map(part => [part.name, part]));

  return {
    parts,
    text: (name: string) => {
      const part = byName.get(name);

      if (!part) throw new Error(`missing part ${name}`);

      return decode(part);
    }
  };
}

const sample: SheetDefinition = {
  name: "Transactions",
  headers: ["Date", "Title", "Amount", "Paid"],
  rows: [
    ["2026-01-01", "Wedding shoot", 12500.5, true],
    ["2026-01-02", "Cab & fuel <north>", 340, false],
    ["2026-01-03", "Total", 12840.5, null]
  ],
  dateColumns: [0],
  moneyColumns: [2]
};

describe("buildXlsx: the file is a valid ZIP", () => {
  it("has correct headers, offsets, sizes and CRCs for every part", () => {
    const { parts } = open([sample]);

    for (const part of parts) {
      const real = crc32Slow(part.data);

      expect(part.crcStored, `${part.name} (central)`).toBe(real);
      expect(part.crcLocal, `${part.name} (local)`).toBe(real);
    }
  });

  it("contains every part a workbook needs, once each", () => {
    const { parts } = open([sample, { ...sample, name: "Second" }]);
    const names = parts.map(part => part.name).sort();

    expect(names).toEqual(
      [
        "[Content_Types].xml",
        "_rels/.rels",
        "xl/_rels/workbook.xml.rels",
        "xl/styles.xml",
        "xl/workbook.xml",
        "xl/worksheets/sheet1.xml",
        "xl/worksheets/sheet2.xml"
      ].sort()
    );
  });

  it("stays valid for a large sheet", () => {
    const rows = Array.from({ length: 5000 }, (_, index) => [
      "2026-02-01",
      `Row ${index}`,
      index * 1.25,
      index % 2 === 0
    ]);

    const { parts, text } = open([{ ...sample, rows }]);

    for (const part of parts) expect(part.crcStored).toBe(crc32Slow(part.data));

    assertWellFormedXml(text("xl/worksheets/sheet1.xml"), "sheet1");
    expect(text("xl/worksheets/sheet1.xml")).toContain('r="C5001"');
  });
});

describe("buildXlsx: every XML part is well formed", () => {
  it("passes for normal, empty and awkward sheets", () => {
    const awkward: SheetDefinition = {
      name: "Names: [a/b]*?",
      headers: ['He said "hi"', "A & B", "<tag>", "Naïve ₹ 日本 😀"],
      rows: [
        ["x\u0001y", "  padded  ", "line1\nline2", Number.NaN],
        [null, undefined, "", Number.POSITIVE_INFINITY]
      ]
    };

    const { parts } = open([sample, awkward, { name: "Empty", headers: [], rows: [] }]);

    for (const part of parts) {
      if (part.name.endsWith(".xml") || part.name.endsWith(".rels")) {
        assertWellFormedXml(decode(part), part.name);
      }
    }
  });

  it("the checker itself rejects broken XML", () => {
    expect(() => assertWellFormedXml("<a><b></a>", "t")).toThrow();
    expect(() => assertWellFormedXml("<a>x & y</a>", "t")).toThrow();
    expect(() => assertWellFormedXml("<a>", "t")).toThrow();
    expect(() => assertWellFormedXml("<a b=1/>", "t")).toThrow();
  });
});

describe("buildXlsx: sheet names", () => {
  it("cleans illegal characters, limits to 31 characters and keeps names unique", () => {
    const long = "A very long sheet name that goes past the limit";
    const { text } = open([
      { name: "Names: [a/b]*?", headers: ["x"], rows: [] },
      { name: long, headers: ["x"], rows: [] },
      { name: long, headers: ["x"], rows: [] },
      { name: "transactions", headers: ["x"], rows: [] },
      { name: "Transactions", headers: ["x"], rows: [] }
    ]);

    const names = [...text("xl/workbook.xml").matchAll(/<sheet name="([^"]*)"/g)].map(
      match => match[1]
    );

    expect(names).toHaveLength(5);
    expect(names.every(name => name.length <= 31)).toBe(true);
    expect(names.some(name => /[\\/?*[\]:]/.test(name))).toBe(false);
    expect(new Set(names.map(name => name.toLowerCase())).size).toBe(5);
  });

  it("writes one default sheet when there are none", () => {
    const { text } = open([]);

    expect(text("xl/workbook.xml")).toContain('<sheet name="Sheet1"');
  });
});

describe("buildXlsx: cell contents", () => {
  const sheet = (xml: string) => xml;

  it("writes numbers, booleans, dates and text in the right cell types", () => {
    const xml = sheet(open([sample]).text("xl/worksheets/sheet1.xml"));

    // 1 Jan 2026 is day 46023 in an Excel workbook.
    expect(xml).toMatch(/<c r="A4" s="3"><v>46023<\/v><\/c>/);
    expect(xml).toMatch(/<c r="C4" s="2"><v>12500.5<\/v><\/c>/);
    expect(xml).toMatch(/<c r="D4"[^>]* t="b"><v>1<\/v><\/c>/);
    expect(xml).toMatch(/<c r="D5"[^>]* t="b"><v>0<\/v><\/c>/);
    expect(xml).toContain("<t>Wedding shoot</t>");
  });

  it("escapes markup characters and removes illegal control characters", () => {
    const xml = open([sample, { name: "B", headers: ["h"], rows: [["x\u0001y"]] }]).text(
      "xl/worksheets/sheet1.xml"
    );

    expect(xml).toContain("Cab &amp; fuel &lt;north&gt;");
    expect(xml).not.toContain("Cab & fuel");

    const second = open([{ name: "B", headers: ["h"], rows: [["x\u0001y"]] }]).text(
      "xl/worksheets/sheet1.xml"
    );

    expect(second).toContain("<t>xy</t>");
  });

  it("keeps leading and trailing spaces and line breaks", () => {
    const xml = open([
      { name: "S", headers: ["h"], rows: [["  padded  "], ["a\nb"]] }
    ]).text("xl/worksheets/sheet1.xml");

    expect(xml).toContain('<t xml:space="preserve">  padded  </t>');
    expect(xml).toContain('<t xml:space="preserve">a\nb</t>');
  });

  it("leaves out numbers that are not finite instead of writing broken XML", () => {
    const xml = open([
      { name: "S", headers: ["h"], rows: [[Number.NaN], [Number.POSITIVE_INFINITY], [7]] }
    ]).text("xl/worksheets/sheet1.xml");

    expect(xml).not.toContain("NaN");
    expect(xml).not.toContain("Infinity");
    expect(xml).toContain("<v>7</v>");
  });

  it("styles the totals row in bold, with bold money", () => {
    const xml = open([{ ...sample, totalsRow: true }]).text("xl/worksheets/sheet1.xml");

    // Last data row is row 4: money column C uses style 5, others style 4.
    expect(xml).toMatch(/<c r="C6" s="5">/);
    expect(xml).toMatch(/<row r="6">(?:<c r="[A-D]6" s="[45]"[^>]*>[^]*?)<\/row>/);
    // A totals row has no filter button row.
    expect(xml).not.toContain("<autoFilter");
  });

  it("adds a filter over the whole table for ordinary sheets", () => {
    const xml = open([sample]).text("xl/worksheets/sheet1.xml");

    expect(xml).toContain('<autoFilter ref="A3:D6"/>');
  });

  it("writes the header row first, frozen, with one column definition per column", () => {
    const xml = open([sample]).text("xl/worksheets/sheet1.xml");

    expect(xml).toContain('<c r="A3" s="1" t="inlineStr"><is><t>Date</t></is></c>');
    expect(xml).toContain('state="frozen"');
    expect(xml.match(/<col /g)).toHaveLength(4);
  });
});

describe("buildXlsx: money in single cells", () => {
  it("formats only the listed cells as money, in plain and shaded rows", () => {
    const xml = open([
      {
        name: "Summary",
        headers: ["Item", "Value"],
        rows: [
          ["Revenue", 1000], // data row 0: plain row, money
          ["Margin %", 12.5], // data row 1: shaded row, plain number
          ["Profit", 400], // data row 2: plain row, money
          ["Cost", 50] // data row 3: shaded row, money
        ],
        moneyCells: [
          { row: 0, column: 1 },
          { row: 2, column: 1 },
          { row: 3, column: 1 }
        ]
      }
    ]).text("xl/worksheets/sheet1.xml");

    expect(xml).toMatch(/<c r="B4" s="2"><v>1000<\/v><\/c>/); // money
    expect(xml).toMatch(/<c r="B5" s="7"><v>12.5<\/v><\/c>/); // shaded plain
    expect(xml).toMatch(/<c r="B6" s="2"><v>400<\/v><\/c>/); // money
    expect(xml).toMatch(/<c r="B7" s="8"><v>50<\/v><\/c>/); // shaded money
  });
});
