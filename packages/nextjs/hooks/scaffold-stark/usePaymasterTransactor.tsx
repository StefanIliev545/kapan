import { usePaymasterGasTokens, usePaymasterSendTransaction } from "@starknet-react/core";
import type { AccountInterface } from "starknet";
import { useTransactor } from "./useTransactor";
import { useSelectedGasToken } from "~~/contexts/SelectedGasTokenContext";
import { universalStrkAddress } from "~~/utils/starkConstants";

export const usePaymasterTransactor = (wallet?: AccountInterface) => {
  const { selectedToken } = useSelectedGasToken();
  const { data: tokens } = usePaymasterGasTokens();
  const address = selectedToken?.address?.toLowerCase();
  const usePaymaster = !!address && address !== universalStrkAddress.toLowerCase()
    && selectedToken?.symbol?.toUpperCase() !== "STRK"
    && tokens?.some(token => token.token_address.toLowerCase() === address);
  const { sendAsync } = usePaymasterSendTransaction({
    calls: [],
    options: { feeMode: usePaymaster ? { mode: "default", gasToken: address } : { mode: "sponsored" } },
  });

  return useTransactor(wallet, usePaymaster ? { sendCalls: sendAsync, symbol: selectedToken?.symbol } : undefined);
};
