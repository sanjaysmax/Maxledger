import { useEffect, useState } from "react";
import { isReducedMotion } from "../../services/ui/motionPref";

// The entrance plays once per app session. Coming back to Categories from
// another tab shows the screen at once.
let categoriesEntrancePlayed = false;

/**
 * True while the Categories screen should play its entrance (the first visit of
 * the session, and only with full motion). The class stays a little longer than
 * the longest animation, then drops so it never replays on a re-render.
 */
export function useCategoriesEntrance(): boolean {
  const [entering, setEntering] = useState(
    () => !categoriesEntrancePlayed && !isReducedMotion()
  );

  useEffect(() => {
    if (!entering) return;

    categoriesEntrancePlayed = true;
    const timer = window.setTimeout(() => setEntering(false), 900);

    return () => window.clearTimeout(timer);
  }, [entering]);

  return entering;
}
