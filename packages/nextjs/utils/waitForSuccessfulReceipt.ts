import type { Hash } from "viem";

export class ConfirmationUnavailableError extends Error {
  constructor(cause: unknown) {
    super("Confirmation is unavailable. Check your wallet or explorer before submitting again.", { cause });
    this.name = "ConfirmationUnavailableError";
  }
}

type WaitOptions = {
  hash: Hash;
  confirmations?: number;
  pollingInterval?: number;
};

export async function waitForSuccessfulReceipt<T extends { status: string }>(
  client: {
    waitForTransactionReceipt: (
      options: WaitOptions & { onReplaced: (replacement: { reason: string }) => void },
    ) => Promise<T>;
  },
  options: WaitOptions,
): Promise<T> {
  let replacementReason: string | undefined;
  const receipt = await client.waitForTransactionReceipt({
    ...options,
    onReplaced: ({ reason }) => { replacementReason = reason; },
  }).catch(error => { throw new ConfirmationUnavailableError(error); });
  if (replacementReason === "cancelled" || replacementReason === "replaced") {
    throw new Error(`The transaction was ${replacementReason} in your wallet.`);
  }
  if (receipt.status !== "success") throw new Error("Transaction reverted.");
  return receipt;
}
