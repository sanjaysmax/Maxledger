import { useEffect, useState } from "react";
import { msUntilNextDay } from "../../services/insights/analyticsPeriod";
import { today as currentDate } from "../../services/money/format";

/**
 * Today's date as "YYYY-MM-DD" in local time. It changes at local midnight and
 * when the app comes back to the foreground, so anything that depends on today
 * can recompute. Between those moments it returns the same string, so it does
 * not cause extra renders.
 */
export function useToday(): string {
  const [today, setToday] = useState(currentDate);

  useEffect(() => {
    let timer: number | undefined;

    const refresh = () => setToday(currentDate());

    const schedule = () => {
      timer = window.setTimeout(() => {
        refresh();
        schedule();
      }, msUntilNextDay(new Date()));
    };

    // A phone can sleep through the timer, so also check when the app returns.
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };

    refresh();
    schedule();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return today;
}
