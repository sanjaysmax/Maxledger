import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { signInWithGoogle } from "../../services/cloud/account";
import BrandMark from "../shared/BrandMark";
import LegalScreen from "../shared/LegalScreen";
import type { LegalDocId } from "../../services/app/legalContent";
import TechText from "./TechText";
import {
  redirectErrorMessage,
  signInErrorMessage
} from "../../services/cloud/signupLimit";

interface Props {
  /** Open the app without signing in. Data stays on this device. */
  onGuest?: () => void;
}

export default function GoogleAuth({ onGuest }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() =>
    redirectErrorMessage(window.location.search, window.location.hash)
  );
  const [legal, setLegal] = useState<LegalDocId | null>(null);
  // The canvas cannot read CSS variables, so resolve the green token once.
  const [accent] = useState(
    () =>
      getComputedStyle(document.documentElement).getPropertyValue("--green").trim() ||
      "#42df98"
  );

  // Remove a returned sign-in error from the address, so a reload is clean.
  useEffect(() => {
    if (redirectErrorMessage(window.location.search, window.location.hash)) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  async function handleSignIn() {
    setLoading(true);
    setError("");

    try {
      await signInWithGoogle();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Sign-in failed.";
      setError(signInErrorMessage(message));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app-shell auth-screen">
      <div className="auth-main">
        <header className="auth-hero">
          <div className="auth-brand">
            <BrandMark className="auth-logo" size={48} />
            <div className="auth-wordmark auth-wordmark-fx">
              <TechText
                text="MaxLedger"
                fontSize={34}
                fontWeight={600}
                letterSpacing={-0.02}
                align="left"
                reach={90}
                specks={8}
                labels={false}
                accentColor={accent}
              />
            </div>
          </div>
          <h1>
            Income, dues and event payouts in <em>one ledger</em>
          </h1>
          <p>Sign in with Google to open your ledger.</p>
        </header>

        {/* Decorative sample of the app, hidden from screen readers. */}
        <div className="auth-preview" aria-hidden="true">
          <div className="auth-preview-total">
            <span>Balance</span>
            <strong>₹84,350</strong>
          </div>
          <svg className="auth-spark" viewBox="0 0 240 40" preserveAspectRatio="none">
            <defs>
              <linearGradient id="auth-spark-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#42df98" stopOpacity="0.28" />
                <stop offset="1" stopColor="#42df98" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0 32 L30 26 L58 29 L90 18 L124 22 L158 11 L196 14 L240 3 L240 40 L0 40 Z"
              fill="url(#auth-spark-fill)"
            />
            <path
              d="M0 32 L30 26 L58 29 L90 18 L124 22 L158 11 L196 14 L240 3"
              fill="none"
              stroke="#42df98"
              strokeWidth="1.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <ul>
            <li>
              <span>Wedding event payout</span>
              <b className="in">+₹18,500</b>
            </li>
            <li>
              <span>Sound and lights</span>
              <b className="out">−₹6,200</b>
            </li>
            <li>
              <span>Pending from Rao Events</span>
              <b className="due">₹32,000</b>
            </li>
          </ul>
        </div>
      </div>

      <section className="auth-card">
        <button
          type="button"
          className="auth-google"
          onClick={handleSignIn}
          disabled={loading}
          aria-busy={loading}
        >
          <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
          </svg>
          {loading ? "Connecting…" : "Continue with Google"}
        </button>

        {onGuest && (
          <button
            type="button"
            className="auth-guest"
            onClick={onGuest}
            disabled={loading}
          >
            Continue as guest
          </button>
        )}

        {error && (
          <p role="alert" className="auth-error">
            {error}
          </p>
        )}

        <small className="auth-note">
          <ShieldCheck size={16} strokeWidth={1.5} aria-hidden="true" />
          {onGuest
            ? "Guest data stays on this device only, with no cloud backup."
            : "Your existing local data stays on this device."}
        </small>

        <p className="legal-consent">
          By continuing, you agree to the Terms and Privacy Policy.
        </p>

        <div className="legal-links">
          <button type="button" onClick={() => setLegal("privacy")}>
            Privacy Policy
          </button>
          <button type="button" onClick={() => setLegal("terms")}>
            Terms &amp; Conditions
          </button>
        </div>
      </section>

      {legal && <LegalScreen start={legal} onClose={() => setLegal(null)} />}
    </main>
  );
}
