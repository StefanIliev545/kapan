"use client";

import { track } from "~~/utils/analytics";
import { useAccountEffect } from "wagmi";

export function WalletAnalytics() {
  useAccountEffect({
    onConnect({ chainId, connector, isReconnected }) {
      track("wallet_connected", {
        network: "evm",
        chainId,
        connector: connector?.name ?? "unknown",
        isReconnected,
      });
    },
    onDisconnect() {
      track("wallet_disconnected");
    },
  });

  return null;
}
