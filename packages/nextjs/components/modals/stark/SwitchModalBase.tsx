"use client";

import { FC, useCallback, useRef, useState } from "react";
import Image from "next/image";
import { BaseModal } from "../BaseModal";
import { ErrorDisplay } from "~~/components/common/ErrorDisplay";
import { tokenNameToLogo } from "~~/contracts/externalContracts";
import { resolveTokenDisplayName } from "~~/contracts/tokenNameFallbacks";
import { useScaffoldMultiWriteContract } from "~~/hooks/scaffold-stark";
import { useVesuSwitch } from "~~/hooks/useVesuSwitch";
import type { TokenInfo } from "~~/hooks/useVesuSwitch";
import { formatUsd } from "~~/utils/formatNumber";
import { formatTokenAmount } from "~~/utils/protocols";
import type { VesuProtocolKey } from "~~/utils/vesu";

export type BasicToken = { name: string; address: string; decimals: number; icon: string };

// Type for swapSummary from useVesuSwitch
interface SwapSummaryWithTokens {
  sellToken: TokenInfo;
  buyToken: TokenInfo;
  sellAmount: bigint;
  buyAmount: bigint;
}

export interface SwitchModalBaseProps {
  isOpen: boolean;
  onClose: () => void;
  poolKey: string;
  protocolKey: VesuProtocolKey;
  currentCollateral: BasicToken;
  currentDebt: BasicToken;
  targetToken: BasicToken;
  collateralBalance: bigint;
  debtBalance: bigint;
  type: "collateral" | "debt";
}

