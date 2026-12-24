import { useCallback, useEffect, useState } from "react";
import {
  loadBalanceVisible,
  saveBalanceVisible
} from "../../services/ui/balanceVisibility";

/** The eye button: whether amounts are shown, and how they are written. */
export function useBalanceVisibility() {
  // null until the saved eye choice is read. Amounts stay hidden until then, so
  // a person who chose "hide" never sees a flash of their balance on launch.
  const [balanceChoice, setBalanceChoice] = useState<boolean | null>(null);
  const balanceVisible = balanceChoice ?? false;

  useEffect(() => {
    let cancelled = false;

    void loadBalanceVisible().then(saved => {
      // A tap on the eye before this finishes wins over the saved value.
      if (!cancelled) setBalanceChoice(current => current ?? saved);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Same output as before. Kept the same function between renders, so the
  // dashboard and the list rows are not redrawn just because Home re-rendered.
  const money = useCallback(
    (amount: number) =>
      balanceVisible
        ? `₹${amount.toLocaleString("en-IN", {
            maximumFractionDigits: 2
          })}`
        : "₹••••••",
    [balanceVisible]
  );

  function toggleBalance() {
    const next = !balanceVisible;
    setBalanceChoice(next);
    void saveBalanceVisible(next);
  }

  return {
    balanceVisible,
    toggleBalance,
    money
  };
}
