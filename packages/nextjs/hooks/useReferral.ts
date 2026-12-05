import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getAccount } from "@wagmi/core";
import type { Address, Hex } from "viem";
import { useConfig, useSignMessage } from "wagmi";
import { referralKeys } from "~~/utils/referral";
import { buildReferralMessage, isReferralChain } from "~~/utils/referralConsent";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

interface ReferralCodeResponse {
  code: string | null;
  createdAt?: string;
  created?: boolean;
  error?: string;
}

interface ValidateCodeResponse {
  valid: boolean;
  reason?: string;
  referrerAddress?: string;
  error?: string;
}

interface RegisterReferralResponse {
  registered: boolean;
  reason?: string;
  existingCode?: string;
  referrerAddress?: string;
  createdAt?: string;
  error?: string;
}

interface ReferralInfo {
  refereeAddress: string;
  createdAt: string;
}

interface ReferralStatsResponse {
  code: string | null;
  totalReferrals: number;
  referredBy: string | null;
  recentReferrals: ReferralInfo[];
  error?: string;
}

// -----------------------------------------------------------------------------
// API Functions
// -----------------------------------------------------------------------------

async function fetchReferralCode(wallet: string): Promise<ReferralCodeResponse> {
  const params = new URLSearchParams({ wallet });
  const res = await fetch(`/api/referral/code?${params}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return res.json();
}

async function createReferralCode(wallet: string): Promise<ReferralCodeResponse> {
  const res = await fetch("/api/referral/code", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ wallet }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return res.json();
}

async function validateReferralCode(code: string): Promise<ValidateCodeResponse> {
  const params = new URLSearchParams({ code });
  const res = await fetch(`/api/referral/validate?${params}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return res.json();
}

interface ReferralRequest {
  refereeWallet: Address;
  referralCode: string;
  chainId: number;
}

async function registerReferral(
  proof: ReferralRequest & { expiresAt: number; signature: Hex },
): Promise<RegisterReferralResponse> {
  const res = await fetch("/api/referral/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(proof),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return res.json();
}

async function fetchReferralStats(wallet: string): Promise<ReferralStatsResponse> {
  const params = new URLSearchParams({ wallet });
  const res = await fetch(`/api/referral/stats?${params}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return res.json();
}

// -----------------------------------------------------------------------------
// Hooks
// -----------------------------------------------------------------------------

/**
 * Hook to fetch the current user's referral code.
 *
 * @param wallet - User's wallet address
 * @param options - Query options
 */
export function useReferralCode(wallet: string | undefined, options?: { enabled?: boolean }) {
  const enabled = options?.enabled !== false && !!wallet;

  const query = useQuery({
    queryKey: referralKeys.code(wallet ?? ""),
    queryFn: () => fetchReferralCode(wallet as string),
    enabled,
    staleTime: 60_000, // 1 minute
    gcTime: 5 * 60_000, // 5 minutes
  });

  return {
    code: query.data?.code ?? null,
    createdAt: query.data?.createdAt ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error?.message ?? null,
    refetch: query.refetch,
  };
}

/**
 * Hook to create a referral code for the current user.
 * Returns a mutation function that can be called to create the code.
 */
export function useCreateReferralCode() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (wallet: string) => createReferralCode(wallet),
    onSuccess: (data, wallet) => {
      // Update the cache with the new code
      queryClient.setQueryData(referralKeys.code(wallet), data);
      // Also invalidate stats since code changed
      queryClient.invalidateQueries({ queryKey: referralKeys.stats(wallet) });
    },
  });

  return {
    createCode: mutation.mutate,
    createCodeAsync: mutation.mutateAsync,
    isLoading: mutation.isPending,
    isError: mutation.isError,
    error: mutation.error?.message ?? null,
    data: mutation.data,
    reset: mutation.reset,
  };
}

/**
 * Hook to validate a referral code.
 *
 * @param code - Referral code to validate
 * @param options - Query options
 */
export function useValidateReferralCode(code: string | undefined, options?: { enabled?: boolean }) {
  const enabled = options?.enabled !== false && !!code && code.length > 0;

  const query = useQuery({
    queryKey: referralKeys.validate(code ?? ""),
    queryFn: () => validateReferralCode(code as string),
    enabled,
    staleTime: 30_000, // 30 seconds
    gcTime: 60_000, // 1 minute
  });

  return {
    isValid: query.data?.valid ?? false,
    referrerAddress: query.data?.referrerAddress ?? null,
    reason: query.data?.reason ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error?.message ?? null,
    refetch: query.refetch,
  };
}

/**
 * Hook to register with a referral code.
 * Returns a mutation function that can be called to register.
 */
export function useRegisterReferral() {
  const queryClient = useQueryClient();

  const config = useConfig();
  const { signMessageAsync } = useSignMessage();

  const mutation = useMutation({
    retry: false,
    mutationFn: async (request: ReferralRequest) => {
      const { refereeWallet, referralCode, chainId } = request;
      if (!isReferralChain(chainId)) throw new Error("Switch to a supported EVM network to accept this referral.");
      const code = await validateReferralCode(referralCode);
      if (!code.valid) throw new Error(code.reason || "Referral code unavailable.");
      if (code.referrerAddress?.toLowerCase() === refereeWallet.toLowerCase()) {
        throw new Error("Choose a referral code from a different wallet.");
      }

      function checkWallet() {
        const account = getAccount(config);
        if (
          !account.isConnected ||
          account.chainId !== chainId ||
          account.address?.toLowerCase() !== refereeWallet.toLowerCase()
        ) {
          throw new Error("Your wallet or network changed. Review the referral and try again.");
        }
      }
      checkWallet();
      const expiresAt = Math.floor(Date.now() / 1000) + 300;
      const message = buildReferralMessage({ wallet: refereeWallet, code: referralCode, chainId, expiresAt });
      let signature: Hex;
      try {
        signature = await signMessageAsync({ account: refereeWallet, message });
      } catch {
        throw new Error("Wallet signature was not completed. You can try again.");
      }
      checkWallet();
      return registerReferral({ ...request, expiresAt, signature });
    },
    onSettled: (_, __, { refereeWallet }) => {
      void queryClient.invalidateQueries({ queryKey: referralKeys.stats(refereeWallet) });
    },
  });

  return {
    register: mutation.mutate,
    isLoading: mutation.isPending,
    error: mutation.error?.message ?? null,
    request: mutation.variables,
  };
}

/**
 * Hook to fetch referral statistics for a wallet.
 *
 * @param wallet - User's wallet address
 * @param options - Query options
 */
export function useReferralStats(wallet: string | undefined, options?: { enabled?: boolean }) {
  const enabled = options?.enabled !== false && !!wallet;

  const query = useQuery({
    queryKey: referralKeys.stats(wallet ?? ""),
    queryFn: () => fetchReferralStats(wallet as string),
    enabled,
    staleTime: 30_000, // 30 seconds
    gcTime: 2 * 60_000, // 2 minutes
  });

  return {
    code: query.data?.code ?? null,
    totalReferrals: query.data?.totalReferrals ?? 0,
    referredBy: query.data?.referredBy ?? null,
    recentReferrals: query.data?.recentReferrals ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error?.message ?? null,
    refetch: query.refetch,
  };
}
