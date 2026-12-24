import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { type Tab } from "../../appConfig";
import type { AnalyticsView } from "../../components/analytics/AnalyticsTab";
import { HELP_OPEN_EVENT, tutorialIdFromEvent } from "../../services/help/helpLaunch";
import { useBackClose } from "./useBackClose";

/** Which screen is open, including Help and the Back button. */
export function useAppNavigation() {
  const [activeTab, setActiveTab] = useState<Tab>("home");
  const [analyticsView, setAnalyticsView] = useState<AnalyticsView>("analytics");
  // Opening Help always remounts it, so it starts fresh at the right place.
  const [helpStart, setHelpStart] = useState<{ id?: string; n: number }>({ n: 0 });
  const openHelp = useCallback((tutorialId?: string) => {
    setHelpStart(current => ({ id: tutorialId, n: current.n + 1 }));
    setActiveTab("help");
  }, []);

  // Lets other screens, such as the welcome screen, open the Help Center.
  useEffect(() => {
    const onOpen = (event: Event) => openHelp(tutorialIdFromEvent(event));

    window.addEventListener(HELP_OPEN_EVENT, onOpen);

    return () => window.removeEventListener(HELP_OPEN_EVENT, onOpen);
  }, [openHelp]);

  // The phone's Back button closes the open form first, then returns to Home,
  // and only then leaves the app.
  useBackClose(activeTab !== "home", () => setActiveTab("home"));

  // Each tab is built fresh, so it starts at the top. Without this, a screen
  // opened from a half-scrolled one lands part-way down or gets clamped. It is
  // instant on purpose: a smooth scroll here would fight the screen fade-in.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  return {
    activeTab,
    setActiveTab,
    analyticsView,
    setAnalyticsView,
    helpStart,
    openHelp
  };
}
