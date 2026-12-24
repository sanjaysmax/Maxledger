// Draws one whole frame.
import { drawAssembling, drawFilling, ensureCells } from "./techTextIntro";
import { smoothstep } from "./techTextMath";
import { blit, drawFrame, drawLines, drawReveal, type Scene } from "./techTextPaint";
import type { Settings, Word } from "./techTextTypes";

export interface Look {
  view: Word;
  accent: string;
  intro: Settings["intro"];
  progress: number;
  guideAlpha: number;
}

export function paintScene(
  scene: Scene,
  s: Settings,
  { view, accent, intro, progress, guideAlpha }: Look,
  introducing: boolean
) {
  const { ctx, canvas, dpr, glyphs, presence } = scene;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const glyph of glyphs) {
    const moved = Math.hypot(glyph.offset.x, glyph.offset.y);
    if (moved > 1) {
      ctx.globalAlpha = Math.min(1, moved / 24) * 0.55;
      blit(dpr, ctx, glyph.dashes, 0, 0, 0, 0);
      ctx.globalAlpha = 1;
    }
  }
  if (introducing && intro === "metrics") {
    drawLines(scene, s, view, accent, 1 - smoothstep(0.84, 1, progress), k =>
      smoothstep(0.02 + 0.04 * k, 0.2 + 0.04 * k, progress)
    );
  } else if (guideAlpha > 0.005) {
    drawLines(scene, s, view, accent, guideAlpha * 0.6, () => 1);
  }
  glyphs.forEach((glyph, i) => {
    if (introducing && intro === "assemble") {
      ensureCells(dpr, glyph, view);
      if (progress < glyph.assembled) {
        drawAssembling(scene, glyph, progress, accent);
        return;
      }
    }
    if (introducing && intro === "metrics") {
      const lead = glyphs.length > 1 ? i / (glyphs.length - 1) : 0;
      if (progress < 0.72 + 0.28 * lead) {
        drawFilling(scene, glyph, lead, progress, view);
        return;
      }
    }
    if (glyph.shown < 0.001) return;
    if (glyph.outline < 0.999) {
      ctx.globalAlpha = (1 - glyph.outline) * glyph.shown;
      blit(dpr, ctx, glyph.fill, glyph.offset.x, glyph.offset.y, 0, 0);
    }
    if (glyph.outline > 0.001) {
      ctx.globalAlpha = glyph.outline * glyph.shown;
      blit(dpr, ctx, glyph.dashes, glyph.offset.x, glyph.offset.y, 0, 0);
    }
    ctx.globalAlpha = 1;
  });
  if (presence > 0.001) drawReveal(scene, s);
  drawFrame(scene, s, accent);
}