export const SwitchModalBase: FC<SwitchModalBaseProps> = ({
  isOpen,
  onClose,
  poolKey,
  protocolKey,
  currentCollateral,
  currentDebt,
  targetToken,
  collateralBalance,
  debtBalance,
  type,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef(false);
  const { loading, error, selectedQuote, swapSummary, calls, retry, canSubmit } = useVesuSwitch({
    isOpen,
    type,
    currentCollateral,
    currentDebt,
    targetToken,
    collateralBalance,
    debtBalance,
    poolKey,
    protocolKey,
  });

  const { sendAsync } = useScaffoldMultiWriteContract({ calls });

  const typeLabel = type === "collateral" ? "Collateral" : "Debt";

  const onSubmit = useCallback(async () => {
    if (!canSubmit() || pending.current) return;
    pending.current = true;
    try {
      setSubmitting(true);
      await sendAsync();
      onClose();
    } catch {
      // The transactor displays wallet, execution and confirmation errors.
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }, [sendAsync, canSubmit, onClose]);

  // Resolve display name/icon with fallbacks (handles tokens like xSTRK)
  const resolveDisplay = (t: BasicToken | undefined | null) => {
    if (!t) {
      return { name: "", icon: "" };
    }
    const name = resolveTokenDisplayName(t.name || "", t.address);
    const icon = tokenNameToLogo((name || "").toLowerCase());
    return { name, icon };
  };

  // For collateral: sell currentCollateral -> buy targetCollateral
  // For debt: buy currentDebt (to repay) -> sell targetDebt (borrowed)
  // The display order differs: collateral shows sell->buy, debt shows buy->sell
  const isDebt = type === "debt";
  const typedSwapSummary = swapSummary as SwapSummaryWithTokens | null;
  const leftToken = isDebt
    ? typedSwapSummary?.buyToken || currentDebt
    : typedSwapSummary?.sellToken || currentCollateral;
  const rightToken = isDebt ? typedSwapSummary?.sellToken || targetToken : typedSwapSummary?.buyToken || targetToken;
  const leftAmount = isDebt ? swapSummary?.buyAmount || 0n : swapSummary?.sellAmount || 0n;
  const rightAmount = isDebt ? swapSummary?.sellAmount || 0n : swapSummary?.buyAmount || 0n;
  const leftAmountUsd = isDebt ? selectedQuote?.buyAmountInUsd : selectedQuote?.sellAmountInUsd;
  const rightAmountUsd = isDebt ? selectedQuote?.sellAmountInUsd : selectedQuote?.buyAmountInUsd;
  const feeToken = isDebt ? typedSwapSummary?.buyToken || currentDebt : typedSwapSummary?.buyToken || targetToken;

  return (
    <BaseModal isOpen={isOpen} onClose={onClose} maxWidthClass="max-w-md" boxClassName="rounded-none p-4">
      <div className="space-y-3">
        {error && (
          <div>
            <ErrorDisplay message={error} size="sm" className="bg-error/10" />
            <button type="button" className="btn btn-sm" onClick={retry}>
              Retry
            </button>
          </div>
        )}
        {!selectedQuote ? (
          <div className="text-base-content/60 mt-2 text-xs">{loading && "Preparing transaction…"}</div>
        ) : (
          <>
            <div className="space-y-3">
              <div className="bg-base-200/40 flex items-center justify-between rounded p-2">
                <div className="flex items-center gap-2">
                  {(() => {
                    const d = resolveDisplay(leftToken);
                    return <Image src={d.icon} alt={d.name} width={24} height={24} className="size-6" />;
                  })()}
                  <div>
                    <div className="text-base font-medium">
                      {formatTokenAmount(leftAmount.toString(), leftToken?.decimals ?? 18)}{" "}
                      {resolveDisplay(leftToken).name}
                    </div>
                    <div className="text-base-content/60 text-[11px]">{formatUsd(leftAmountUsd ?? 0)}</div>
                  </div>
                </div>
                <div className="text-base-content/70">→</div>
                <div className="flex items-center gap-2">
                  {(() => {
                    const d = resolveDisplay(rightToken);
                    return <Image src={d.icon} alt={d.name} width={24} height={24} className="size-6" />;
                  })()}
                  <div className="text-right">
                    <div className="text-base font-medium">
                      {formatTokenAmount(rightAmount.toString(), rightToken?.decimals ?? 18)}{" "}
                      {resolveDisplay(rightToken).name}
                    </div>
                    <div className="text-base-content/60 text-[11px]">{formatUsd(rightAmountUsd ?? 0)}</div>
                  </div>
                </div>
              </div>
              <div className="space-y-1 border-t border-gray-100 pt-2">
                <div className="flex justify-between text-[12px]">
                  <span className="text-base-content/55">AVNU fee</span>
                  <span>
                    {formatTokenAmount(selectedQuote.avnuFees.toString(), feeToken?.decimals ?? 18)}{" "}
                    {resolveDisplay(feeToken).name}
                    <span className="text-base-content/60"> · {formatUsd(selectedQuote.avnuFeesInUsd)}</span>
                  </span>
                </div>
                {selectedQuote.integratorFees > 0n && (
                  <div className="flex justify-between text-[12px]">
                    <span className="text-base-content/55">Integrator fee</span>
                    <span>
                      {formatTokenAmount(selectedQuote.integratorFees.toString(), feeToken?.decimals ?? 18)}{" "}
                      {resolveDisplay(feeToken).name}
                      <span className="text-base-content/60"> · {formatUsd(selectedQuote.integratorFeesInUsd)}</span>
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[12px]">
                  <span className="text-base-content/55">Network fee</span>
                  <span className="text-base-content/60">{formatUsd(selectedQuote.gasFeesInUsd)}</span>
                </div>
              </div>
            </div>
          </>
        )}
        <div className="mt-4 flex justify-end">
          <button
            className="btn btn-ghost btn-sm"
            onClick={onSubmit}
            disabled={submitting || !selectedQuote || calls.length === 0}
          >
            {submitting ? (
              "Switching..."
            ) : loading ? (
              <span className="flex items-center gap-2">
                <span className="loading loading-spinner loading-xs" /> Preparing…
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <span>Switch {typeLabel}</span>
                {(loading || calls.length === 0) && <span className="loading loading-spinner loading-xs" />}
              </span>
            )}
          </button>
        </div>
      </div>
    </BaseModal>
  );
};

export default SwitchModalBase;
