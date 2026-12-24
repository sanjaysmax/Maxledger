import { useEffect, type MutableRefObject } from "react";

// The add / edit form is a bottom sheet. While it is open: focus moves into
// it, the page behind does not scroll, and focus goes back to whatever
// opened it when it closes. Also never leaves an exit timer behind if the
// app unmounts.
export function useSheetLifecycle(
  showForm: boolean,
  formRef: MutableRefObject<HTMLFormElement | null>,
  closeTimerRef: MutableRefObject<number | undefined>
) {
  useEffect(() => {
    if (!showForm) return;

    const opener = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const form = formRef.current;
    const amountField = form?.querySelector<HTMLInputElement>('input[name="amount"]');

    if (form?.dataset.mode === "add" && amountField && !amountField.disabled) {
      amountField.focus({ preventScroll: true });
    } else {
      form?.focus({ preventScroll: true });
    }

    return () => {
      document.body.style.overflow = previousOverflow;

      if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [showForm, formRef]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== undefined) {
        // The timer id is set after this effect runs, so the cleanup must read
        // the latest value. Copying it now would always be undefined.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, [closeTimerRef]);
}
