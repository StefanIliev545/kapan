/**
 * Hook for managing transaction notifications and status updates
 *
 * Handles:
 * - Toast notifications for transaction states (pending, sent, confirmed, failed)
 * - Batch transaction notification effects
 * - Post-transaction data refetching
 */
import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { notification } from "~~/utils/scaffold-stark/notification";
import { TransactionToast } from "~~/components/TransactionToast";
import { qk } from "~~/lib/queryKeys";
import { logger } from "~~/utils/logger";
import { OP_STACK_FAST_CHAINS } from "./types";

interface UseTransactionNotificationsOptions {
  chainId: number;
  confirmedHash?: string;
  isBatchConfirmed: boolean;
  isBatchError: boolean;
  batchId?: string;
  batchStatusUnavailable: boolean;
  suppressBatchNotifications?: boolean;
}

/**
 * Hook for managing transaction notifications
 */
export const useTransactionNotifications = ({
  chainId,
  confirmedHash,
  isBatchConfirmed,
  isBatchError,
  batchId,
  batchStatusUnavailable,
  suppressBatchNotifications = false,
}: UseTransactionNotificationsOptions) => {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!batchId || suppressBatchNotifications) return;
    if (isBatchConfirmed) {
      notification.success(<TransactionToast step="confirmed" />);
    } else if (isBatchError) {
      notification.error(<TransactionToast step="failed" message="Your wallet reported that the batch failed." />);
    } else if (batchStatusUnavailable) {
      notification.warning(<TransactionToast step="unconfirmed" />);
    } else {
      const id = notification.loading(<TransactionToast step="sent" message="Waiting for batch confirmation." />);
      return () => notification.remove(id);
    }
  }, [batchId, isBatchConfirmed, isBatchError, batchStatusUnavailable, suppressBatchNotifications]);

  const lastRefresh = useRef<string | undefined>(undefined);
  // Refetch Data on Success
  useEffect(() => {
    const confirmation = isBatchConfirmed ? batchId : confirmedHash;
    if (!confirmation || lastRefresh.current === confirmation) return;
    lastRefresh.current = confirmation;

    const doRefetch = () => {
      Promise.all([
        queryClient.refetchQueries({ queryKey: ['readContract'], type: 'active' }),
        queryClient.refetchQueries({ queryKey: ['readContracts'], type: 'active' }),
        queryClient.refetchQueries({ queryKey: ['balance'], type: 'active' }),
        queryClient.refetchQueries({ queryKey: ['token'], type: 'active' }),
        // Morpho-specific queries - use hierarchical keys for chain-specific invalidation
        queryClient.refetchQueries({ queryKey: qk.morpho.all(chainId), type: 'active' }),
        // Euler-specific queries
        queryClient.refetchQueries({ queryKey: qk.euler.all(chainId), type: 'active' }),
      ]).catch(error => logger.warn("Post-tx refetch err:", error));

      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("txCompleted"));
      }
    };

    // OP Stack chains with fast block times need a delay for RPC to index new state
    const delay = OP_STACK_FAST_CHAINS.has(chainId) ? 2000 : 0;

    if (delay > 0) {
      // Confirmation often closes the modal before the RPC has indexed the
      // new balances. This refresh belongs to the confirmed transaction.
      setTimeout(doRefetch, delay);
    } else {
      doRefetch();
    }
  }, [confirmedHash, batchId, isBatchConfirmed, queryClient, chainId]);

};

/**
 * Helper to show a pending notification with auto-dismiss after timeout
 */
export const showPendingNotification = (
  message: string,
  timeoutMs = 10000
): { notificationId: string | number; clearTimeout: () => void } => {
  const notificationId = notification.loading(
    <TransactionToast step="pending" message={message} />
  );

  const timeoutId = setTimeout(() => {
    notification.remove(notificationId);
  }, timeoutMs);

  return {
    notificationId,
    clearTimeout: () => clearTimeout(timeoutId),
  };
};

/**
 * Helper to show a sent notification
 */
export const showSentNotification = (
  txHash?: string,
  message = "Waiting for transaction to complete.",
  blockExplorerLink?: string
): string | number => {
  return notification.loading(
    <TransactionToast
      step="sent"
      txHash={txHash}
      message={message}
      blockExplorerLink={blockExplorerLink}
    />
  );
};

/**
 * Helper to show a success notification
 */
export const showSuccessNotification = (
  txHash?: string,
  message = "Transaction completed successfully!",
  blockExplorerLink?: string
): void => {
  notification.success(
    <TransactionToast
      step="confirmed"
      txHash={txHash}
      message={message}
      blockExplorerLink={blockExplorerLink}
    />
  );
};

/**
 * Helper to show an error notification
 */
export const showErrorNotification = (
  txHash?: string,
  message = "Transaction failed",
  blockExplorerLink?: string
): void => {
  notification.error(
    <TransactionToast
      step="failed"
      txHash={txHash}
      message={message}
      blockExplorerLink={blockExplorerLink}
    />
  );
};
