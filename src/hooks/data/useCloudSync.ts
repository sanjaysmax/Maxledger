import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction
} from "react";
import { CLOUD_SAVE_QUIET_MS, type SyncState } from "../../appConfig";
import { settleDeletedIds } from "../../services/data/dataMerge";
import { dismissToast } from "../../services/ui/toast";
import { hasCloudAccount, saveData, saveDataMerged } from "../../services/saving/storage";
import {
  canShowMerged,
  cloudPushDelay,
  shouldRefreshFromCloud
} from "../../services/cloud/syncRules";
import type { AppData } from "../../types";

type Options = {
  data: AppData;
  setData: Dispatch<SetStateAction<AppData>>;
  dataRef: MutableRefObject<AppData>;
  loaded: boolean;
  setStorageError: (message: string) => void;
  // True while an Undo toast is showing: saves stay on this device.
  holdCloudRef: MutableRefObject<boolean>;
  undoEntryRef: MutableRefObject<object | null>;
};

// Saves the ledger on the device at once, uploads it to the cloud after edits
// pause, brings in changes from other phones, and reports the sync state.
// retrySync() asks for an upload now.
export function useCloudSync({
  data,
  setData,
  dataRef,
  loaded,
  setStorageError,
  holdCloudRef,
  undoEntryRef
}: Options) {
  const [syncState, setSyncState] = useState<SyncState>("idle");
  const [retryTick, setRetryTick] = useState(0);
  const syncRunRef = useRef(0);
  // The cloud save waiting for the quiet period to end, if any, and the last
  // retry number seen (a new number means "upload now", not "wait").
  const pendingCloudRef = useRef<(() => void) | null>(null);
  const lastRetryTickRef = useRef(0);

  const retrySync = useCallback(() => setRetryTick(tick => tick + 1), []);

  // Saving on the device is immediate. The upload to the cloud waits until
  // edits have paused, then sends the ledger once.
  useEffect(() => {
    if (!loaded) return;

    const run = ++syncRunRef.current;
    const retried = retryTick !== lastRetryTickRef.current;
    lastRetryTickRef.current = retryTick;
    let timer: number | undefined;
    // Set when this effect ends, including when the screen closes on sign-out,
    // so a device write that finishes afterwards cannot start an upload timer.
    let ended = false;

    const fail = (error: unknown) => {
      if (run !== syncRunRef.current) return;

      // Offline is expected, not an error. The data is safe on the device
      // and syncs automatically when the connection returns.
      if (!navigator.onLine) {
        setStorageError("");
        setSyncState("offline");
        return;
      }

      setSyncState("error");
      setStorageError(
        error instanceof Error
          ? error.message
          : "Unable to save your data. Your local data may still be available."
      );
    };

    const pushToCloud = () => {
      window.clearTimeout(timer);
      if (pendingCloudRef.current === pushToCloud) pendingCloudRef.current = null;
      if (run !== syncRunRef.current) return;

      // An Undo is showing: the cloud save is sent when it ends.
      if (holdCloudRef.current) {
        setSyncState("local");
        return;
      }

      saveDataMerged(data, { skipLocalWrite: true })
        .then(result => {
          if (run !== syncRunRef.current) return;

          // Changes made on another phone are shown now, so checks such as
          // "how much is still owed" never use records that are out of date.
          if (canShowMerged(result.merged, dataRef.current, data)) {
            setData(settleDeletedIds(result.merged));
          }

          setStorageError("");
          setSyncState(result.status === "synced" ? "synced" : "local");
        })
        .catch(fail);
    };

    setSyncState("syncing");

    saveData(data, { localOnly: true })
      .then(() => {
        if (ended || run !== syncRunRef.current) return;

        setStorageError("");

        if (holdCloudRef.current || !hasCloudAccount()) {
          setSyncState("local");
          return;
        }

        // Upload now after a retry or when the app is not on screen;
        // otherwise wait for a pause in editing.
        pendingCloudRef.current = pushToCloud;
        const wait = cloudPushDelay(
          retried,
          document.visibilityState,
          CLOUD_SAVE_QUIET_MS
        );
        timer = window.setTimeout(pushToCloud, wait);
      })
      .catch(fail);

    return () => {
      ended = true;
      window.clearTimeout(timer);
      if (pendingCloudRef.current === pushToCloud) pendingCloudRef.current = null;
    };
  }, [data, loaded, retryTick, dataRef, holdCloudRef, setData, setStorageError]);

  // When the app comes back to the front, bring in changes made on another
  // phone. A phone left open for days would otherwise keep showing old records
  // and could accept a receipt that another phone already recorded.
  useEffect(() => {
    if (!loaded) return;

    const refresh = () => {
      // Skips while an edit is waiting to upload or an Undo is showing: those
      // saves merge anyway.
      if (
        !shouldRefreshFromCloud({
          visibility: document.visibilityState,
          holdingForUndo: holdCloudRef.current,
          uploadWaiting: Boolean(pendingCloudRef.current),
          signedIn: hasCloudAccount()
        })
      ) {
        return;
      }

      const snapshot = dataRef.current;

      saveDataMerged(snapshot, { skipLocalWrite: true })
        .then(result => {
          if (canShowMerged(result.merged, dataRef.current, snapshot)) {
            setData(settleDeletedIds(result.merged));
          }
        })
        .catch(error => {
          // Offline is normal. The next save or return to the app tries again.
          console.warn("Could not bring in changes from the cloud:", error);
        });
    };

    document.addEventListener("visibilitychange", refresh);

    return () => document.removeEventListener("visibilitychange", refresh);
  }, [loaded, dataRef, holdCloudRef, setData]);

  // Leaving the app makes a pending delete final, and sends any cloud save
  // that was still waiting, so neither is left unsynced.
  useEffect(() => {
    const onLeave = () => {
      if (undoEntryRef.current) dismissToast();
      pendingCloudRef.current?.();
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") onLeave();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onLeave);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onLeave);
    };
  }, [undoEntryRef]);

  useEffect(() => {
    const goOnline = () => retrySync();
    const goOffline = () => setSyncState("offline");

    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [retrySync]);

  return { syncState, retrySync };
}
