import {
  useEffect,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction
} from "react";
import { today } from "../../services/money/format";
import { generateAutomatic } from "../../services/planner/recurringGenerate";
import { showToast } from "../../services/ui/toast";
import type { AppData } from "../../types";

/** Adds the automatic recurring entries that are due. */
export function useRecurringAutoAdd({
  loaded,
  recurringEntries,
  dataRef,
  setData
}: {
  loaded: boolean;
  recurringEntries: AppData["recurringEntries"];
  dataRef: MutableRefObject<AppData>;
  setData: Dispatch<SetStateAction<AppData>>;
}) {
  // Creates the transactions for automatic recurring entries that are due.
  // It runs when the data first loads, when recurring entries change, and when
  // the app comes back to the front (a new day may have started). Running it
  // again never creates a duplicate: each occurrence has a fixed id.
  useEffect(() => {
    if (!loaded) return;

    const run = () => {
      const now = Date.now();
      const { created } = generateAutomatic(dataRef.current, today(), now);

      if (created === 0) return;

      setData(current => generateAutomatic(current, today(), now).data);
      showToast(
        created === 1
          ? "Added 1 recurring transaction"
          : `Added ${created} recurring transactions`,
        4000
      );
    };

    run();

    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };

    document.addEventListener("visibilitychange", onVisible);

    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [loaded, recurringEntries, dataRef, setData]);
}
