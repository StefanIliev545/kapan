"use client";

import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { formatReferralCode, isValidReferralCode, REFERRAL_CODE_STORAGE_KEY } from "~~/utils/referralCode";

// Preserve public referral links when visitors browse markets before connecting a wallet.
export function CaptureReferral() {
  const params = useSearchParams();
  useEffect(() => {
    const code = params.get("ref");
    if (code && isValidReferralCode(code)) {
      try {
        localStorage.setItem(REFERRAL_CODE_STORAGE_KEY, formatReferralCode(code));
      } catch {
        // Storage can be disabled. App links also forward the URL referral.
      }
    }
  }, [params]);
  return null;
}
