"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { GasTokenSelector } from "~~/components/GasTokenSelector";
import { RainbowKitCustomConnectButton } from "~~/components/scaffold-eth";
import { CustomConnectButton } from "~~/components/scaffold-stark/CustomConnectButton";
import { NETWORK_CHANGE_EVENT } from "~~/utils/networkSelection";
import { useAccount } from "wagmi";

const NETWORK_STORAGE_KEY = "kapan-network-filter-selection";

// Shared animation config for wallet transitions
const walletAnimationProps = {
  initial: { opacity: 0, scale: 0.9 },
  animate: { opacity: 1, scale: 1 },
  exit: { opacity: 0, scale: 0.9 },
  transition: { duration: 0.2 },
} as const;

// Base container styling for wallet buttons. The `kapp:` classes are the redesigned app's pill
// (44px on phones, 52px from 760px); the landing header keeps the original box.
// TODO: rebuild the menus behind these buttons from docs/redesign/screens/wallet-menu.html.
const containerBase =
  "bg-base-200/80 hover:bg-base-200 border-base-content/10 kapp:border-0 kapp:rounded-[26px] kapp:h-11 kapp:tablet:h-[52px] flex items-center rounded-lg border transition-colors duration-200";
// Connected (and Starknet, until its button is rebuilt): a quiet pill on the page
const containerClasses = `${containerBase} kapp:bg-k-card kapp:hover:bg-k-raised`;
// Not connected, in the app: the one gold button on the page
const connectClasses = `${containerBase} kapp:bg-k-accent kapp:hover:bg-k-accent kapp:hover:brightness-105`;

// Shared wrapper for wallet button content
const WalletButtonContent = ({ children }: { children: ReactNode }) => (
  <div className="kapp:px-[18px] relative flex-1 cursor-pointer px-3 py-1.5">{children}</div>
);

// Gas selector with divider (Starknet only)
const GasSelectorSection = () => (
  <>
    <div className="bg-base-content/10 h-7 w-[1px]" />
    <div className="px-3 py-1.5">
      <GasTokenSelector />
    </div>
  </>
);

// Starknet wallet content with optional gas selector and glow effect
const StarknetWalletContent = ({
  showGasSelector,
  withGlow = false,
}: {
  showGasSelector: boolean;
  withGlow?: boolean;
}) => {
  const content = (
    <div className={`${containerClasses}${withGlow ? " relative" : ""}`}>
      <WalletButtonContent>
        <CustomConnectButton />
      </WalletButtonContent>
      {showGasSelector && <GasSelectorSection />}
    </div>
  );

  if (!withGlow) {
    return content;
  }

  return (
    <div className="relative">
      <div className="kapp:hidden absolute -inset-1 rounded-lg bg-gradient-to-r from-purple-500/30 via-pink-500/30 to-orange-400/30 opacity-60 blur-sm" />
      {content}
    </div>
  );
};

// EVM wallet content
const EvmWalletContent = () => {
  const { isConnected } = useAccount();
  return (
    <div className={isConnected ? containerClasses : connectClasses}>
      <WalletButtonContent>
        <RainbowKitCustomConnectButton />
      </WalletButtonContent>
    </div>
  );
};

export type WalletButtonVariant = "auto" | "evm" | "starknet";

export interface WalletButtonProps {
  /**
   * Which wallet type to show:
   * - "auto": Automatically switch based on selected network (reads from URL/localStorage)
   * - "evm": Always show EVM (RainbowKit) wallet
   * - "starknet": Always show Starknet wallet
   */
  variant?: WalletButtonVariant;
  /**
   * Whether to show the gas token selector (Starknet only)
   */
  showGasSelector?: boolean;
  /**
   * Custom class name for the container
   */
  className?: string;
}

/**
 * Unified wallet connection button that handles both EVM and Starknet wallets.
 *
 * Can operate in three modes:
 * - "auto" (default): Automatically switches between EVM and Starknet based on selected network
 * - "evm": Always shows the EVM wallet connection
 * - "starknet": Always shows the Starknet wallet connection
 */
export const WalletButton = ({ variant = "auto", showGasSelector = true, className = "" }: WalletButtonProps) => {
  const searchParams = useSearchParams();
  const [selectedNetwork, setSelectedNetwork] = useState("base");

  // Function to get current network from URL or cache
  const getCurrentNetwork = useCallback(() => {
    if (typeof globalThis.window === "undefined") {
      return "base";
    }

    // Check URL first
    const url = new URL(globalThis.location.href);
    const urlNetwork = url.searchParams.get("network");
    if (urlNetwork) {
      return urlNetwork;
    }

    // Fall back to localStorage cache
    try {
      const cached = localStorage.getItem(NETWORK_STORAGE_KEY);
      if (cached) {
        return cached;
      }
    } catch {
      // Ignore localStorage errors
    }

    return "base";
  }, []);

  // Initialize and sync with URL/cache
  useEffect(() => {
    if (variant === "auto") {
      setSelectedNetwork(getCurrentNetwork());
    }
  }, [searchParams, getCurrentNetwork, variant]);

  // Listen for popstate (browser back/forward)
  useEffect(() => {
    if (variant !== "auto") {
      return;
    }

    const handlePopState = () => {
      setSelectedNetwork(getCurrentNetwork());
    };

    globalThis.addEventListener("popstate", handlePopState);
    return () => globalThis.removeEventListener("popstate", handlePopState);
  }, [getCurrentNetwork, variant]);

  // NetworkFilter emits an event after its shallow History API updates. This
  // avoids polling the URL five times a second for the lifetime of the header.
  useEffect(() => {
    if (variant !== "auto") {
      return;
    }

    const handleNetworkChange = (event: Event) => {
      const networkId = (event as CustomEvent<{ networkId?: string }>).detail?.networkId;
      setSelectedNetwork(networkId ?? getCurrentNetwork());
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === NETWORK_STORAGE_KEY) setSelectedNetwork(getCurrentNetwork());
    };

    globalThis.addEventListener(NETWORK_CHANGE_EVENT, handleNetworkChange);
    globalThis.addEventListener("storage", handleStorage);
    return () => {
      globalThis.removeEventListener(NETWORK_CHANGE_EVENT, handleNetworkChange);
      globalThis.removeEventListener("storage", handleStorage);
    };
  }, [getCurrentNetwork, variant]);

  // Determine which wallet to show
  const showStarknet = useMemo(() => {
    if (variant === "starknet") {
      return true;
    }
    if (variant === "evm") {
      return false;
    }
    return selectedNetwork === "starknet";
  }, [variant, selectedNetwork]);

  if (variant !== "auto") {
    // Simple mode - no animation needed
    return (
      <div className={`flex items-center ${className}`}>
        {showStarknet ? <StarknetWalletContent showGasSelector={showGasSelector} /> : <EvmWalletContent />}
      </div>
    );
  }

  // Auto mode - animate between wallet types
  return (
    <div className={`flex items-center ${className}`}>
      <AnimatePresence mode="wait">
        {showStarknet ? (
          <motion.div key="starknet" {...walletAnimationProps} className="flex items-center gap-2">
            <StarknetWalletContent showGasSelector={showGasSelector} withGlow />
          </motion.div>
        ) : (
          <motion.div key="evm" {...walletAnimationProps}>
            <EvmWalletContent />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default WalletButton;
