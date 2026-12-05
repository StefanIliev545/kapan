import { useAutoConnect } from "../useAutoConnect";
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { connect, connectors, config } = vi.hoisted(() => ({
  connect: vi.fn(),
  connectors: [{ id: "wallet-1" }, { id: "burner-wallet", burnerAccount: { address: "0x456" } }],
  config: { walletAutoConnect: true, autoConnectTTL: 60_000 },
}));
vi.mock("@starknet-react/core", () => ({ useConnect: () => ({ connect, connectors: [...connectors] }) }));
vi.mock("~~/scaffold.config", () => ({ default: config }));
vi.mock("~~/utils/starkConstants", () => ({ LAST_CONNECTED_TIME_LOCALSTORAGE_KEY: "lastConnectedTime" }));

describe("useAutoConnect", () => {
  beforeEach(() => {
    config.walletAutoConnect = true;
    connect.mockClear();
    localStorage.setItem("lastConnectedTime", String(Date.now()));
  });
  afterEach(() => localStorage.clear());

  it.each(["wallet-1", JSON.stringify("wallet-1"), JSON.stringify({ id: "wallet-1" })])(
    "reconnects a recent session exactly once for stored value %s",
    value => {
      localStorage.setItem("lastUsedConnector", value);
      const { rerender } = renderHook(useAutoConnect);
      rerender();
      expect(connect).toHaveBeenCalledOnce();
      expect(connect).toHaveBeenCalledWith({ connector: connectors[0] });
    },
  );

  it("reuses the configured burner connector for a legacy saved account", () => {
    localStorage.setItem("lastUsedConnector", JSON.stringify({ id: "burner-wallet", ix: 1 }));
    renderHook(useAutoConnect);
    expect(connect).toHaveBeenCalledWith({ connector: connectors[1] });
  });

  it("honors the reconnect preference", () => {
    config.walletAutoConnect = false;
    localStorage.setItem("lastUsedConnector", "wallet-1");
    renderHook(useAutoConnect);
    expect(connect).not.toHaveBeenCalled();
  });

  it.each(["unknown", ""])("ignores missing or unavailable connector %s", value => {
    if (value) localStorage.setItem("lastUsedConnector", value);
    renderHook(useAutoConnect);
    expect(connect).not.toHaveBeenCalled();
  });

  it.each(["1", "invalid", ""])("ignores expired or invalid connection time %s", time => {
    localStorage.setItem("lastUsedConnector", "wallet-1");
    localStorage.setItem("lastConnectedTime", time);
    renderHook(useAutoConnect);
    expect(connect).not.toHaveBeenCalled();
  });
});
