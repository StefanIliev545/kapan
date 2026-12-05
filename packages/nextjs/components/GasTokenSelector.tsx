"use client";

import { useCallback, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { usePaymasterGasTokens } from "@starknet-react/core";
import { useOutsideClick } from "~~/hooks/scaffold-eth";
import { GasTokenComponent } from "./GasTokenComponent";
import { useSelectedGasToken } from "~~/contexts/SelectedGasTokenContext";

// Static fallback image path
const FALLBACK_ICON = '/logos/strk.svg';

// Default gas token (STRK)
const DEFAULT_GAS_TOKEN = {
  name: "STRK",
  symbol: "STRK",
  icon: "/logos/strk.svg",
  address: "0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d", // STRK mainnet address
  balance: "0.00"
};

const normalizeAddress = (address: string): string => {
  if (!address) return "";
  let normalized = address.toLowerCase();
  if (!normalized.startsWith("0x")) {
    normalized = `0x${normalized}`;
  }
  const stripped = normalized.slice(2).replace(/^0+/, "");
  return `0x${stripped || "0"}`;
};

const ALLOWED_GAS_TOKEN_ADDRESSES = new Set(
  [
    "0x0057912720381af14b0e5c87aa4718ed5e527eab60b3801ebf702ab09139e38b", // wstETH
    "0x049d36570d4e46f48e99674bd3fcc84644ddd6b96f7c741b1562b82f9e004dc7", // ETH
    "0x053c91253bc9682c04929ca02ed00b3e423f6710d2ee7e0d5ebb06f3ecf368a8", // USDC.e (bridged)
    "0x033068f6539f8e6e6b131e6b2b814e6c34a5224bc66947c47dab9dfee93b35fb", // USDC (native)
    "0x0498edfaf50ca5855666a700c25dd629d577eb9afccdf3b5977aec79aee55ada", // (existing allowlist entry)
    "0x068f5c6a61780768455de69077e07e89787839bf8166decfbf92b645209c0fb8", // USDT
    "0x04718f5a0fc34cc1af16a1cdee98ffb20c31f5cd61d6ab07201858f4287c938d", // STRK
  ].map(normalizeAddress),
);


interface TokenInfo {
  address: string;
  decimals: number;
}

export const GasTokenSelector = () => {
  const [isOpen, setIsOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { selectedToken } = useSelectedGasToken();

  // Fetch available gas tokens from paymaster
  // Note: This may fail if no paymaster is configured, which is expected
  const { data: paymasterTokens, error, isLoading } = usePaymasterGasTokens({
    enabled: isOpen,
  });

  // Memoized close handler for outside click
  const handleOutsideClick = useCallback(() => setIsOpen(false), []);
  useOutsideClick(dropdownRef, handleOutsideClick);

  // Memoized toggle handler for button click
  const handleToggle = useCallback(() => setIsOpen(prev => !prev), []);

  // Memoized image error handler
  const handleImageError = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const target = e.target as HTMLImageElement;
    target.src = FALLBACK_ICON;
  }, []);

  // Normalize token list from paymaster to get addresses and decimals
  const availableTokens: TokenInfo[] = useMemo(() => {
    const paymaster = (paymasterTokens || [])
      .map((token: any) => ({
        address: token.token_address || "",
        decimals: Number(token.decimals ?? 18),
      }))
      .filter(
        (token) =>
          token.address && ALLOWED_GAS_TOKEN_ADDRESSES.has(normalizeAddress(token.address)),
      );

    // If no paymaster tokens, default to STRK
    return paymaster.length > 0
      ? paymaster
      : [{ address: DEFAULT_GAS_TOKEN.address, decimals: 18 }];
  }, [paymasterTokens]);

  const handleTokenSelect = useCallback(() => {
    setIsOpen(false);
  }, []);

  return (
    <div className="relative" ref={dropdownRef} onKeyDown={event => {
      if (event.key === "Escape" && isOpen) {
        setIsOpen(false);
        buttonRef.current?.focus();
      }
    }}>
      {/* Gas Token Button */}
      <button
        type="button" ref={buttonRef} aria-expanded={isOpen} aria-controls={panelId}
        aria-label={`Choose gas token, currently ${selectedToken.symbol}`}
        className="flex min-h-9 min-w-8 items-center justify-center rounded p-1 hover:bg-base-300/50 sm:gap-2"
        onClick={handleToggle}
      >
        {/* Gas Icon */}
        <div className="text-base-content/70 size-4">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M19.77 7.23l.01-.01-3.72-3.72L15 4.56l2.11 2.11c-.94.36-1.61 1.26-1.61 2.33 0 1.38 1.12 2.5 2.5 2.5.36 0 .69-.08 1-.21v7.21c0 .55-.45 1-1 1s-1-.45-1-1V14c0-1.1-.9-2-2-2h-1V5c0-1.1-.9-2-2-2H6c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h6c1.1 0 2-.9 2-2v-3h1c.55 0 1 .45 1 1v3.5c0 1.38 1.12 2.5 2.5 2.5s2.5-1.12 2.5-2.5V9c0-.69-.28-1.32-.73-1.77zM12 10H6V5h6v5z"/>
          </svg>
        </div>

        {/* Selected Token Icon (no text) */}
        <div className="relative hidden size-4 sm:block">
          <Image
            src={selectedToken.icon}
            alt={selectedToken.name}
            fill
            className="object-contain"
            onError={handleImageError}
          />
        </div>

        {/* Dropdown Arrow */}
        <ChevronDownIcon
          className={`hidden size-4 text-base-content/50 transition-transform duration-200 sm:block ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Dropdown */}
        {isOpen && (
          <div id={panelId}
            className="bg-base-100 border-base-300/50 absolute right-0 top-full z-50 mt-2 max-h-[400px] w-[min(22.5rem,calc(100vw-2rem))] overflow-auto rounded-lg border shadow-xl"
          >
            <div className="p-3">
              <div className="text-base-content/70 mb-3 px-2 text-sm font-medium">
                Select Gas Token
              </div>

              {/* Loading State */}
              {isLoading && (
                <div className="flex items-center justify-center py-8">
                  <span className="loading loading-spinner loading-sm"></span>
                  <span className="text-base-content/60 ml-2 text-sm">Loading tokens...</span>
                </div>
              )}

              {/* Error State */}
              {error && (
                <div className="text-error px-2 py-4 text-center text-sm">
                  Failed to load gas tokens
                </div>
              )}

              {/* Token Grid */}
              <div className="grid grid-cols-3 gap-2">
                {availableTokens.map((tokenInfo, index) => (
                  <GasTokenComponent
                    key={`${tokenInfo.address}-${index}`}
                    address={tokenInfo.address}
                    decimals={tokenInfo.decimals}
                    isSelected={normalizeAddress(selectedToken.address) === normalizeAddress(tokenInfo.address)}
                    onSelect={handleTokenSelect}
                  />
                ))}
              </div>

              {/* Paymaster Info */}
              <div className="border-base-300/30 mt-3 border-t pt-3">
                <div className="text-base-content/50 text-center text-xs">
                  Gas fees paid with selected token
                </div>
              </div>
            </div>
          </div>
        )}
    </div>
  );
};
