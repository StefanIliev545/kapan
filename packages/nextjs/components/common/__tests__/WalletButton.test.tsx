import { Suspense } from "react";
import { WalletButton } from "../WalletButton";
import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const query = vi.hoisted(() => ({ suspend: false, pending: Promise.race([]) }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => {
    if (query.suspend) throw query.pending;
    return new URLSearchParams(window.location.search);
  },
}));
vi.mock("~~/components/scaffold-eth/RainbowKitCustomConnectButton", () => ({ RainbowKitCustomConnectButton: () => <button>EVM wallet</button> }));
vi.mock("~~/components/scaffold-stark/CustomConnectButton", () => ({
  CustomConnectButton: () => <button>Starknet wallet</button>,
}));
vi.mock("~~/components/GasTokenSelector", () => ({ GasTokenSelector: () => null }));

afterEach(() => {
  cleanup();
  query.suspend = false;
  window.history.replaceState(null, "", "/");
});

describe("wallet header network selection", () => {
  it("keeps the surrounding page in the exported HTML when the network parameter suspends", () => {
    query.suspend = true;
    const html = renderToString(
      <Suspense fallback="Loading the workspace">
        <WalletButton />
        <main>
          <h1>Lending markets</h1>
        </main>
      </Suspense>,
    );
    expect(html).toContain("<h1>Lending markets</h1>");
    expect(html).not.toContain("Loading the workspace");
  });

  it("updates the wallet selector on same-page network changes with a view address", async () => {
    window.history.replaceState(null, "", "/app?address=0x123&network=starknet");
    const view = render(<WalletButton />);
    expect(await screen.findByRole("button", { name: "Starknet wallet" })).toBeVisible();
    window.history.replaceState(null, "", "/app?address=0x123&network=base");
    view.rerender(<WalletButton />);
    expect(screen.getByRole("button", { name: "EVM wallet" })).toBeVisible();
    expect(new URLSearchParams(window.location.search).get("address")).toBe("0x123");
  });
});
