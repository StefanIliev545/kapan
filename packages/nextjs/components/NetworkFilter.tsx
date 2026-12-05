"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { track } from "~~/utils/analytics";
import { useAccount, useSwitchChain } from "wagmi";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { CHAIN_ID_TO_NETWORK_ID, NETWORK_ID_TO_CHAIN_ID, getNetworkOptionLogo } from "~~/utils/networkLogos";
import { NETWORK_CHANGE_EVENT } from "~~/utils/networkSelection";

export interface NetworkOption {
  id: string;
  name: string;
  logo: string;
  logoDark?: string; // Optional dark mode logo (if different from light mode)
}

interface NetworkFilterProps {
  networks: NetworkOption[];
  /** Controlled selection. When provided, the dashboard owns the selected pane and filter state. */
  value?: string;
  defaultNetwork?: string;
  onNetworkChange: (networkId: string) => void;
}

const STORAGE_KEY = "kapan-network-filter-selection";

// --- tweakable behavior flags ---
const SHALLOW_URL_SYNC = true; // don't trigger app-router navigation
const HISTORY_MODE: "replace" | "push" = "push"; // "push" so Back works
// ============ Extracted helpers to reduce cognitive complexity ============

/**
 * Try to switch wallet to EVM chain for networkId. Non-blocking, skips hardhat.
 */
function trySwitchWalletChain(
  networkId: string,
  currentChainId: number | undefined,
  switchChain: ((args: { chainId: number }) => void) | undefined,
  label: string,
): void {
  if (networkId === "hardhat") return;
  const chainId = NETWORK_ID_TO_CHAIN_ID[networkId];
  if (!chainId || chainId === currentChainId) return;
  try {
    void switchChain?.({ chainId });
  } catch (e) {
    console.warn(`Auto network switch failed on ${label}`, e);
  }
}

/** Persist network selection to localStorage (best-effort). */
function cacheNetworkSelection(networkId: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, networkId);
  } catch {}
}

