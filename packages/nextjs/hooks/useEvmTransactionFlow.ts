import { useCallback, useEffect, useRef } from "react";
import { useAccount, useSwitchChain } from "wagmi";

import { useBatchingPreference } from "./useBatchingPreference";
import { useKapanRouterV2 } from "./useKapanRouterV2";
import { useHasActiveConditionalOrders } from "./useConditionalOrders";
import { notification } from "~~/utils/scaffold-stark/notification";
import type { ProtocolInstruction } from "~~/utils/v2/instructionHelpers";

interface UseEvmTransactionFlowParams {
  isOpen: boolean;
  chainId?: number;
  onClose?: () => void;
  successMessage: string;
  buildFlow: (amount: string, isMax?: boolean) =>
    | ProtocolInstruction[]
    | null
    | undefined
    | Promise<ProtocolInstruction[] | null | undefined>;
  emptyFlowErrorMessage?: string;
  chainSwitchErrorMessage?: string;
  simulateWhenBatching?: boolean;
  revokePermissions?: boolean; // Enable deauthorization after transaction
}

export const useEvmTransactionFlow = ({
  isOpen,
  chainId,
  onClose,
  buildFlow,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  successMessage: _successMessage,
  emptyFlowErrorMessage = "Failed to build transaction instructions",
  chainSwitchErrorMessage = "Please switch to the selected network to proceed",
  simulateWhenBatching = false,
  revokePermissions = false,
}: UseEvmTransactionFlowParams) => {
  const { chainId: walletChainId, address } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const batchingPreference = useBatchingPreference();
  const { executeFlowBatchedIfPossible, simulateInstructions } = useKapanRouterV2({ chainId });
  const { checkCanRevokePermissions } = useHasActiveConditionalOrders({ chainId, enabled: isOpen });
  const pendingSwitch = useRef<{ chainId: number; promise: Promise<unknown> } | undefined>(undefined);
  const modalGeneration = useRef(0);

  const ensureCorrectChain = useCallback(async () => {
    if (!address) throw new Error("Connect your wallet to continue.");
    if (!chainId || walletChainId === chainId) return;
    if (pendingSwitch.current?.chainId === chainId) {
      await pendingSwitch.current.promise;
      return;
    }
    const promise = switchChainAsync({ chainId });
    pendingSwitch.current = { chainId, promise };
    try {
      await promise;
    } finally {
      if (pendingSwitch.current?.promise === promise) pendingSwitch.current = undefined;
    }
  }, [address, chainId, walletChainId, switchChainAsync]);

  useEffect(() => {
    if (isOpen && address && chainId !== 31337) {
      void ensureCorrectChain().catch(() => { /* The submit action lets the user retry. */ });
    }
  }, [address, chainId, ensureCorrectChain, isOpen]);

  useEffect(() => () => { modalGeneration.current += 1; }, [isOpen, address, chainId]);

  const handleConfirm = useCallback(
    async (amount: string, isMax?: boolean) => {
      const generation = modalGeneration.current;
      try {
        await ensureCorrectChain();
      } catch (error) {
        notification.error(chainSwitchErrorMessage);
        throw error;
      }

      const instructions = await buildFlow(amount, isMax);

      if (!instructions || instructions.length === 0) {
        const error = new Error(emptyFlowErrorMessage);
        notification.error(error.message);
        throw error;
      }

      // For batched flows, run a client-side simulation to surface readable errors before bundling.
      // When batching, we pass skipWhenAuthCallsExist=true because simulation can't accurately predict
      // atomic batch behavior - approvals are bundled with the main tx, so simulating separately gives false negatives.
      if (simulateWhenBatching && batchingPreference.enabled) {
        try {
          await simulateInstructions(instructions, { skipWhenAuthCallsExist: true });
        } catch (error: any) {
          notification.error(error?.message || "Transaction simulation failed");
          throw error;
        }
      }

      // Auto-enable revokePermissions when batching is enabled (for security - clean up permissions atomically)
      // BUT: Never revoke if user has active ADL orders - they need router permissions to execute
      const shouldRevoke = (revokePermissions || batchingPreference.enabled) && await checkCanRevokePermissions();
      if (generation !== modalGeneration.current) throw new Error("The wallet or form changed. Review the transaction again.");
      const result = await executeFlowBatchedIfPossible(instructions, batchingPreference.enabled, { revokePermissions: shouldRevoke });
      if (!result) throw new Error("The wallet did not return a confirmed transaction.");
      if (generation === modalGeneration.current) onClose?.();
    },
    [ensureCorrectChain, buildFlow, executeFlowBatchedIfPossible, batchingPreference.enabled, simulateInstructions, chainSwitchErrorMessage, emptyFlowErrorMessage, simulateWhenBatching, revokePermissions, checkCanRevokePermissions, onClose],
  );

  return {
    handleConfirm,
    batchingPreference,
  };
};

export type UseEvmTransactionFlowReturn = ReturnType<typeof useEvmTransactionFlow>;
