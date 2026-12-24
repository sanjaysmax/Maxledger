import { useEffect, useState } from "react";
import { isReducedMotion } from "../../services/ui/motionPref";

// The entrance plays once per app session. Switching back to Insights from
// Analytics or Planner shows the screen at once.
let insightsEntrancePlayed = false;

/**
 * True while the Insights screen should play its entrance (the first visit of
 * the session, and only with full motion). The class stays a little longer than
 * the longest animation, then drops so it never replays on a re-render.
 */
export function useInsightsEntrance(): boolean {
  const [entering, setEntering] = useState(
    () => !insightsEntrancePlayed && !isReducedMotion()
  );

  useEffect(() => {
    if (!entering) return;

    insightsEntrancePlayed = true;
    const timer = window.setTimeout(() => setEntering(false), 900);

    return () => window.clearTimeout(timer);
  }, [entering]);

  return entering;
}
