// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { canvasLog, fakeCanvas, pointer } from "../../testing/fakeCanvas";
import { render, unmountAll } from "../../testing/render";
import TechText from "./TechText";

afterEach(() => {
  unmountAll();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const drawn = (call: string) => canvasLog.filter(line => line.startsWith(call));
const mount = (node: React.ReactNode) =>
  render(node).querySelector(".tech-text") as HTMLElement;

describe("TechText", () => {
  it("names itself and draws every letter", () => {
    const frames = fakeCanvas();
    const box = mount(<TechText text="Max" fontSize={34} />);
    frames.step(3);

    expect(box.getAttribute("aria-label")).toBe("Max");
    for (const letter of ["M", "a", "x"]) {
      expect(drawn(`fillText "${letter}"`).length).toBeGreaterThan(0);
    }
    expect(drawn("drawImage").length).toBeGreaterThan(0);
  });

  it("stays still when the phone asks for reduced motion", () => {
    const frames = fakeCanvas({ reducedMotion: true });
    mount(<TechText text="Max" intro="assemble" />);
    frames.step(200);

    expect(frames.waiting()).toBe(0);
  });

  it("draws a labelled selection under the pointer and allows a drag", () => {
    const frames = fakeCanvas();
    const box = mount(<TechText text="Max" fontSize={40} />);
    frames.step(3);
    pointer(box, "pointermove", 140, 40);
    frames.step(20);

    expect(box.style.cursor).toBe("grab");
    expect(drawn('fillText "').some(line => line.includes("×"))).toBe(true);

    pointer(box, "pointerdown", 140, 40);
    pointer(box, "pointermove", 170, 50);
    frames.step(20);

    expect(box.style.cursor).toBe("grabbing");
  });

  it.each(["type", "assemble", "metrics"] as const)("plays the %s intro", intro => {
    const frames = fakeCanvas();
    mount(<TechText text="Max" intro={intro} sweep={false} />);
    frames.step(40);
    const during = canvasLog.length;
    frames.step(300);

    expect(during).toBeGreaterThan(0);
    expect(frames.waiting()).toBe(0);
  });

  it("stops drawing once it is removed", () => {
    const frames = fakeCanvas();
    mount(<TechText text="Max" />);
    frames.step(3);
    unmountAll();

    expect(frames.waiting()).toBe(0);
  });
});
