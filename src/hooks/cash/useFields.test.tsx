// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { render, unmountAll } from "../../testing/render";
import { useFields } from "./useFields";

afterEach(unmountAll);

function show() {
  const seen = {} as { fields: ReturnType<typeof useFields<{ a: string; b: string[] }>> };
  function Probe() {
    seen.fields = useFields(() => ({ a: "x", b: ["1"] }));
    return null;
  }
  render(<Probe />);
  return seen;
}

describe("useFields", () => {
  it("changes one field and keeps the rest and the setter", () => {
    const seen = show();
    const [before, set] = seen.fields;
    act(() => set("a", "y"));
    expect(seen.fields[0]).toEqual({ a: "y", b: ["1"] });
    expect(seen.fields[0].b).toBe(before.b);
    expect(seen.fields[1]).toBe(set);
  });

  it("applies changes made from the old value one after another", () => {
    const seen = show();
    act(() => {
      seen.fields[1]("b", old => [...old, "2"]);
      seen.fields[1]("b", old => [...old, "3"]);
    });
    expect(seen.fields[0].b).toEqual(["1", "2", "3"]);
  });
});
