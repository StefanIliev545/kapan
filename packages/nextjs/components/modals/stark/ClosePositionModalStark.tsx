"use client";

import { FC, useCallback, useMemo, useRef, useState } from "react";
import { BaseModal } from "../BaseModal";
import { ClosePositionSummary, type ClosePositionToken, type SwapFeeBreakdown, useClosePositionQuote } from "../common";
import { useScaffoldMultiWriteContract } from "~~/hooks/scaffold-stark";
import { useVesuSwitch } from "~~/hooks/useVesuSwitch";
import { formatTokenAmount } from "~~/utils/protocols";
import type { VesuProtocolKey } from "~~/utils/vesu";

interface ClosePositionModalProps {
  isOpen: boolean;
  onClose: () => void;
  collateral: ClosePositionToken;
  debt: ClosePositionToken;
  collateralBalance: bigint;
  debtBalance: bigint;
  poolKey: string;
  protocolKey: VesuProtocolKey;
}

export const ClosePositionModalStark: FC<ClosePositionModalProps> = ({
  isOpen,
  onClose,
  collateral,
  debt,
  collateralBalance,
  debtBalance,
  poolKey,
  protocolKey,
}) => {
  const { selectedQuote, calls, error, retry, canSubmit } = useVesuSwitch({
    isOpen,
    type: "close",
    currentCollateral: collateral,
    currentDebt: debt,
    targetToken: debt,
    collateralBalance,
    debtBalance,
    poolKey,
    protocolKey,
  });
  const { sendAsync } = useScaffoldMultiWriteContract({ calls });
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef(false);
  const handleClosePosition = useCallback(async () => {
    if (!canSubmit() || pending.current) return;
    pending.current = true;
    setSubmitting(true);
    try {
      await sendAsync();
      onClose();
    } catch {
      // The transactor displays wallet, execution and confirmation errors.
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }, [canSubmit, onClose, sendAsync]);

  // Use the shared hook for remainder calculation
  const adaptedQuote = selectedQuote ?? null;
  const { remainderInfo } = useClosePositionQuote({
    quote: adaptedQuote,
    collateralBalance,
    collateralDecimals: collateral.decimals,
  });

  // Build fee breakdown for the shared component
  const feeBreakdown: SwapFeeBreakdown | null = selectedQuote
    ? {
        aggregatorFee: selectedQuote.avnuFees,
        aggregatorFeeUsd: selectedQuote.avnuFeesInUsd,
        integratorFee: selectedQuote.integratorFees,
        integratorFeeUsd: selectedQuote.integratorFeesInUsd,
        gasFeeUsd: selectedQuote.gasFeesInUsd,
        feeToken: {
          decimals: debt.decimals,
          name: debt.name,
        },
      }
    : null;

  // Calculate fees in debt token for additional display
  const feesInDebtToken = selectedQuote
    ? formatTokenAmount((selectedQuote.buyAmountWithoutFees - selectedQuote.buyAmount).toString(), debt.decimals)
    : null;

  // Memoize JSX elements for props
  const withdrawActionElement = useMemo(
    () => (
      <button className="btn btn-ghost btn-sm" disabled={!calls.length || submitting} onClick={handleClosePosition}>
        Close Position
      </button>
    ),
    [calls.length, submitting, handleClosePosition],
  );

  const additionalContentElement = useMemo(() => {
    if (!feesInDebtToken) {
      return null;
    }
    return (
      <div className="flex justify-between text-[12px]">
        <span className="text-base-content/55">Fees in {debt.name}</span>
        <span className="text-base-content/60">
          {feesInDebtToken} {debt.name}
        </span>
      </div>
    );
  }, [feesInDebtToken, debt.name]);

  return (
    <BaseModal isOpen={isOpen} onClose={onClose} maxWidthClass="max-w-md" boxClassName="rounded-none p-4">
      <div className="space-y-3">
        <h3 className="mb-2 text-xl font-semibold">Close position with collateral</h3>
        {error && (
          <div role="alert">
            {error}{" "}
            <button type="button" className="btn btn-sm" onClick={retry}>
              Retry
            </button>
          </div>
        )}
        {selectedQuote && feeBreakdown ? (
          <ClosePositionSummary
            collateral={collateral}
            debt={debt}
            sellAmount={selectedQuote.sellAmount}
            buyAmount={selectedQuote.buyAmount}
            sellAmountUsd={selectedQuote.sellAmountInUsd}
            buyAmountUsd={selectedQuote.buyAmountInUsd}
            fees={feeBreakdown}
            remainderInfo={remainderInfo}
            withdrawAction={withdrawActionElement}
            additionalContent={additionalContentElement}
          />
        ) : (
          !error && <div className="text-base-content/60 mt-2 text-xs">Preparing transaction…</div>
        )}
      </div>
    </BaseModal>
  );
};
