// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, unmountAll } from "../testing/render";
import type { AppData } from "../types";
import { useDataHandlers } from "./useDataHandlers";

const dismissToast = vi.hoisted(() => vi.fn());
vi.mock("../services/toast", () => ({ dismissToast, showToast: vi.fn() }));
afterEach(unmountAll);

describe("restoreLedger", () => {
  it("ends a pending undo, saves the restored copy and goes Home", () => {
    const setData = vi.fn();
    const onRestored = vi.fn();
    let handlers!: ReturnType<typeof useDataHandlers>;

    function Probe() {
      handlers = useDataHandlers({
        setData,
        dataRef: { current: {} as AppData },
        applyUndoable: vi.fn(),
        onRestored
      });
      return null;
    }

    render(<Probe />);
    act(() => handlers.restoreLedger({ transactions: [], restoreEpoch: 7 } as never));

    expect(dismissToast).toHaveBeenCalledOnce();
    expect(setData.mock.calls[0][0]).toMatchObject({
      restoreEpoch: 7,
      budgets: [],
      cashDistributions: []
    });
    expect(onRestored).toHaveBeenCalledOnce();
  });
});
