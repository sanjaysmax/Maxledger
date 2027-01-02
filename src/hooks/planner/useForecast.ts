import { useEffect, useMemo, useState } from "react";
import {
  buildForecast,
  forecastWindow,
  type ForecastInput,
  type ForecastPeriod
} from "../../services/planner/forecast";
import { balanceChangeRows } from "../../services/planner/forecastView";
import { formatDate, moneyFromPaise } from "../../services/money/format";
import { fromPaise } from "../../services/money/money";
import {
  loadPlannerStart,
  savePlannerStart,
  type PlannerStart
} from "../../services/planner/plannerStart";
import { addDays } from "../../services/planner/recurrence";
import { useToday } from "../shared/useToday";
import { auth } from "../../services/cloud/supabase";

/** The chosen period, the starting amount and the forecast worked out from them. */
export function useForecast(props: ForecastInput) {
  const {
    transactions,
    pendingPayments,
    recurringEntries,
    cashDistributions,
    deletedTransactionIds
  } = props;

  // The screen is rebuilt on sign-out, so the account cannot change under it.
  const uid = auth.currentUser?.uid ?? "guest";
  const today = useToday();
  const [period, setPeriod] = useState<ForecastPeriod>("30d");
  const [customFrom, setCustomFrom] = useState(today);
  const [customTo, setCustomTo] = useState(() => addDays(today, 29));
  const [withEstimate, setWithEstimate] = useState(false);
  const [start, setStart] = useState<PlannerStart | null>(null);
  // The saved starting amount is read from the device. Until it has been read,
  // the forecast is not drawn, so the big balance never jumps from one amount
  // to another.
  const [startLoaded, setStartLoaded] = useState(false);
  const [undoStart, setUndoStart] = useState<PlannerStart | null>(null);
  const [popKey, setPopKey] = useState(0);
  const [announcement, setAnnouncement] = useState("");

  const startPaise = start?.paise ?? null;

  useEffect(() => {
    let alive = true;

    void loadPlannerStart(uid).then(saved => {
      if (!alive) return;

      if (saved) setStart(saved);
      setStartLoaded(true);
    });

    return () => {
      alive = false;
    };
  }, [uid]);

  // The "back to recorded balance" undo is only offered for a few seconds.
  useEffect(() => {
    if (!undoStart) return;

    const timer = window.setTimeout(() => setUndoStart(null), 8000);

    return () => window.clearTimeout(timer);
  }, [undoStart]);

  const range = useMemo(
    () => forecastWindow(period, today, { from: customFrom, to: customTo }),
    [period, today, customFrom, customTo]
  );

  const result = useMemo(
    () =>
      range && startLoaded
        ? buildForecast(
            {
              transactions,
              pendingPayments,
              recurringEntries,
              cashDistributions,
              deletedTransactionIds
            },
            { window: range, today, startingBalancePaise: startPaise }
          )
        : null,
    [
      range,
      startLoaded,
      today,
      startPaise,
      transactions,
      pendingPayments,
      recurringEntries,
      cashDistributions,
      deletedTransactionIds
    ]
  );

  const showEstimate = withEstimate && !!result?.estimate.available;

  const balanceData = useMemo(
    () =>
      (result?.rows ?? []).map(row => ({
        date: row.date,
        known: fromPaise(row.balancePaise),
        estimate: fromPaise(row.balanceWithEstimatePaise)
      })),
    [result]
  );

  const changeRows = useMemo(() => balanceChangeRows(result?.rows ?? []), [result]);

  const choosePeriod = (item: { id: ForecastPeriod; label: string }) => {
    if (item.id === period) return;

    setPeriod(item.id);
    setAnnouncement(`Showing ${item.label}.`);
  };

  const settle = (next: PlannerStart | null, message: string) => {
    setStart(next);
    setPopKey(key => key + 1);
    setAnnouncement(message);
    void savePlannerStart(uid, next);
  };

  const applyStart = (paise: number) => {
    if (!result) return;

    setUndoStart(null);
    settle(
      { paise, setOn: today },
      `Forecast now starts from ${moneyFromPaise(paise)}. Projected balance on ${formatDate(result.window.to)}: ${moneyFromPaise(result.closingPaise + paise - result.currentBalancePaise)}.`
    );
  };

  const resetStart = () => {
    setUndoStart(start);
    settle(null, "Forecast now starts from your recorded balance.");
  };

  const undoReset = () => {
    if (!undoStart) return;

    settle(undoStart, `Forecast starts from ${moneyFromPaise(undoStart.paise)} again.`);
    setUndoStart(null);
  };

  return {
    today,
    view: { period, choosePeriod, range, announcement, popKey },
    custom: { customFrom, setCustomFrom, customTo, setCustomTo },
    estimate: { withEstimate, setWithEstimate, showEstimate },
    start: {
      start,
      startPaise,
      startLoaded,
      undoStart,
      applyStart,
      resetStart,
      undoReset
    },
    result,
    balanceData,
    changeRows
  };
}
