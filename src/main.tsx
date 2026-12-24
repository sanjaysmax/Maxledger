import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import GoogleAuth from "./components/auth/GoogleAuth";
import WelcomeScreen from "./components/auth/WelcomeScreen";
import ErrorBoundary from "./components/shared/ErrorBoundary";
import Skeleton from "./components/shared/Skeleton";
import AppLockGate from "./components/auth/AppLockGate";
import { Preferences } from "@capacitor/preferences";
import { INTRO_TUTORIAL_ID, requestHelp } from "./services/help/helpLaunch";
import { auth, onAuthStateChanged } from "./services/cloud/supabase";
import {
  accountChanged,
  cancelAllReminders
} from "./services/reminders/paymentReminders";
import { onGuestModeChange, readGuestMode, setGuestMode } from "./services/app/guestMode";
import { startCrashReporting } from "./services/app/crashReporting";
import "@fontsource-variable/inter";
import "./styles/index.css";
import { initMotion } from "./services/ui/motionPref";

void startCrashReporting();

function Root() {
  const [user, setUser] = useState<typeof auth.currentUser>(null);
  const [checking, setChecking] = useState(true);
  const [guest, setGuest] = useState(false);
  const [guestChecked, setGuestChecked] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    let previousUid: string | null = null;

    return onAuthStateChanged(auth, currentUser => {
      const nextUid = currentUser?.uid ?? null;

      // Reminders hold names and amounts of the account that was signed in.
      // Sign-out, account deletion and a switch to another account all end
      // here, so clear them. The next account plans its own when its data loads.
      if (accountChanged(previousUid, nextUid)) void cancelAllReminders();

      previousUid = nextUid;
      setUser(currentUser);
      setChecking(false);
    });
  }, []);

  // Guest mode is remembered on this device until the person signs in.
  useEffect(() => {
    let cancelled = false;

    void readGuestMode().then(on => {
      if (cancelled) return;
      setGuest(on);
      setGuestChecked(true);
    });

    const stop = onGuestModeChange(setGuest);

    return () => {
      cancelled = true;
      stop();
    };
  }, []);

  // Signing in ends guest mode, so signing out later returns to the sign-in screen.
  useEffect(() => {
    if (user && guest) void setGuestMode(false);
  }, [user, guest]);

  // Show the welcome screen once per account on each device.
  useEffect(() => {
    if (!user) {
      setShowWelcome(false);
      return;
    }

    let cancelled = false;
    const key = `maxledger_welcomed_${user.uid}`;

    Preferences.get({ key })
      .then(({ value }) => {
        if (!cancelled) setShowWelcome(!value);
      })
      .catch(() => {
        if (!cancelled) setShowWelcome(false);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  function dismissWelcome() {
    setShowWelcome(false);

    if (user) {
      void Preferences.set({
        key: `maxledger_welcomed_${user.uid}`,
        value: "1"
      }).catch(() => undefined);
    }
  }

  // Start Tutorial closes the welcome screen, then opens the first lesson.
  function startTutorial() {
    dismissWelcome();
    requestHelp(INTRO_TUTORIAL_ID);
  }

  if (checking || !guestChecked) {
    return (
      <main className="app-shell" aria-busy="true">
        <Skeleton rows={4} label="Checking sign-in" />
      </main>
    );
  }

  if (!user) {
    // key forces a fresh load of the ledger when moving between guest and account.
    return guest ? (
      <App key="guest" />
    ) : (
      <GoogleAuth onGuest={() => void setGuestMode(true)} />
    );
  }

  const isNewAccount =
    Boolean(user.metadata?.creationTime) &&
    user.metadata.creationTime === user.metadata.lastSignInTime;

  return (
    <>
      <App key={user.uid} />
      {showWelcome && (
        <WelcomeScreen
          displayName={user.displayName || ""}
          email={user.email || ""}
          isNewAccount={isNewAccount}
          onContinue={dismissWelcome}
          onStartTutorial={startTutorial}
          onSkip={dismissWelcome}
        />
      )}
    </>
  );
}

function mount() {
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <ErrorBoundary scope="app">
        <AppLockGate>
          <Root />
        </AppLockGate>
      </ErrorBoundary>
    </React.StrictMode>
  );
}

// Read the saved Motion setting before the first render, but never wait long.
void Promise.race([initMotion(), new Promise<void>(resolve => setTimeout(resolve, 300))])
  .catch(() => undefined)
  .finally(mount);
