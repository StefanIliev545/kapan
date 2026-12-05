"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { QueryParamEffect } from "~~/components/QueryParamEffect";
import { RainbowKitCustomConnectButton } from "~~/components/scaffold-eth/RainbowKitCustomConnectButton";
import { NETWORK_CHANGE_EVENT } from "~~/utils/networkSelection";

const StarknetWallet = dynamic(() => import("~~/components/scaffold-stark/CustomConnectButton").then(m => m.CustomConnectButton), {
  loading: () => <span role="status" className="text-sm">Loading wallet…</span>,
});
const GasTokenSelector = dynamic(() => import("~~/components/GasTokenSelector").then(m => m.GasTokenSelector));
const NETWORK_STORAGE_KEY = "kapan-network-filter-selection";

export type WalletButtonVariant = "auto" | "evm" | "starknet";
export interface WalletButtonProps {
  variant?: WalletButtonVariant;
  showGasSelector?: boolean;
  className?: string;
}

function readNetwork() {
  const network = new URL(window.location.href).searchParams.get("network");
  if (network) return network;
  try {
    return window.localStorage.getItem(NETWORK_STORAGE_KEY) || "base";
  } catch {
    return "base";
  }
}

export function WalletButton({ variant = "auto", showGasSelector = true, className = "" }: WalletButtonProps) {
  const [selectedNetwork, setSelectedNetwork] = useState("base");
  const syncNetwork = useCallback((network: string | null) => setSelectedNetwork(network || readNetwork()), []);

  useEffect(() => {
    if (variant !== "auto") return;
    const onNetworkChange = (event: Event) => syncNetwork((event as CustomEvent<{ networkId?: string }>).detail?.networkId ?? null);
    const onStorage = (event: StorageEvent) => {
      if (event.key === NETWORK_STORAGE_KEY || event.key === null) syncNetwork(null);
    };
    const onPopState = () => syncNetwork(null);
    window.addEventListener(NETWORK_CHANGE_EVENT, onNetworkChange);
    window.addEventListener("storage", onStorage);
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener(NETWORK_CHANGE_EVENT, onNetworkChange);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("popstate", onPopState);
    };
  }, [variant, syncNetwork]);

  const starknet = variant === "starknet" || (variant === "auto" && selectedNetwork === "starknet");
  return (
    <div className={`flex min-w-0 max-w-full items-center justify-self-end rounded-lg border border-base-content/10 bg-base-200/80 ${className}`}>
      {variant === "auto" && (
        <Suspense fallback={null}><QueryParamEffect name="network" onChange={syncNetwork} /></Suspense>
      )}
      <div className="min-w-0 px-1.5 py-1 sm:px-3 sm:py-1.5">{starknet ? <StarknetWallet /> : <RainbowKitCustomConnectButton />}</div>
      {starknet && showGasSelector && (
        <div className="border-l border-base-content/10 px-2"><GasTokenSelector /></div>
      )}
    </div>
  );
}

export default WalletButton;
