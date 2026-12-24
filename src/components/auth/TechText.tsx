import { useEffect, useRef } from "react";

import { isReducedMotion } from "../../services/ui/motionPref";
import { buildWord, family, fontFor, palette } from "./techTextLayout";
import { approach, clamp01 } from "./techTextMath";
import {
  dampingFor,
  fadeOutlines,
  followFrame,
  glyphAt,
  moveGlyphs,
  typeLetters
} from "./techTextMotion";
import type { Scene } from "./techTextPaint";
import { attachPointer } from "./techTextPointer";
import { paintScene } from "./techTextScene";
import { createState } from "./techTextState";
import type { Settings, TechTextProps, Word } from "./techTextTypes";
import "./TechText.css";

export type { TechTextProps };

const INTRO_DELAY = 0.15;

const TechText = ({
  text = "React Bits",
  fontFamily = "",
  fontWeight = 600,
  fontSize = 150,
  letterSpacing = -0.05,
  color = "currentColor",
  accentColor = "currentColor",
  align = "center",
  reach = 200,
  softness = 0.7,
  dashLength = 4,
  dashGap = 2,
  strokeWidth = 1.5,
  lineStyle = "dashed",
  reveal = "letter",
  specks = 15,
  selection = true,
  labels = true,
  draggable = true,
  bounce = 0.4,
  sweep = true,
  speed = 1,
  clickKick = true,
  intro = "none",
  introDuration = 2,
  guides = false,
  className = "",
  style
}: TechTextProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const settingsRef = useRef<Settings | null>(null);
  const wakeRef = useRef<() => void>(() => {});

  useEffect(() => {
    settingsRef.current = {
      text,
      fontFamily,
      fontWeight,
      fontSize,
      letterSpacing,
      color,
      accentColor,
      align,
      reach,
      softness,
      dashLength,
      dashGap,
      strokeWidth,
      lineStyle,
      reveal,
      specks,
      selection,
      labels,
      draggable,
      bounce,
      sweep,
      speed,
      clickKick,
      intro,
      introDuration,
      guides
    };
    wakeRef.current();
  });

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const scratch = document.createElement("canvas");
    const scratchCtx = scratch.getContext("2d");
    if (!container || !canvas || !ctx || !scratchCtx) return undefined;

    const phoneReduces = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    // Read when used: the saved in-app choice can load after the first render.
    const reducedMotion = () => phoneReduces || isReducedMotion();
    const state = createState();
    const { pointer, frame, kicks } = state;
    let width = 1;
    let height = 1;
    let dpr = 1;
    let raf = 0;
    let last = performance.now();
    let visible = false;
    let alive = true;
    let layoutKey = "";
    let sizeDirty = true;
    let requestedFont = "";
    let presence = 0;
    let clock = 0;
    let placed = false;
    let cursor = "";
    let introClock = 0;
    let introKind = "";
    let fontsReady = !document.fonts;
    let guideAlpha = 0;
    const lens = { x: 0, y: 0 };

    const invalidateLayout = () => {
      layoutKey = "";
      wakeRef.current();
    };

    const fontsLoaded = () => {
      fontsReady = true;
      invalidateLayout();
    };

    const ensureLayout = (s: Settings, ink: string): Word => {
      const key = [
        s.text,
        family(container, s),
        s.fontWeight,
        s.fontSize,
        s.letterSpacing,
        s.align,
        ink,
        s.dashLength,
        s.dashGap,
        s.strokeWidth,
        s.lineStyle,
        width,
        height,
        dpr
      ].join("|");
      if (key === layoutKey && state.word) return state.word;
      layoutKey = key;
      const wanted = fontFor(container, s, 64);
      if (document.fonts && wanted !== requestedFont) {
        requestedFont = wanted;
        document.fonts.load(wanted, s.text).then(invalidateLayout, invalidateLayout);
      }

      const stage = {
        container,
        probe: scratchCtx,
        width,
        height,
        dpr,
        onContextRestored: invalidateLayout
      };
      const previous = state.glyphs;
      const built = buildWord(stage, s, ink, previous);
      state.word = built.word;
      state.glyphs = built.glyphs;
      const held = state.dragging;
      if (held >= 0 && built.glyphs[held]?.index !== previous[held]?.index)
        state.dragging = -1;
      if (
        frame.index >= 0 &&
        built.glyphs[frame.index]?.char !== previous[frame.index]?.char
      )
        frame.index = -1;
      return built.word;
    };

    const tick = (now: number) => {
      raf = 0;
      const s = settingsRef.current;
      if (!s) return;
      if (sizeDirty) {
        sizeDirty = false;
        width = Math.max(1, container.clientWidth);
        height = Math.max(1, container.clientHeight);
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        const pixelWidth = Math.round(width * dpr);
        const pixelHeight = Math.round(height * dpr);
        if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
        if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const { ink, accent } = palette(container, s);
      const view = ensureLayout(s, ink);
      const { glyphs, dragging } = state;

      if (s.intro !== introKind) {
        introKind = s.intro;
        introClock = 0;
      }
      const introOn = introKind !== "none" && !reducedMotion() && glyphs.length > 0;
      if (introOn && fontsReady) introClock += dt;
      const progress = introOn
        ? clamp01((introClock - INTRO_DELAY) / Math.max(0.3, s.introDuration))
        : 1;
      const introducing = introOn && progress < 1;
      state.introducing = introducing;

      const sweeping =
        !introducing && s.sweep && !reducedMotion() && !pointer.inside && dragging < 0;
      if (sweeping) clock += dt * s.speed;
      state.pulse += dt;
      let targetX = pointer.x;
      let targetY = pointer.y;
      if (sweeping) {
        targetX =
          view.left + (view.right - view.left) * (0.5 - 0.5 * Math.cos(clock * 0.45));
        targetY =
          view.top + (view.bottom - view.top) * (0.45 + 0.1 * Math.sin(clock * 0.8));
      }
      const active = !introducing && (pointer.inside || sweeping || dragging >= 0);
      if (active && !placed) {
        lens.x = targetX;
        lens.y = targetY;
      }
      if (active) {
        const lag = pointer.inside ? 0.05 : 0.22;
        lens.x = approach(lens.x, targetX, dt, lag);
        lens.y = approach(lens.y, targetY, dt, lag);
      }
      placed = active;
      presence = approach(
        presence,
        s.reveal === "area" && active && dragging < 0 ? 1 : 0,
        dt,
        0.16
      );

      let moving = moveGlyphs(state, dt, dampingFor(clamp01(s.bounce)));
      const typing = typeLetters(state, introducing && introKind === "type", progress);

      const focus = introducing
        ? typing
        : dragging >= 0
          ? dragging
          : active
            ? glyphAt(state, lens.x, lens.y)
            : -1;
      followFrame(state, focus, s.selection, dt);

      const outlineFor = (i: number) =>
        introducing
          ? introKind === "type" && (i === typing || (typing >= 0 && i > typing))
            ? 1
            : 0
          : s.reveal === "letter" && i === focus && i !== dragging
            ? 1
            : 0;
      if (fadeOutlines(state, outlineFor, dt)) moving = true;

      guideAlpha = approach(
        guideAlpha,
        s.guides && !introducing && (focus >= 0 || presence > 0.4) ? 1 : 0,
        dt,
        0.14
      );

      const hovering = !introducing && focus >= 0 && pointer.inside;
      const nextCursor =
        dragging >= 0
          ? "grabbing"
          : hovering && s.draggable
            ? "grab"
            : hovering && s.clickKick
              ? "pointer"
              : "";
      if (nextCursor !== cursor) {
        cursor = nextCursor;
        container.style.cursor = nextCursor;
      }

      const scene: Scene = {
        ctx,
        canvas,
        scratch,
        scratchCtx,
        width,
        dpr,
        lens,
        presence,
        pulse: state.pulse,
        frame,
        glyphs
      };
      const look = { view, accent, intro: s.intro, progress, guideAlpha };
      paintScene(scene, s, look, introducing);

      const settling =
        moving ||
        introducing ||
        kicks.length > 0 ||
        (guideAlpha > 0.005 && guideAlpha < 0.995) ||
        Math.abs(presence - (s.reveal === "area" && active && dragging < 0 ? 1 : 0)) >
          0.002 ||
        (frame.alpha > 0.01 && frame.alpha < 0.99);
      if ((active || settling) && visible && alive) raf = requestAnimationFrame(tick);
    };

    const wake = () => {
      if (raf || !visible || !alive) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    wakeRef.current = wake;

    const resize = () => {
      sizeDirty = true;
      wake();
    };

    const detachPointer = attachPointer({
      container,
      state,
      settings: () => settingsRef.current,
      reducedMotion,
      wake
    });
    canvas.addEventListener("contextrestored", invalidateLayout);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);
    window.addEventListener("resize", resize, { passive: true });
    const intersectionObserver = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      wake();
    });
    intersectionObserver.observe(container);
    const themeObserver = new MutationObserver(wake);
    for (const node of [document.documentElement, document.body]) {
      if (node)
        themeObserver.observe(node, {
          attributes: true,
          attributeFilter: ["class", "style", "data-theme"]
        });
    }
    const schemeQuery = window.matchMedia?.("(prefers-color-scheme: dark)");
    schemeQuery?.addEventListener?.("change", wake);
    if (document.fonts) document.fonts.ready.then(fontsLoaded, fontsLoaded);

    resize();

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      wakeRef.current = () => {};
      resizeObserver.disconnect();
      window.removeEventListener("resize", resize);
      intersectionObserver.disconnect();
      themeObserver.disconnect();
      schemeQuery?.removeEventListener?.("change", wake);
      container.style.cursor = "";
      detachPointer();
      canvas.removeEventListener("contextrestored", invalidateLayout);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`tech-text ${className}`.trim()}
      style={style}
      role="img"
      aria-label={text}
    >
      <canvas ref={canvasRef} className="tech-text-canvas" />
    </div>
  );
};

export default TechText;
