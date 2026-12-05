"use client";

import { useState } from "react";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { useEvmWalletSession } from "./EvmWalletSession";
import { useEvmDisconnect } from "./useEvmDisconnect";
import { toast } from "sonner";

export function EmailWalletPending() {
  const { createWallet } = useEvmWalletSession();
  const { disconnect, pending } = useEvmDisconnect();
  const [creating, setCreating] = useState(false);

  const retry = async () => {
    setCreating(true);
    try {
      await createWallet?.();
    } catch {
      toast.error("Your email wallet is not ready yet. Please try again.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex min-h-9 items-center gap-2 text-xs sm:gap-3 sm:text-sm">
      <span role="status"><span className="loading loading-spinner loading-xs sm:hidden" aria-hidden="true" /><span className="sr-only sm:not-sr-only">Preparing wallet…</span></span>
      <button type="button" className="text-primary hover:underline" onClick={retry} disabled={creating}>
        <ArrowPathIcon className="size-4 sm:hidden" aria-hidden="true" /><span className="sr-only sm:not-sr-only">Retry</span>
      </button>
      <button type="button" className="text-base-content/60 hover:underline" onClick={disconnect} disabled={pending}>
        Sign out
      </button>
    </div>
  );
}
