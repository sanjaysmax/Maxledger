import { useEffect, useState } from "react";
import { isReducedMotion } from "../../services/ui/motionPref";

// The entrance plays once per app session. Coming back to Recurring entries from another
// tab shows the screen at once.
let recurringEntrancePlayed = false;

/**
 * True while the Recurring screen should play its entrance (the first visit of
 * the session, and only with full motion). The class stays a little longer than
 * the longest animation, then drops so it never replays on a re-render.
 */
export function useRecurringEntrance(): boolean {
  const [entering, setEntering] = useState(
    () => !recurringEntrancePlayed && !isReducedMotion()
  );

  useEffect(() => {
    if (!entering) return;

    recurringEntrancePlayed = true;
    const timer = window.setTimeout(() => setEntering(false), 900);

    return () => window.clearTimeout(timer);
  }, [entering]);

  return entering;
}
