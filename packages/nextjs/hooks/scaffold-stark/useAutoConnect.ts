import { useEffect, useRef } from "react";
import { useConnect } from "@starknet-react/core";
import scaffoldConfig from "~~/scaffold.config";
import { LAST_CONNECTED_TIME_LOCALSTORAGE_KEY } from "~~/utils/starkConstants";

function readConnectorId(raw: string): string | undefined {
  try {
    const stored = JSON.parse(raw);
    return typeof stored === "string" ? stored : stored?.id;
  } catch {
    return raw;
  }
}

/** Restore a recent Starknet connection once its connector becomes available. */
export const useAutoConnect = (): void => {
  const { connect, connectors } = useConnect();
  const attempted = useRef(false);

  useEffect(() => {
    if (!scaffoldConfig.walletAutoConnect || attempted.current) return;

    let connectorId: string | undefined;
    try {
      const saved = window.localStorage.getItem("lastUsedConnector");
      const time = Number(window.localStorage.getItem(LAST_CONNECTED_TIME_LOCALSTORAGE_KEY));
      if (!saved || !Number.isFinite(time) || time <= 0 || Date.now() - time > scaffoldConfig.autoConnectTTL) return;
      connectorId = readConnectorId(saved);
    } catch {
      return;
    }

    const connector = connectors.find(candidate => candidate.id === connectorId);
    if (connector) {
      attempted.current = true;
      connect({ connector });
      try {
        window.localStorage.setItem(LAST_CONNECTED_TIME_LOCALSTORAGE_KEY, Date.now().toString());
      } catch {
        // Reconnecting also works when the browser permits storage reads only.
      }
    }
  }, [connect, connectors]);
};
