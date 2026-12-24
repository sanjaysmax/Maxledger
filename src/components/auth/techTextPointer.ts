// Hover, drag and click on the word.
import { glyphAt, kick } from "./techTextMotion";
import type { State } from "./techTextState";
import type { Settings } from "./techTextTypes";

interface Input {
  container: HTMLElement;
  state: State;
  settings: () => Settings | null;
  reducedMotion: () => boolean;
  wake: () => void;
}

/** Listens on the container. Returns a function that stops listening. */
export function attachPointer({
  container,
  state,
  settings,
  reducedMotion,
  wake
}: Input) {
  const { pointer, press, grab } = state;

  const locate = (e: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
  };
  const onMove = (e: PointerEvent) => {
    locate(e);
    pointer.inside = true;
    wake();
  };
  const onLeave = () => {
    if (state.dragging >= 0) return;
    pointer.inside = false;
    wake();
  };
  const onDown = (e: PointerEvent) => {
    locate(e);
    pointer.inside = true;
    const s = settings();
    const primary = e.pointerType !== "mouse" || e.button === 0;
    const index =
      state.introducing || !primary ? -1 : glyphAt(state, pointer.x, pointer.y);
    press.x = pointer.x;
    press.y = pointer.y;
    press.time = performance.now();
    press.index = index;
    if (s?.draggable && index >= 0) {
      state.dragging = index;
      grab.x = pointer.x - state.glyphs[index].offset.x;
      grab.y = pointer.y - state.glyphs[index].offset.y;
      container.setPointerCapture?.(e.pointerId);
    }
    wake();
  };
  const onUp = (e: PointerEvent) => {
    if (state.dragging >= 0) {
      state.dragging = -1;
      container.releasePointerCapture?.(e.pointerId);
      const rect = container.getBoundingClientRect();
      pointer.inside =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
    }
    if (
      e.type === "pointerup" &&
      press.index >= 0 &&
      settings()?.clickKick &&
      !reducedMotion() &&
      performance.now() - press.time < 450
    ) {
      const rect = container.getBoundingClientRect();
      if (
        Math.hypot(e.clientX - rect.left - press.x, e.clientY - rect.top - press.y) < 6
      ) {
        kick(state, press.index);
      }
    }
    press.index = -1;
    wake();
  };

  container.addEventListener("pointermove", onMove, { passive: true });
  container.addEventListener("pointerenter", onMove, { passive: true });
  container.addEventListener("pointerdown", onDown, { passive: true });
  container.addEventListener("pointerup", onUp, { passive: true });
  container.addEventListener("pointercancel", onUp, { passive: true });
  container.addEventListener("pointerleave", onLeave, { passive: true });

  return () => {
    container.removeEventListener("pointermove", onMove);
    container.removeEventListener("pointerenter", onMove);
    container.removeEventListener("pointerdown", onDown);
    container.removeEventListener("pointerup", onUp);
    container.removeEventListener("pointercancel", onUp);
    container.removeEventListener("pointerleave", onLeave);
  };
}
