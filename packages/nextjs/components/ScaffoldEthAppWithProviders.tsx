"use client";

// BigInt JSON serialization polyfill - prevents "Cannot serialize BigInt" errors
// This must be at the top level, before any other code runs
if (typeof BigInt !== "undefined") {
  (BigInt.prototype as unknown as { toJSON: () => string }).toJSON = function () {
    return this.toString();
  };
}

import { Suspense, useMemo } from "react";
import {
  StarknetConfig,
  argent,
  braavos,
  starkscan,
  useInjectedConnectors,
  type Connector,
} from "@starknet-react/core";
import { AppProgressBar as ProgressBar } from "next-nprogress-bar";
import { Toaster } from "sonner";
import { Fordefi } from "starknetkit/fordefi";
import { Keplr } from "starknetkit/keplr";
import { MetaMask } from "starknetkit/metamask";
import { useAccount } from "wagmi";
import dynamic from "next/dynamic";
import { Footer } from "~~/components/Footer";
import { AppHeader } from "~~/components/AppHeader";
import { WalletAnalytics } from "~~/components/WalletAnalytics";
import { StarknetWalletAnalytics } from "~~/components/StarknetWalletAnalytics";
import { StarknetSessionRecovery } from "~~/components/StarknetSessionRecovery";

import { usePathname } from "next/navigation";
import { useInitializeNativeCurrencyPrice } from "~~/hooks/scaffold-eth";
import { BlockNumberProvider } from "~~/hooks/scaffold-eth";
import { StarkBlockNumberProvider } from "~~/hooks/scaffold-stark";
import { appChains } from "~~/services/web3/connectors";
import provider, { paymasterProvider } from "~~/services/web3/provider";
import { EvmWalletProvider } from "~~/components/wallet/EvmWalletProvider";
import { AccountProvider } from "~~/contexts/AccountContext";
import { SelectedGasTokenProvider } from "~~/contexts/SelectedGasTokenContext";
import { ReferralProvider } from "~~/contexts/ReferralContext";
import { ControllerConnector } from "@cartridge/connector";
import { constants } from "starknet";
import { queryClient } from "~~/lib/queryClient";

const PendingOrdersDrawer = dynamic(
  () => import("~~/components/common/PendingOrdersDrawer").then(module => module.PendingOrdersDrawer),
  { ssr: false },
);

const cartridgeConnector = new ControllerConnector({
  chains: [
    { rpcUrl: "https://api.cartridge.gg/x/starknet/mainnet" },
    { rpcUrl: "https://api.cartridge.gg/x/starknet/sepolia" },
  ],
  defaultChainId: constants.StarknetChainId.SN_MAIN,
});

const ScaffoldEthApp = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const { address } = useAccount();
  const pathname = usePathname();
  useInitializeNativeCurrencyPrice(pathname !== "/markets" || !!address);
  return (
    <SelectedGasTokenProvider>
      <div className="flex min-h-screen flex-col">
        <AppHeader activity={address && <PendingOrdersDrawer key={address} />} />
        <main id="main-content" className="relative flex flex-1 flex-col">{children}</main>
        <Footer />
      </div>
      <Toaster position="bottom-right" />
    </SelectedGasTokenProvider>
  );
};

export const ScaffoldEthAppWithProviders = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  // Always dark mode with kapan theme

  const injected = useInjectedConnectors({
    recommended: [argent(), braavos(), new MetaMask(), new Keplr(), new Fordefi()],
    // "always" shows every recommended wallet in our picker regardless of
    // whether the extension has been detected yet (injected wallets often
    // aren't in `window.starknet_*` at initial render). "onlyIfNoConnectors"
    // was hiding them whenever Cartridge was also present.
    includeRecommended: "always",
    order: "alphabetical",
  });
  const liveConnectors = useMemo(() => injected.connectors ?? [], [injected.connectors]);

  // IMPORTANT: this must be a memoized value, not a ref. autoConnect in
  // StarknetConfig runs on mount using whatever `connectors` was at first
  // render — if we hand it a ref whose .current mutates later, the effect
  // fires against the stale array and only the initially-included connectors
  // (previously: Cartridge only) are considered for reconnection. That's
  // exactly why Braavos auto-reconnect was broken. Passing a memoized array
  // re-renders StarknetConfig when injected wallets arrive, so autoConnect
  // targets the full set.
  const connectors = useMemo<Connector[]>(
    () => [
      ...liveConnectors.filter(c => c.id !== cartridgeConnector.id),
      cartridgeConnector,
    ],
    [liveConnectors],
  );

  return (
    <StarknetConfig
      queryClient={queryClient}
      chains={appChains}
      provider={provider}
      paymasterProvider={paymasterProvider}
      connectors={connectors}
      explorer={starkscan}
      autoConnect={true}
    >
      <Suspense fallback={<p role="status" className="p-6">Loading workspace…</p>}>
        <AccountProvider>
          <EvmWalletProvider>
            <BlockNumberProvider>
              <StarkBlockNumberProvider>
                <Suspense fallback={null}><ProgressBar height="3px" color="#2299dd" /></Suspense>
                <ReferralProvider>
                  <StarknetSessionRecovery />
                  <StarknetWalletAnalytics />
                  <WalletAnalytics />
                  <ScaffoldEthApp>{children}</ScaffoldEthApp>
                </ReferralProvider>
              </StarkBlockNumberProvider>
            </BlockNumberProvider>
          </EvmWalletProvider>
        </AccountProvider>
      </Suspense>
    </StarknetConfig>
  );
};
