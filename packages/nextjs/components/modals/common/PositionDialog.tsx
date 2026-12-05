import { useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function PositionDialog({ label, awaitingWallet, onClose, children }: {
  label: string;
  awaitingWallet: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    return () => {
      // Close while the element is still attached, so focus can leave the top layer.
      dialog?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (dialog.open) dialog.close();
    // Embedded wallets render their approval prompt in a separate body portal.
    // Keep it reachable while the transaction is in progress.
    if (awaitingWallet) dialog.open = true;
    else dialog.showModal();
  }, [awaitingWallet]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <dialog
      ref={ref}
      aria-label={label}
      className="modal modal-open"
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
    >
      <div aria-hidden="true" className="fixed inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      {children}
    </dialog>,
    document.body,
  );
}
