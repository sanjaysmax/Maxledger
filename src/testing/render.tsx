// Small render helper for screen tests. It uses React's own act and react-dom, so
// no testing library is needed. A test file that imports it must start with
// "// @vitest-environment jsdom".
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const roots: Root[] = [];

export function render(node: ReactNode): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  roots.push(root);
  return host;
}

export function unmountAll(): void {
  roots.splice(0).forEach(root => act(() => root.unmount()));
  document.body.replaceChildren();
}

export async function click(element: Element | null | undefined): Promise<void> {
  if (!(element instanceof HTMLElement)) throw new Error("Nothing to click");
  await act(async () => element.click());
}

export const buttonNamed = (name: string): HTMLButtonElement | undefined =>
  Array.from(document.querySelectorAll("button")).find(
    button => (button.getAttribute("aria-label") ?? button.textContent?.trim()) === name
  );

/** Runs a hook in a throwaway component. `result.current` is its latest value. */
export function renderHook<T>(hook: () => T): { current: T } {
  const result = {} as { current: T };

  function Probe() {
    result.current = hook();
    return null;
  }

  render(<Probe />);
  return result;
}

/** Types into a React-controlled input, as a person would. */
export function type(input: Element | null | undefined, value: string): void {
  if (!(input instanceof HTMLInputElement)) throw new Error("Nothing to type into");
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
