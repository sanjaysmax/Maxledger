import type { ComponentProps, KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import TransactionForm from "./TransactionForm";

type Props = ComponentProps<typeof TransactionForm> & {
  // True while the exit animation plays.
  closing: boolean;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  onScrimClick: () => void;
};

// The add / edit form as a bottom sheet over the page. Rendered by the app
// only while the sheet is open.
export default function TransactionSheet({
  closing,
  onKeyDown,
  onScrimClick,
  ...formProps
}: Props) {
  return createPortal(
    <div
      className="mx-sheet-layer"
      data-closing={closing ? "true" : undefined}
      onKeyDown={onKeyDown}
    >
      <div className="mx-scrim" onClick={onScrimClick} aria-hidden="true" />

      <TransactionForm {...formProps} />
    </div>,
    document.body
  );
}
