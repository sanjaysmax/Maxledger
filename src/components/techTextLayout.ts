// Measures the word and draws one sprite per letter.
import type { Art, Glyph, Settings, Shape, Word } from "./techTextTypes";

const INHERIT = /^(currentcolor|inherit)$/i;

export type Stage = {
  container: Element;
  probe: CanvasRenderingContext2D;
  width: number;
  height: number;
  dpr: number;
  onContextRestored: () => void;
};

export const family = (container: Element, s: Settings) =>
  s.fontFamily || getComputedStyle(container).fontFamily || "sans-serif";
export const fontFor = (container: Element, s: Settings, size: number) =>
  `${s.fontWeight} ${size}px ${family(container, s)}`;

export const palette = (container: Element, s: Settings) => {
  const current = getComputedStyle(container).color || "#000000";
  const pick = (value: string) =>
    !value || INHERIT.test(String(value).trim()) ? current : value;
  return { ink: pick(s.color), accent: pick(s.accentColor) };
};

const setFont = (
  container: Element,
  target: CanvasRenderingContext2D,
  s: Settings,
  size: number
) => {
  target.font = fontFor(container, s, size);
  if ("letterSpacing" in target) target.letterSpacing = `${s.letterSpacing * size}px`;
  target.textAlign = "left";
  target.textBaseline = "alphabetic";
};

const sprite = (
  stage: Stage,
  s: Settings,
  view: Word,
  glyph: Shape,
  stroke: boolean,
  ink: string
): Art => {
  const { container, dpr, onContextRestored } = stage;
  const pad = Math.ceil(s.strokeWidth * 2 + 4);
  const left = glyph.box.x1 - pad;
  const top = glyph.box.y1 - pad;
  const w = glyph.box.x2 - glyph.box.x1 + pad * 2;
  const h = glyph.box.y2 - glyph.box.y1 + pad * 2;
  const image = document.createElement("canvas");
  image.addEventListener("contextrestored", onContextRestored);
  image.width = Math.max(1, Math.ceil(w * dpr));
  image.height = Math.max(1, Math.ceil(h * dpr));
  const c = image.getContext("2d");
  if (!c) return { image, left, top };
  c.setTransform(dpr, 0, 0, dpr, -left * dpr, -top * dpr);
  setFont(container, c, s, view.size);
  if (stroke) {
    c.lineJoin = "round";
    c.lineWidth = s.strokeWidth * 2;
    c.lineCap = "butt";
    c.strokeStyle = ink;
    if (s.lineStyle !== "solid")
      c.setLineDash([Math.max(1, s.dashLength), Math.max(1, s.dashGap)]);
    c.strokeText(glyph.char, glyph.x, view.baseline);
    c.setLineDash([]);
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = "#000000";
    c.fillText(glyph.char, glyph.x, view.baseline);
    c.globalCompositeOperation = "source-over";
  } else {
    c.fillStyle = ink;
    c.fillText(glyph.char, glyph.x, view.baseline);
  }
  return { image, left, top };
};

export const buildWord = (
  stage: Stage,
  s: Settings,
  ink: string,
  previous: Glyph[]
): { word: Word; glyphs: Glyph[] } => {
  const { container, probe, width, height } = stage;
  setFont(container, probe, s, s.fontSize);
  let m = probe.measureText(s.text);
  const fit = Math.min(
    1,
    (width * 0.9) / Math.max(m.actualBoundingBoxLeft + m.actualBoundingBoxRight, 1),
    (height * 0.66) / Math.max(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, 1)
  );
  const size = s.fontSize * fit;
  setFont(container, probe, s, size);
  m = probe.measureText(s.text);
  const inkWidth = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
  const inkHeight = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  const margin = width * 0.05;
  const start =
    s.align === "left"
      ? margin
      : s.align === "right"
        ? width - margin - inkWidth
        : (width - inkWidth) / 2;
  const x = start + m.actualBoundingBoxLeft;
  const baseline = (height - inkHeight) / 2 + m.actualBoundingBoxAscent;
  const xHeight = baseline - probe.measureText("x").actualBoundingBoxAscent;
  const capHeight = baseline - probe.measureText("H").actualBoundingBoxAscent;
  const ascender = baseline - probe.measureText("d").actualBoundingBoxAscent;
  const descender = baseline + probe.measureText("p").actualBoundingBoxDescent;
  const top = baseline - m.actualBoundingBoxAscent;
  const bottom = baseline + m.actualBoundingBoxDescent;
  const inkTop = Math.min(top, capHeight) - 2;
  const inkBottom = Math.max(bottom, baseline) + 2;
  const next: Word = {
    size,
    baseline,
    left: x - m.actualBoundingBoxLeft,
    right: x + m.actualBoundingBoxRight,
    top,
    bottom,
    lines: [
      { y: baseline, label: "baseline" },
      { y: xHeight, label: "x-height" },
      { y: capHeight, label: "cap height" },
      ...(capHeight - ascender > Math.max(11, size * 0.06)
        ? [{ y: ascender, label: "ascender" }]
        : []),
      { y: descender, label: "descender" }
    ],
    bands: [
      { y0: xHeight, y1: baseline, up: true, order: 0 },
      { y0: capHeight, y1: xHeight, up: true, order: 1 },
      { y0: inkTop, y1: capHeight, up: true, order: 2 },
      { y0: baseline, y1: inkBottom, up: false, order: 1 }
    ].filter(band => band.y1 - band.y0 > 0.5)
  };
  const chars = Array.from(s.text);
  const glyphs: Glyph[] = [];
  let prefix = "";
  chars.forEach((char, i) => {
    prefix += char;
    const own = probe.measureText(char);
    const gx = x + probe.measureText(prefix).width - own.width;
    if (!char.trim()) return;
    const base = {
      char,
      x: gx,
      box: {
        x1: gx - own.actualBoundingBoxLeft,
        y1: baseline - own.actualBoundingBoxAscent,
        x2: gx + own.actualBoundingBoxRight,
        y2: baseline + own.actualBoundingBoxDescent
      }
    };
    const kept = previous[glyphs.length];
    const sameGlyph = kept?.char === char && kept.index === i;
    glyphs.push({
      ...base,
      offset: sameGlyph ? kept.offset : { x: 0, y: 0 },
      velocity: sameGlyph ? kept.velocity : { x: 0, y: 0 },
      outline: sameGlyph ? kept.outline : 0,
      shown: sameGlyph ? kept.shown : 1,
      cells: null,
      assembled: 0,
      index: i,
      fill: sprite(stage, s, next, base, false, ink),
      dashes: sprite(stage, s, next, base, true, ink)
    });
  });

  return { word: next, glyphs };
};
