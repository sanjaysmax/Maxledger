import type { Glyph, Kick, Word } from "./techTextTypes";

/** What the animation frame and the pointer handlers both read and change. */
export function createState() {
  return {
    word: null as Word | null,
    glyphs: [] as Glyph[],
    kicks: [] as Kick[],
    pulse: 0,
    dragging: -1,
    introducing: false,
    pointer: { x: 0, y: 0, inside: false },
    press: { x: 0, y: 0, time: 0, index: -1 },
    grab: { x: 0, y: 0 },
    frame: { x1: 0, y1: 0, x2: 0, y2: 0, alpha: 0, index: -1 }
  };
}

export type State = ReturnType<typeof createState>;
