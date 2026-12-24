import { useEffect, useRef } from "react";

/**
 * A drawn check shown after a save has already committed. It never blocks a
 * tap. Unmounts itself after about a second.
 *
 * It is picture only (aria-hidden). Screen readers hear "Saved" from the
 * always-present live region in App.tsx, because a role="status" element that
 * is added together with its text is often not announced.
 */
export default function SuccessCheck({ onDone }: { onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const timer = window.setTimeout(() => done.current(), 1100);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="success-check" aria-hidden="true">
      <svg viewBox="0 0 52 52" width="28" height="28" fill="none" aria-hidden="true">
        <circle className="sc-ring" cx="26" cy="26" r="23" pathLength="1" />
        <path className="sc-tick" d="M15 27l8 8 14-16" pathLength="1" />
      </svg>
      <span>Saved</span>
    </div>
  );
}
