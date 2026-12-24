import { useEffect, useRef, useState } from "react";
import { EMPTY_DATA } from "../../appConfig";
import { settleDeletedIds } from "../../services/data/dataMerge";
import { withListDefaults } from "../../services/data/ledgerChanges";
import { LocalDataUnreadableError, loadData } from "../../services/saving/storage";
import type { AppData } from "../../types";

/** The ledger held in memory, and reading it from this device at start. */
export function useLedger() {
  const [data, setData] = useState<AppData>(EMPTY_DATA);
  const [loaded, setLoaded] = useState(false);
  const [storageError, setStorageError] = useState("");
  // True when the saved ledger exists but cannot be read. Nothing is saved then.
  const [dataUnreadable, setDataUnreadable] = useState(false);

  // The latest data, readable from event handlers without waiting for a render.
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;

  // While an "Undo" toast is showing, changes are saved on this device only.
  // A delete that gets undone therefore never reaches the cloud or other
  // devices; once the toast is gone the delete is final and syncs normally.
  const holdCloudRef = useRef(false);
  const undoEntryRef = useRef<object | null>(null);

  useEffect(() => {
    let active = true;

    loadData()
      .then(saved => {
        if (active) {
          setData(settleDeletedIds(withListDefaults(saved)));
          setLoaded(true);
        }
      })
      .catch(error => {
        if (!active) return;

        // Keep "loaded" false so no save runs and the stored ledger stays as is.
        if (error instanceof LocalDataUnreadableError) {
          setDataUnreadable(true);
          return;
        }

        setStorageError("Unable to load saved data.");
        setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  return {
    data,
    setData,
    loaded,
    storageError,
    setStorageError,
    dataUnreadable,
    dataRef,
    holdCloudRef,
    undoEntryRef
  };
}
