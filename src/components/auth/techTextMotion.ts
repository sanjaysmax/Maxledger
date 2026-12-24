// How the letters move from one animation frame to the next.
import { approach, smoothstep } from "./techTextMath";
import type { State } from "./techTextState";

const SPRING = 320;
const KICK_DECAY = 0.62;

export const dampingFor = (bounce: number) => 2 * Math.sqrt(SPRING) * (1 - bounce * 0.96);

/** The letter at, or just beside, a point. -1 when there is none. */
export function glyphAt({ word, glyphs }: State, x: number, y: number) {
  if (!word || y < word.top - 24 || y > word.bottom + 24) return -1;
  let best = -1;
  let bestDistance = Infinity;
  glyphs.forEach((glyph, i) => {
    const x1 = glyph.box.x1 + glyph.offset.x;
    const x2 = glyph.box.x2 + glyph.offset.x;
    const d = x < x1 ? x1 - x : x > x2 ? x - x2 : 0;
    if (d < bestDistance) {
      bestDistance = d;
      best = i;
    }
  });
  return bestDistance < 28 ? best : -1;
}

/** A click bumps one letter, and the bump travels to its neighbours. */
export function kick({ word, glyphs, kicks, pulse }: State, index: number) {
  const strength = (word ? word.size : 120) * 11;
  kicks.push({ index, at: pulse, velocity: strength });
  for (let d = 1; d < glyphs.length; d++) {
    const velocity = strength * Math.pow(KICK_DECAY, d);
    if (velocity < 30) break;
    for (const j of [index - d, index + d]) {
      if (j >= 0 && j < glyphs.length)
        kicks.push({ index: j, at: pulse + d * 0.055, velocity });
    }
  }
}

function releaseKicks({ glyphs, kicks, pulse }: State) {
  for (let k = kicks.length - 1; k >= 0; k--) {
    if (kicks[k].at > pulse) continue;
    const glyph = glyphs[kicks[k].index];
    if (glyph) glyph.velocity.y -= kicks[k].velocity;
    kicks.splice(k, 1);
  }
}

/** Springs the letters home. True while any of them is still moving. */
export function moveGlyphs(state: State, dt: number, damping: number) {
  releaseKicks(state);
  const { pointer, grab, dragging } = state;
  let moving = false;
  state.glyphs.forEach((glyph, i) => {
    if (i === dragging) {
      glyph.offset.x = approach(glyph.offset.x, pointer.x - grab.x, dt, 0.03);
      glyph.offset.y = approach(glyph.offset.y, pointer.y - grab.y, dt, 0.03);
      glyph.velocity.x = 0;
      glyph.velocity.y = 0;
      moving = true;
      return;
    }
    const { offset, velocity } = glyph;
    if (
      Math.abs(offset.x) < 0.05 &&
      Math.abs(offset.y) < 0.05 &&
      Math.hypot(velocity.x, velocity.y) < 0.5
    ) {
      offset.x = 0;
      offset.y = 0;
      velocity.x = 0;
      velocity.y = 0;
      return;
    }
    velocity.x += (-SPRING * offset.x - damping * velocity.x) * dt;
    velocity.y += (-SPRING * offset.y - damping * velocity.y) * dt;
    offset.x += velocity.x * dt;
    offset.y += velocity.y * dt;
    moving = true;
  });
  return moving;
}

/** Shows letters one by one. Returns the letter being typed, or -1. */
export function typeLetters({ glyphs }: State, typingIntro: boolean, progress: number) {
  if (!typingIntro) {
    glyphs.forEach(glyph => {
      glyph.shown = 1;
    });
    return -1;
  }
  const step = 0.86 / glyphs.length;
  const cursorAt = Math.min(glyphs.length - 1, Math.floor(progress / step));
  glyphs.forEach((glyph, i) => {
    glyph.shown =
      i < cursorAt
        ? 1
        : i === cursorAt
          ? smoothstep(0, step * 0.3, progress - i * step)
          : 0;
  });
  return progress < 0.93 ? cursorAt : -1;
}

/** Glides the selection box to the focused letter, or fades it out. */
export function followFrame(
  { glyphs, frame, dragging }: State,
  focus: number,
  selection: boolean,
  dt: number
) {
  if (focus >= 0 && selection) {
    const glyph = glyphs[focus];
    const bx1 = glyph.box.x1 + glyph.offset.x - 6;
    const by1 = glyph.box.y1 + glyph.offset.y - 6;
    const bx2 = glyph.box.x2 + glyph.offset.x + 6;
    const by2 = glyph.box.y2 + glyph.offset.y + 6;
    if (frame.index < 0 || frame.alpha < 0.02) {
      frame.x1 = bx1;
      frame.y1 = by1;
      frame.x2 = bx2;
      frame.y2 = by2;
    }
    const glide = focus === dragging ? 0.02 : 0.08;
    frame.x1 = approach(frame.x1, bx1, dt, glide);
    frame.y1 = approach(frame.y1, by1, dt, glide);
    frame.x2 = approach(frame.x2, bx2, dt, glide);
    frame.y2 = approach(frame.y2, by2, dt, glide);
    frame.index = focus;
  }
  frame.alpha = approach(frame.alpha, focus >= 0 && selection ? 1 : 0, dt, 0.1);
}

/** Fades each letter between solid and outline. True while any is still fading. */
export function fadeOutlines(
  { glyphs, introducing }: State,
  targetFor: (index: number) => number,
  dt: number
) {
  let moving = false;
  glyphs.forEach((glyph, i) => {
    const target = targetFor(i);
    if (introducing && glyph.shown === 0) glyph.outline = target;
    glyph.outline = approach(glyph.outline, target, dt, 0.09);
    if (Math.abs(glyph.outline - target) > 0.002) moving = true;
    else glyph.outline = target;
  });
  return moving;
}
