"use client";

import { type ReactNode, Suspense, createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { getAccount } from "@wagmi/core";
import { useConfig, useAccount as useWagmiAccount } from "wagmi";
import { QueryParamEffect } from "~~/components/QueryParamEffect";
import { useCreateReferralCode, useReferralCode, useReferralStats, useRegisterReferral } from "~~/hooks/useReferral";
import { formatReferralCode, isValidReferralCode } from "~~/utils/referral";
import { REFERRAL_CODE_STORAGE_KEY } from "~~/utils/referralCode";
import { isReferralChain } from "~~/utils/referralConsent";

interface ReferralContextValue {
  /** The current user's referral code (if they have one) */
  myReferralCode: string | null;
  /** Whether the user's referral code is loading */
  isLoadingMyCode: boolean;
  /** The full referral link to share */
  referralLink: string | null;
  /** Total number of users this wallet has referred */
  totalReferrals: number;
  /** Address of who referred this user (if any) */
  referredBy: string | null;
  /** The pending referral code from URL/localStorage (before registration) */
  pendingReferralCode: string | null;
  /** Whether a referral registration is in progress */
  isRegistering: boolean;
  canAcceptReferral: boolean;
  registrationError: string | null;
  acceptPendingCode: () => void;
  /** Generate a referral code for the current user */
  generateMyCode: () => void;
  /** Whether code generation is in progress */
  isGeneratingCode: boolean;
  /** Clear the pending referral code */
  clearPendingCode: () => void;
}

const ReferralContext = createContext<ReferralContextValue | null>(null);

export function ReferralProvider({ children }: { children: ReactNode }) {
  const { address: walletAddress, isConnected, chainId } = useWagmiAccount();
  const [pendingReferralCode, setPendingReferralCode] = useState<string | null>(null);
  const registering = useRef(false);
  const config = useConfig();

  const { code: myReferralCode, isLoading: isLoadingMyCode, refetch: refetchCode } = useReferralCode(walletAddress);
  const {
    totalReferrals,
    referredBy,
    refetch: refetchStats,
    isLoading: isLoadingStats,
  } = useReferralStats(walletAddress);
  const { register, isLoading: isRegistering, error, request } = useRegisterReferral();
  const { createCode, isLoading: isGeneratingCode } = useCreateReferralCode();
  const canAcceptReferral = !!(
    isConnected &&
    walletAddress &&
    chainId &&
    isReferralChain(chainId) &&
    !isLoadingStats &&
    !referredBy
  );

  const updatePendingCode = useCallback((refParam: string | null) => {
    try {
      if (refParam && isValidReferralCode(refParam)) {
        const code = formatReferralCode(refParam);
        setPendingReferralCode(code);
        localStorage.setItem(REFERRAL_CODE_STORAGE_KEY, code);
      } else {
        const stored = localStorage.getItem(REFERRAL_CODE_STORAGE_KEY);
        setPendingReferralCode(stored && isValidReferralCode(stored) ? formatReferralCode(stored) : null);
      }
    } catch {
      // Storage may be disabled. A referral supplied in the URL is still in memory.
    }
  }, []);

  const discardCode = useCallback((code: string) => {
    setPendingReferralCode(current => (current === code ? null : current));
    const url = new URL(window.location.href);
    if (url.searchParams.get("ref")?.toUpperCase() === code) {
      url.searchParams.delete("ref");
      window.history.replaceState(window.history.state, "", url);
    }
    try {
      if (localStorage.getItem(REFERRAL_CODE_STORAGE_KEY)?.toUpperCase() === code) {
        localStorage.removeItem(REFERRAL_CODE_STORAGE_KEY);
      }
    } catch {
      // The in-memory dismissal still works when storage is disabled.
    }
  }, []);

  const clearPendingCode = useCallback(() => {
    if (pendingReferralCode) discardCode(pendingReferralCode);
  }, [discardCode, pendingReferralCode]);

  const acceptPendingCode = useCallback(() => {
    if (!canAcceptReferral || !walletAddress || !chainId || !pendingReferralCode || registering.current) return;
    registering.current = true;
    register(
      { refereeWallet: walletAddress, referralCode: pendingReferralCode, chainId },
      {
        onSuccess: () => {
          if (getAccount(config).address === walletAddress) discardCode(pendingReferralCode);
        },
        onSettled: () => {
          registering.current = false;
        },
      },
    );
  }, [canAcceptReferral, walletAddress, chainId, pendingReferralCode, register, discardCode, config]);

  const currentError =
    request?.refereeWallet === walletAddress &&
    request?.chainId === chainId &&
    request?.referralCode === pendingReferralCode
      ? error
      : null;
  const registrationError =
    chainId && !isReferralChain(chainId) ? "Choose a supported EVM network to accept this referral." : currentError;

  // Generate referral link
  const referralLink = useMemo(() => {
    if (!myReferralCode) return null;
    if (typeof window === "undefined") return null;
    const baseUrl = window.location.origin;
    return `${baseUrl}?ref=${myReferralCode}`;
  }, [myReferralCode]);

  // Generate my code
  const generateMyCode = useCallback(() => {
    if (!walletAddress || isGeneratingCode) return;
    createCode(walletAddress, {
      onSuccess: () => {
        refetchCode();
        refetchStats();
      },
    });
  }, [walletAddress, isGeneratingCode, createCode, refetchCode, refetchStats]);

  const value = useMemo<ReferralContextValue>(
    () => ({
      myReferralCode,
      isLoadingMyCode,
      referralLink,
      totalReferrals,
      referredBy,
      pendingReferralCode,
      isRegistering,
      canAcceptReferral,
      registrationError,
      acceptPendingCode,
      generateMyCode,
      isGeneratingCode,
      clearPendingCode,
    }),
    [
      myReferralCode,
      isLoadingMyCode,
      referralLink,
      totalReferrals,
      referredBy,
      pendingReferralCode,
      isRegistering,
      canAcceptReferral,
      registrationError,
      acceptPendingCode,
      generateMyCode,
      isGeneratingCode,
      clearPendingCode,
    ],
  );

  return (
    <ReferralContext.Provider value={value}>
      <Suspense fallback={null}>
        <QueryParamEffect name="ref" onChange={updatePendingCode} />
      </Suspense>
      {children}
    </ReferralContext.Provider>
  );
}

export function useReferral(): ReferralContextValue {
  const context = useContext(ReferralContext);
  if (!context) {
    throw new Error("useReferral must be used within a ReferralProvider");
  }
  return context;
}
