// Keeps Tab and Shift+Tab inside the open sheet.
export function trapTab(
  event: { shiftKey: boolean; preventDefault: () => void },
  form: HTMLFormElement
) {
  const focusable = Array.from(
    form.querySelectorAll<HTMLElement>(
      "button:not(:disabled), input:not(:disabled):not([type=hidden]), select:not(:disabled)"
    )
  );

  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;

  if (event.shiftKey && (active === first || active === form)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}
