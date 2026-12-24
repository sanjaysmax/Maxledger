import { useEffect, useMemo, useRef, useState } from "react";
import { isReducedMotion } from "../../services/ui/motionPref";
import type { Transaction } from "../../types";

// The Home list entrance plays once per app session, not on every tab visit.
let homeListPlayed = false;

/** How rows of the Home list arrive. */
export function useHomeListMotion({
  loaded,
  transactions
}: {
  loaded: boolean;
  transactions: Transaction[];
}) {
  // Rows that were not in the list a moment ago (a new entry, or a delete that
  // was undone) slide in once. Nothing animates while the data first loads.
  const knownIdsRef = useRef<Set<string> | null>(null);

  const newTransactionIds = useMemo(() => {
    const known = knownIdsRef.current;
    if (!known) return new Set<string>();

    return new Set(transactions.filter(item => !known.has(item.id)).map(item => item.id));
  }, [transactions]);

  useEffect(() => {
    if (!loaded) return;
    knownIdsRef.current = new Set(transactions.map(item => item.id));
  }, [loaded, transactions]);

  // Home list: rows rise in once (first 6), then slide when the sort or the
  // type filter changes.
  const [listEntering, setListEntering] = useState(
    () => !homeListPlayed && !isReducedMotion()
  );

  useEffect(() => {
    if (!loaded || !listEntering) return;

    homeListPlayed = true;
    const timer = window.setTimeout(() => setListEntering(false), 900);
    return () => window.clearTimeout(timer);
  }, [loaded, listEntering]);

  return {
    newTransactionIds,
    listEntering
  };
}
