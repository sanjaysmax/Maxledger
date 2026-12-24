// A stand-in for the browser canvas, which jsdom does not have. It records every
// drawing call, and lets a test step animation frames by hand.
import { act } from "react";
import { vi } from "vitest";

export const canvasLog: string[] = [];

const show = (value: unknown): string => {
  if (typeof value === "number") return String(Math.round(value * 1000) / 1000);
  if (value instanceof HTMLCanvasElement) return `canvas ${value.width}x${value.height}`;
  return JSON.stringify(value) ?? "undefined";
};

const record = (name: string, args: unknown[]) =>
  canvasLog.push(`${name} ${args.map(show).join(" ")}`);

function fakeContext(canvas: HTMLCanvasElement) {
  const state: Record<string, unknown> = { font: "10px x", letterSpacing: "0px" };
  const size = () => Number(/([\d.]+)px/.exec(String(state.font))?.[1] ?? 10);
  const methods: Record<string, (...args: never[]) => unknown> = {
    measureText: (text: string) => ({
      width: text.length * size() * 0.6,
      actualBoundingBoxLeft: 1,
      actualBoundingBoxRight: text.length * size() * 0.6,
      actualBoundingBoxAscent: size() * (/[a-z]/.test(text[0] ?? "") ? 0.55 : 0.72),
      actualBoundingBoxDescent: text.includes("g") ? size() * 0.2 : 1
    }),
    getImageData: () => {
      const data = new Uint8ClampedArray(canvas.width * canvas.height * 4);
      for (let i = 3; i < data.length; i += 44) data[i] = 255;
      return { data };
    },
    createRadialGradient: (...args: number[]) => {
      record("gradient", args);
      return { addColorStop: (...stop: unknown[]) => record("stop", stop) };
    }
  };

  return new Proxy(state, {
    has: (target, key) => key in target,
    get: (target, key: string) =>
      methods[key] ??
      (key in target ? target[key] : (...args: unknown[]) => record(key, args)),
    set: (target, key: string, value) => {
      target[key] = value;
      if (typeof value !== "object") record(`set ${key}`, [value]);
      return true;
    }
  });
}

/** Installs the fakes. Call `step` to run animation frames of 16 ms each. */
export function fakeCanvas({ reducedMotion = false, width = 320, height = 80 } = {}) {
  canvasLog.length = 0;
  let now = 1000;
  let queue: FrameRequestCallback[] = [];
  const contexts = new WeakMap<HTMLCanvasElement, unknown>();

  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (
    this: HTMLCanvasElement
  ) {
    if (!contexts.has(this)) contexts.set(this, fakeContext(this));
    return contexts.get(this) as never;
  });
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(height);
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => queue.push(run));
  vi.stubGlobal("cancelAnimationFrame", () => (queue = []));
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: reducedMotion && query.includes("reduced-motion"),
    addEventListener: () => {},
    removeEventListener: () => {}
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private seen: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        this.seen([{ isIntersecting: true }]);
      }
      disconnect() {}
    }
  );

  return {
    waiting: () => queue.length,
    step(frames = 1) {
      for (let i = 0; i < frames && queue.length; i++) {
        now += 16;
        const due = queue;
        queue = [];
        act(() => due.forEach(run => run(now)));
      }
    }
  };
}

/** A pointer event at a point inside the component. */
export function pointer(target: Element, kind: string, x: number, y: number) {
  const event = new MouseEvent(kind, { clientX: x, clientY: y, button: 0 });
  Object.assign(event, { pointerType: "mouse", pointerId: 1 });
  act(() => void target.dispatchEvent(event));
}
