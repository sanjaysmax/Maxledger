import { useEffect, useState } from "react";
import { isReducedMotion } from "../../services/ui/motionPref";

// The entrance plays once per app session. Coming back to Analytics from
// Insights or Planner shows the screen at once.
let analyticsEntrancePlayed = false;

/**
 * True while the Analytics screen should play its entrance (the first visit
 * of the session, and only with full motion). The class stays for a little
 * longer than the animation, then drops so it never replays on a re-render.
 */
export function useAnalyticsEntrance(): boolean {
  const [entering, setEntering] = useState(
    () => !analyticsEntrancePlayed && !isReducedMotion()
  );

  useEffect(() => {
    if (!entering) return;

    analyticsEntrancePlayed = true;
    const timer = window.setTimeout(() => setEntering(false), 900);

    return () => window.clearTimeout(timer);
  }, [entering]);

  return entering;
}
