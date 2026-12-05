"use client";

import { useCallback, useState } from "react";
import {
  CheckCircleIcon,
  DocumentDuplicateIcon,
  ShareIcon,
  UserGroupIcon,
  UserPlusIcon,
} from "@heroicons/react/24/outline";
import { LoadingSpinner } from "~~/components/common/Loading";
import { useReferral } from "~~/contexts/ReferralContext";
import { truncateAddress } from "~~/utils/address";

interface ReferralDropdownSectionProps {
  onClose?: () => void;
}

export function ReferralDropdownSection({ onClose }: ReferralDropdownSectionProps) {
  const {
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
    clearPendingCode,
    generateMyCode,
    isGeneratingCode,
  } = useReferral();

  const [copied, setCopied] = useState(false);

  const handleCopyLink = useCallback(async () => {
    if (!referralLink) return;

    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const textArea = document.createElement("textarea");
      textArea.value = referralLink;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [referralLink]);

  const handleShare = useCallback(async () => {
    if (!referralLink) return;

    if (navigator.share) {
      try {
        await navigator.share({
          title: "Join Kapan Finance",
          text: "Explore lending markets and manage your positions with Kapan Finance.",
          url: referralLink,
        });
        onClose?.();
      } catch {
        // User cancelled or share failed, fall back to copy
        handleCopyLink();
      }
    } else {
      handleCopyLink();
    }
  }, [referralLink, onClose, handleCopyLink]);

  const handleGenerateCode = useCallback(() => {
    generateMyCode();
  }, [generateMyCode]);

  return (
    <div className="border-t border-base-200 py-2">
      {/* Section Header */}
      <div className="px-4 py-1">
        <span className="text-xs font-semibold uppercase tracking-wider text-base-content/50">Referrals</span>
      </div>

      {pendingReferralCode && !referredBy && (
        <div className="space-y-2 px-4 py-2">
          <p className="text-sm">
            Invitation code <strong className="font-mono">{pendingReferralCode}</strong>
          </p>
          <p className="text-xs leading-relaxed text-base-content/75">
            Sign a wallet message to link this wallet to the referrer. The referral can be looked up by wallet address.
            Smart wallets must sign on Ethereum mainnet.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!canAcceptReferral || isRegistering}
              onClick={acceptPendingCode}
            >
              {isRegistering ? "Accepting…" : "Accept referral"}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={isRegistering} onClick={clearPendingCode}>
              Dismiss
            </button>
          </div>
          {registrationError && (
            <p role="alert" className="text-xs text-error">
              {registrationError}
            </p>
          )}
        </div>
      )}

      {isLoadingMyCode ? (
        <div className="flex items-center gap-2 px-4 py-2">
          <LoadingSpinner size="sm" />
          <span className="text-sm text-base-content/60">Loading...</span>
        </div>
      ) : myReferralCode ? (
        <>
          {/* Referral Code Display */}
          <div className="px-4 py-2">
            <div className="flex items-center justify-between rounded-lg bg-base-200 px-3 py-2">
              <code className="font-mono text-sm tracking-wide">{myReferralCode}</code>
              <div className="flex gap-1">
                <button onClick={handleCopyLink} className="btn btn-ghost btn-xs" title="Copy referral link">
                  {copied ? (
                    <CheckCircleIcon className="size-4 text-success" />
                  ) : (
                    <DocumentDuplicateIcon className="size-4" />
                  )}
                </button>
                <button onClick={handleShare} className="btn btn-ghost btn-xs" title="Share referral link">
                  <ShareIcon className="size-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Stats Row */}
          <div className="flex items-center gap-3 px-4 py-2">
            <div className="flex items-center gap-2">
              <UserGroupIcon className="size-4 text-primary" />
              <span className="text-sm">
                <span className="font-semibold">{totalReferrals}</span>
                <span className="text-base-content/60"> referred</span>
              </span>
            </div>
          </div>
        </>
      ) : (
        /* Generate Code Button */
        <button
          onClick={handleGenerateCode}
          disabled={isGeneratingCode}
          className="flex w-full items-center gap-3 px-4 py-2.5 transition-colors hover:bg-base-200 disabled:opacity-50"
        >
          {isGeneratingCode ? <LoadingSpinner size="sm" /> : <UserPlusIcon className="size-5 text-base-content/60" />}
          <span className="text-sm">{isGeneratingCode ? "Generating..." : "Get Referral Code"}</span>
        </button>
      )}

      {/* Referred By */}
      {referredBy && (
        <div className="flex items-center gap-2 px-4 py-2">
          <span className="text-xs text-base-content/50">Referred by:</span>
          <span className="font-mono text-xs">{truncateAddress(referredBy)}</span>
        </div>
      )}
    </div>
  );
}