/** Read cached network selection from localStorage (best-effort). */
function readCachedNetwork(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Apply a network selection: update React state, notify parent, persist to cache,
 * and optionally switch the wallet chain.
 */
function applyNetworkSelection(
  networkId: string,
  setSelectedNetwork: (id: string) => void,
  onNetworkChange: (id: string) => void,
  currentChainId: number | undefined,
  switchChain: ((args: { chainId: number }) => void) | undefined,
  label: string,
): void {
  setSelectedNetwork(networkId);
  onNetworkChange(networkId);
  cacheNetworkSelection(networkId);
  trySwitchWalletChain(networkId, currentChainId, switchChain, label);
}

function NetworkPicker({ networks, selected, onChange }: {
  networks: NetworkOption[];
  selected?: string;
  onChange?: (networkId: string) => void;
}) {
  const active = networks.find(network => network.id === selected) ?? networks[0];
  return (
    <label className="relative inline-flex shrink-0 items-center">
      <span className="sr-only">Portfolio network</span>
      {active && <Image
        src={getNetworkOptionLogo(active, true)}
        alt=""
        width={18}
        height={18}
        className="pointer-events-none absolute left-3 size-[18px] object-contain"
      />}
      <select
        value={active?.id ?? ""}
        disabled={!onChange || !active}
        onChange={event => onChange?.(event.target.value)}
        className="bg-base-200 border-base-content/20 text-base-content h-10 w-[8.75rem] cursor-pointer appearance-none rounded-md border pl-10 pr-8 text-sm font-medium hover:border-base-content/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-default"
      >
        {networks.map(network => <option key={network.id} value={network.id}>{network.name}</option>)}
        {!active && <option value="">Unavailable</option>}
      </select>
      <ChevronDownIcon aria-hidden="true" className="text-base-content/65 pointer-events-none absolute right-3 size-3.5" />
    </label>
  );
}

const NetworkFilterInner: React.FC<NetworkFilterProps> = ({
  networks,
  value,
  defaultNetwork = networks[0]?.id,
  onNetworkChange,
}) => {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { chain } = useAccount();
  const { switchChain } = useSwitchChain();

  const [uncontrolledNetwork, setUncontrolledNetwork] = useState<string>(defaultNetwork);
  const selectedNetwork = value ?? uncontrolledNetwork;
  const setSelectedNetwork = useCallback(
    (networkId: string) => {
      if (value === undefined) setUncontrolledNetwork(networkId);
    },
    [value],
  );
  const selectedRef = useRef(selectedNetwork);
  const didInitRef = useRef(false);
  const suppressNextUrlSyncRef = useRef(false); // guards URL->state loop
  const weInitiatedChainSwitchRef = useRef(false); // guards wallet->filter loop

  // keep ref in sync
  useEffect(() => {
    selectedRef.current = selectedNetwork;
  }, [selectedNetwork]);

  const isValid = useCallback((id: string | null | undefined) => !!id && networks.some(n => n.id === id), [networks]);

  // Helper: write the ?network=... into the URL *without* triggering navigation
  const shallowUpdateUrl = useCallback((networkId: string, mode: "replace" | "push") => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("network", networkId);
    if (mode === "push") {
      window.history.pushState({ network: networkId }, "", url.toString());
    } else {
      window.history.replaceState({ network: networkId }, "", url.toString());
    }
    // History API calls do not emit popstate. Notify components such as the
    // wallet switcher directly instead of making them poll the URL.
    window.dispatchEvent(new CustomEvent(NETWORK_CHANGE_EVENT, { detail: { networkId } }));
  }, []);

  // Listen to Back/Forward and keep our state in sync (because shallow updates won't notify Next)
  useEffect(() => {
    if (!SHALLOW_URL_SYNC) return;

    const onPopState = () => {
      const url = new URL(window.location.href);
      const urlNetwork = url.searchParams.get("network");
      if (!isValid(urlNetwork) || !urlNetwork || urlNetwork === selectedRef.current) return;
      applyNetworkSelection(urlNetwork, setSelectedNetwork, onNetworkChange, chain?.id, switchChain, "popstate");
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [isValid, onNetworkChange, chain?.id, switchChain, setSelectedNetwork]);

  // 1) Initialize once after mount (URL > cache > default)
  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;

    const urlNetwork = searchParams.get("network");
    let initial = defaultNetwork;

    if (isValid(urlNetwork) && urlNetwork) {
      initial = urlNetwork;
    } else if (defaultNetwork !== "hardhat") {
      // Only use cache if not in hardhat dev mode
      const cached = readCachedNetwork();
      if (isValid(cached) && cached) initial = cached;
    }

    if (!initial || initial === selectedRef.current) return;
    applyNetworkSelection(initial, setSelectedNetwork, onNetworkChange, chain?.id, switchChain, "init");
  }, [defaultNetwork, isValid, onNetworkChange, searchParams, chain?.id, switchChain, setSelectedNetwork]);

  // 2) React to *external* URL param changes driven by Next navigation only.
  //    (If SHALLOW_URL_SYNC is true, our own URL changes won't trigger this effect.)
  useEffect(() => {
    if (suppressNextUrlSyncRef.current) {
      suppressNextUrlSyncRef.current = false;
      return;
    }
    if (SHALLOW_URL_SYNC) return; // shallow mode: we manage URL with popstate above

    const urlNetwork = searchParams.get("network");
    if (!isValid(urlNetwork) || !urlNetwork || urlNetwork === selectedRef.current) return;
    applyNetworkSelection(urlNetwork, setSelectedNetwork, onNetworkChange, chain?.id, switchChain, "URL change");
  }, [isValid, onNetworkChange, searchParams, chain?.id, switchChain, setSelectedNetwork]);

  // 3) Handle invalid selection if networks change
  useEffect(() => {
    if (!isValid(selectedRef.current)) {
      const fallback = (isValid(defaultNetwork) && defaultNetwork) || networks[0]?.id;
      if (fallback && fallback !== selectedRef.current) {
        handleNetworkChange(fallback, { trackEvent: false });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [networks, defaultNetwork]);

  // 4) Sync wallet network changes (from navbar) back to the filter
  // Disabled entirely in hardhat dev mode to prevent unwanted network switches
  const isHardhatDevMode = process.env.NEXT_PUBLIC_ENABLE_HARDHAT_UI === "true";
  useEffect(() => {
    if (isHardhatDevMode || !chain?.id) return;

    // Starknet selection is intentionally independent of the connected EVM
    // wallet chain. Without this guard, the still-connected EVM wallet would
    // immediately map back to Base/Arbitrum and overwrite a Starknet choice.
    if (selectedRef.current === "starknet") return;

    // If we initiated the chain switch, skip syncing back
    if (weInitiatedChainSwitchRef.current) {
      weInitiatedChainSwitchRef.current = false;
      return;
    }

    // Map chain ID to network filter ID
    const networkId = CHAIN_ID_TO_NETWORK_ID[chain.id];
    if (!networkId || !isValid(networkId)) return;

    // Only update if different from current selection
    if (networkId !== selectedRef.current) {
      setSelectedNetwork(networkId);
      onNetworkChange(networkId);

      cacheNetworkSelection(networkId);

      // Update URL
      if (SHALLOW_URL_SYNC) {
        shallowUpdateUrl(networkId, "replace");
      }
    }
  }, [chain?.id, isValid, onNetworkChange, shallowUpdateUrl, isHardhatDevMode, setSelectedNetwork]);

  const handleNetworkChange = useCallback(
    (networkId: string, { trackEvent = true }: { trackEvent?: boolean } = {}) => {
      // In hardhat dev mode, always allow hardhat even if not in networks array
      const isValidOrHardhat = isValid(networkId) || (isHardhatDevMode && networkId === "hardhat");
      if (!isValidOrHardhat || networkId === selectedRef.current) return;

      if (trackEvent) {
        track("network_filter_select", {
          networkId,
          pathname,
        });
      }

      // Update UI immediately
      // Keep the ref ahead of a concurrent controlled parent update so the
      // EVM-chain synchronization effect cannot race a Starknet selection.
      selectedRef.current = networkId;
      setSelectedNetwork(networkId);
      onNetworkChange(networkId);

      cacheNetworkSelection(networkId);

      // Switch wallet network if it's an EVM network (non-blocking)
      // Skip for hardhat - user should manually add hardhat network to wallet if needed
      if (networkId !== "hardhat") {
        const chainId = NETWORK_ID_TO_CHAIN_ID[networkId];
        if (chainId && chainId !== chain?.id) {
          try {
            weInitiatedChainSwitchRef.current = true; // Prevent sync loop
            void switchChain?.({ chainId });
          } catch (e) {
            weInitiatedChainSwitchRef.current = false;
            console.warn("Auto network switch failed", e);
          }
        }
      }

      // Update URL
      const currentUrlNetwork =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("network")
          : searchParams.get("network");

      if (currentUrlNetwork === networkId) return;

      if (SHALLOW_URL_SYNC) {
        shallowUpdateUrl(networkId, HISTORY_MODE);
      } else {
        const next = new URLSearchParams(searchParams.toString());
        next.set("network", networkId);
        suppressNextUrlSyncRef.current = true;
        router.replace(`${pathname}?${next.toString()}`, { scroll: false });
      }
    },
    [
      isValid,
      pathname,
      onNetworkChange,
      chain?.id,
      switchChain,
      searchParams,
      shallowUpdateUrl,
      router,
      isHardhatDevMode,
      setSelectedNetwork,
    ],
  );

  return <NetworkPicker networks={networks} selected={selectedNetwork} onChange={handleNetworkChange} />;
};

export function NetworkFilter(props: NetworkFilterProps) {
  return (
    <Suspense fallback={<NetworkPicker networks={props.networks} selected={props.value ?? props.defaultNetwork} />}>
      <NetworkFilterInner {...props} />
    </Suspense>
  );
}
