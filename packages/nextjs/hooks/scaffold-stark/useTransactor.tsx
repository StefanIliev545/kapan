import { ConfirmationUnavailableError } from "~~/utils/waitForSuccessfulReceipt";
import type { AccountInterface, Call, InvokeFunctionResponse } from "starknet";
import { useTargetNetwork } from "./useTargetNetwork";
import { TransactionToast } from "~~/components/TransactionToast";
import { useAccount } from "~~/hooks/useAccount";
import providerFactory from "~~/services/web3/provider";
import { getBlockExplorerTxLink, notification } from "~~/utils/scaffold-stark";

type Calls = Call | Call[];
type SubmittedTransaction = InvokeFunctionResponse | string;
type Transaction = Calls | (() => Calls | SubmittedTransaction | Promise<Calls | SubmittedTransaction>);

interface GasPayment {
  sendCalls: (calls: Call[]) => Promise<InvokeFunctionResponse>;
  symbol?: string;
}

export const useTransactor = (connectedAccount?: AccountInterface, gasPayment?: GasPayment) => {
  const { account } = useAccount();
  const wallet = connectedAccount ?? account;
  const { targetNetwork } = useTargetNetwork();

  return async (tx: Transaction): Promise<string> => {
    let notice: string | number | undefined;
    let hash: string | undefined;
    let explorerLink: string | undefined;
    let waitingForReceipt = false;

    try {
      if (!wallet) throw new Error("Connect a Starknet wallet to continue.");
      if (BigInt(await wallet.getChainId()) !== targetNetwork.id) {
        throw new Error(`Switch your wallet to ${targetNetwork.name} to continue.`);
      }
      const provider = providerFactory(targetNetwork);
      if (!provider) throw new Error("The selected network is unavailable.");

      notice = notification.loading(
        <TransactionToast step="pending" message={gasPayment?.symbol ? `Approve in your wallet. Gas is paid in ${gasPayment.symbol}.` : "Approve in your wallet."} />,
      );
      const result = typeof tx === "function" ? await tx() : tx;
      if (typeof result === "string") {
        hash = result;
      } else if (result && "transaction_hash" in result) {
        hash = result.transaction_hash;
      } else {
        const calls = Array.isArray(result) ? result : [result];
        if (!calls.length || calls.some(call => !call?.entrypoint)) throw new Error("No transaction calls to submit.");
        const submitted = gasPayment ? await gasPayment.sendCalls(calls) : await wallet.execute(calls);
        hash = submitted.transaction_hash;
      }
      if (!hash) throw new Error("The wallet did not return a transaction hash.");

      explorerLink = getBlockExplorerTxLink(targetNetwork.network, hash);
      notification.remove(notice);
      notice = notification.loading(<TransactionToast step="sent" txHash={hash} blockExplorerLink={explorerLink} />);
      waitingForReceipt = true;
      const receipt = await provider.waitForTransaction(hash);
      if (receipt.isReverted()) {
        waitingForReceipt = false;
        throw new Error(receipt.revert_reason || "Transaction reverted.");
      }
      if (!receipt.isSuccess()) throw new Error("The network returned an unknown transaction status.");
      waitingForReceipt = false;

      notification.success(<TransactionToast step="confirmed" txHash={hash} blockExplorerLink={explorerLink} />);
      if (typeof window !== "undefined") window.dispatchEvent(new Event("txCompleted"));
      return hash;
    } catch (error) {
      if (waitingForReceipt) {
        notification.warning(<TransactionToast step="unconfirmed" txHash={hash} blockExplorerLink={explorerLink} />);
        throw new ConfirmationUnavailableError(error);
      } else {
        notification.error(
          <TransactionToast step="failed" txHash={hash} blockExplorerLink={explorerLink}
            message={error instanceof Error ? error.message : "The wallet could not complete this request."} />,
        );
      }
      throw error;
    } finally {
      if (notice !== undefined) notification.remove(notice);
    }
  };
};
