"use client";

import { type ReactNode, startTransition, useCallback, useState } from "react";
import dynamic from "next/dynamic";
import type { NextPage } from "next";
import { hardhat } from "viem/chains";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { useAccount as useEvmAccount } from "wagmi";
import { arbitrum, base, linea, mainnet, optimism, plasma, unichain } from "wagmi/chains";
import { NetworkFilter, type NetworkOption } from "~~/components/NetworkFilter";
import { ProtocolSkeleton } from "~~/components/common/ProtocolSkeleton";
import StableArea from "~~/components/common/StableArea";
import { DashboardMetrics } from "~~/components/dashboard/DashboardMetrics";
import { NoWalletHero } from "~~/components/dashboard/NoWalletHero";
import { DashboardLayout } from "~~/components/layouts/DashboardLayout";
import { DashboardTotalsProvider, useDashboardTotals } from "~~/contexts/DashboardTotalsContext";
import { useAccount as useStarknetAccount } from "~~/hooks/useAccount";

const AaveProtocolView = dynamic(
  () => import("~~/components/specific/aave/AaveProtocolView").then(module => module.AaveProtocolView),
  { ssr: false, loading: () => <ProtocolSkeleton ariaLabel="Loading Aave" /> },
);
const CompoundProtocolView = dynamic(
  () => import("~~/components/specific/compound/CompoundProtocolView").then(module => module.CompoundProtocolView),
  { ssr: false, loading: () => <ProtocolSkeleton ariaLabel="Loading Compound" /> },
);
const VenusProtocolView = dynamic(
  () => import("~~/components/specific/venus/VenusProtocolView").then(module => module.VenusProtocolView),
  { ssr: false, loading: () => <ProtocolSkeleton ariaLabel="Loading Venus" /> },
);
const VesuProtocolView = dynamic(
  () => import("~~/components/specific/vesu/VesuProtocolView").then(module => module.VesuProtocolView),
  { ssr: false, loading: () => <ProtocolSkeleton ariaLabel="Loading Vesu" /> },
);
const NostraProtocolView = dynamic(
  () => import("~~/components/specific/nostra/NostraProtocolView").then(module => module.NostraProtocolView),
  { ssr: false, loading: () => <ProtocolSkeleton ariaLabel="Loading Nostra" /> },
);
const MorphoProtocolView = dynamic(
  () => import("~~/components/specific/morpho/MorphoProtocolView").then(module => module.MorphoProtocolView),
  { ssr: false, loading: () => <ProtocolSkeleton ariaLabel="Loading Morpho" /> },
);
const SparkProtocolView = dynamic(
  () => import("~~/components/specific/spark/SparkProtocolView").then(module => module.SparkProtocolView),
  { ssr: false, loading: () => <ProtocolSkeleton ariaLabel="Loading Spark" /> },
);
const EulerProtocolView = dynamic(
  () => import("~~/components/specific/euler/EulerProtocolView").then(module => module.EulerProtocolView),
  { ssr: false, loading: () => <ProtocolSkeleton ariaLabel="Loading Euler" /> },
);
const AlchemixProtocolView = dynamic(
  () => import("~~/components/specific/alchemix/AlchemixProtocolView").then(module => module.AlchemixProtocolView),
  { ssr: false, loading: () => <ProtocolSkeleton ariaLabel="Loading Alchemix" /> },
);
const UniswapProtocolView = dynamic(
  () => import("~~/components/specific/uniswap/UniswapProtocolView").then(module => module.UniswapProtocolView),
  { ssr: false, loading: () => <ProtocolSkeleton ariaLabel="Loading Uniswap" /> },
);
const AerodromeProtocolView = dynamic(
  () => import("~~/components/specific/aerodrome/AerodromeProtocolView").then(module => module.AerodromeProtocolView),
  { ssr: false, loading: () => <ProtocolSkeleton ariaLabel="Loading Aerodrome" /> },
);
const WalletSection = dynamic(
  () => import("~~/components/specific/wallet/WalletSection").then(module => module.WalletSection),
  { ssr: false, loading: () => <ProtocolSkeleton ariaLabel="Loading wallet" /> },
);

const ENABLED_FEATURES_SWAP_AND_MOVE = { swap: true, move: true } as const;
const ENABLED_FEATURES_SWAP_ONLY = { swap: true, move: false } as const;

type ProtocolDefinition = { id: string; render: (chainId: number) => ReactNode };
type EvmNetworkDefinition = { chainId: number; protocols: ProtocolDefinition[]; warning?: string };

const protocolViews = {
  aave: (chainId: number) => <AaveProtocolView chainId={chainId} enabledFeatures={ENABLED_FEATURES_SWAP_AND_MOVE} />,
  aaveSwapOnly: (chainId: number) => (
    <AaveProtocolView chainId={chainId} enabledFeatures={ENABLED_FEATURES_SWAP_ONLY} />
  ),
  alchemix: (chainId: number) => <AlchemixProtocolView chainId={chainId} />,
  aerodrome: (chainId: number) => <AerodromeProtocolView chainId={chainId} />,
  compound: (chainId: number) => (
    <CompoundProtocolView chainId={chainId} enabledFeatures={ENABLED_FEATURES_SWAP_AND_MOVE} />
  ),
  euler: (chainId: number) => <EulerProtocolView chainId={chainId} />,
  morpho: (chainId: number) => <MorphoProtocolView chainId={chainId} />,
  spark: (chainId: number) => <SparkProtocolView chainId={chainId} enabledFeatures={ENABLED_FEATURES_SWAP_AND_MOVE} />,
  uniswap: (chainId: number) => <UniswapProtocolView chainId={chainId} />,
  venus: (chainId: number) => <VenusProtocolView chainId={chainId} enabledFeatures={ENABLED_FEATURES_SWAP_AND_MOVE} />,
};

const protocols = (...ids: (keyof typeof protocolViews)[]): ProtocolDefinition[] =>
  ids.map(id => ({ id, render: protocolViews[id] }));

const evmNetworks: Record<string, EvmNetworkDefinition> = {
  ethereum: {
    chainId: mainnet.id,
    warning: "Ethereum mainnet support is experimental and pre-audit.",
    protocols: protocols("aave", "morpho", "spark", "euler", "compound", "uniswap"),
  },
  arbitrum: {
    chainId: arbitrum.id,
    warning: "Arbitrum support is experimental and pre-audit.",
    protocols: protocols("aave", "morpho", "euler", "alchemix", "compound", "venus", "uniswap"),
  },
  base: {
    chainId: base.id,
    warning: "Base support is experimental and pre-audit.",
    protocols: protocols("morpho", "aave", "euler", "compound", "venus", "uniswap", "aerodrome"),
  },
  hardhat: { chainId: hardhat.id, protocols: protocols("aave", "morpho", "euler", "compound") },
  optimism: {
    chainId: optimism.id,
    warning: "Optimism support is experimental and pre-audit.",
    protocols: protocols("aave", "morpho", "euler", "compound", "uniswap", "aerodrome"),
  },
  linea: {
    chainId: linea.id,
    warning: "Linea support is experimental and pre-audit.",
    protocols: protocols("aave", "euler", "compound"),
  },
  plasma: { chainId: plasma.id, protocols: protocols("aaveSwapOnly", "euler") },
  unichain: {
    chainId: unichain.id,
    warning: "Unichain support is experimental and pre-audit.",
    protocols: protocols("morpho", "euler", "compound", "venus", "uniswap"),
  },
};

const networkOptions: NetworkOption[] = [
  { id: "ethereum", name: "Ethereum", logo: "/logos/ethereum.svg" },
  { id: "base", name: "Base", logo: "/logos/base.svg" },
  { id: "unichain", name: "Unichain", logo: "/logos/unichain.svg" },
  { id: "plasma", name: "Plasma", logo: "/logos/plasma.png", logoDark: "/logos/plasma-dark.png" },
  { id: "arbitrum", name: "Arbitrum", logo: "/logos/arb.svg" },
  { id: "optimism", name: "Optimism", logo: "/logos/optimism.svg" },
  { id: "linea", name: "Linea", logo: "/logos/linea.svg" },
  ...(process.env.NEXT_PUBLIC_ENABLE_HARDHAT_UI === "true"
    ? [{ id: "hardhat", name: "Hardhat", logo: "/logos/ethereum.svg" }]
    : []),
  { id: "starknet", name: "Starknet", logo: "/logos/starknet.svg" },
];

const ProtocolSlot = ({ children }: { children: ReactNode }) => (
  <StableArea as="section" minHeight="4rem" className="block" innerClassName="h-full">
    {children}
  </StableArea>
);

/**
 * Protocols on the left; from 1600px the wallet sits in a 460px right column (540px from 2200px),
 * which is also where dialogs open (components/app-ui/DialogShell.tsx). Below 1600px the wallet
 * follows the protocols at full width.
 * TODO: the right column also lists the protocols without a position ("No position yet on Base",
 * docs/redesign/screens/positions.html) instead of leaving their empty headers in the main column.
 */
const EvmNetworkPane = ({ network, lead }: { network: EvmNetworkDefinition; lead?: ReactNode }) => (
  <div className="wide:grid wide:grid-cols-[minmax(0,1fr)_var(--k-side)] wide:items-start wide:gap-9 flex flex-col gap-8">
    <div className="flex min-w-0 flex-col gap-6">
      {/* The hero stays in the left column, so a dialog in the right column never covers it */}
      {lead}
      {network.protocols.map(protocol => (
        <ProtocolSlot key={protocol.id}>{protocol.render(network.chainId)}</ProtocolSlot>
      ))}
    </div>
    <aside className="wide:border-k-line-soft wide:sticky wide:top-[101px] wide:min-h-[calc(100vh-140px)] wide:border-l wide:pl-8 min-w-0">
      <ProtocolSlot>
        <WalletSection chainId={network.chainId} />
      </ProtocolSlot>
    </aside>
  </div>
);

const StarknetNetworkPane = () => (
  <div className="flex flex-col gap-6">
    <ProtocolSlot>
      <VesuProtocolView />
    </ProtocolSlot>
    <ProtocolSlot>
      <NostraProtocolView />
    </ProtocolSlot>
  </div>
);

const App: NextPage = () => {
  const initialNetwork = process.env.NEXT_PUBLIC_ENABLE_HARDHAT_UI === "true" ? "hardhat" : "base";
  const [selectedNetwork, setSelectedNetwork] = useState(initialNetwork);
  const { address: evmAddress } = useEvmAccount();
  const { viewingAddress: starknetAddress, chainId: starknetChainId } = useStarknetAccount();
  const isStarknet = selectedNetwork === "starknet";
  const address = isStarknet ? starknetAddress : evmAddress;
  const chainId = isStarknet ? starknetChainId : evmNetworks[selectedNetwork]?.chainId;
  const scope = `${selectedNetwork}:${chainId ?? ""}:${address?.toLowerCase() ?? ""}`;

  const handleNetworkChange = useCallback((id: string) => {
    startTransition(() => setSelectedNetwork(id));
  }, []);

  return (
    <DashboardTotalsProvider scope={scope} connected={!!address}>
      <DashboardContent
        scope={scope}
        initialNetwork={initialNetwork}
        selectedNetwork={selectedNetwork}
        onNetworkChange={handleNetworkChange}
        connected={!!address}
      />
    </DashboardTotalsProvider>
  );
};

interface DashboardContentProps {
  scope: string;
  initialNetwork: string;
  selectedNetwork: string;
  onNetworkChange: (network: string) => void;
  connected: boolean;
}

function DashboardContent({ scope, initialNetwork, selectedNetwork, onNetworkChange, connected }: DashboardContentProps) {
  const { totalSupplied, totalBorrowed, totalNet, loadedProtocolCount } = useDashboardTotals();
  const selectedEvmNetwork = evmNetworks[selectedNetwork];
  const evmSourceCount = selectedEvmNetwork ? selectedEvmNetwork.protocols.length + 1 : 0;
  const expectedProtocolCount = selectedNetwork === "starknet" ? 2 : evmSourceCount;
  const networkName = networkOptions.find(network => network.id === selectedNetwork)?.name ?? "this network";

  // Hero and notices. On EVM networks they go into the left column of EvmNetworkPane.
  const lead = (
    <div className="flex flex-col gap-4">
      {!connected && selectedNetwork !== "starknet" && (
        <NoWalletHero
          chainId={selectedEvmNetwork?.chainId}
          networkName={networkName}
        />
      )}
      {(connected || selectedNetwork === "starknet") && (
        <section className="bg-k-card rounded-k-card tablet:px-10 tablet:py-8 flex flex-col gap-6 px-[18px] py-6">
          {/* TODO: this becomes "Your debt costs $X a year. It could cost $Y." with the rate line
              between your average and the cheapest protocol, and the "Review N moves" button
              (docs/redesign/screens/positions.html, HANDOFF.md "Rates in the hero"). It needs
              every loan's rate and the cheapest destination that accepts its collateral. */}
          <h1 className="font-display text-k-text tablet:text-[46px] m-0 text-[32px] font-medium leading-[1.1] tracking-[-0.02em]">
            {connected ? `Your positions on ${networkName}` : `Positions on ${networkName}`}
          </h1>
          {!connected && <p className="text-k-muted m-0 -mt-3 text-[17px]">Connect a wallet to see your positions.</p>}
          <div className="border-k-line border-t pt-5">
            <DashboardMetrics
              netWorth={totalNet}
              totalSupply={totalSupplied}
              totalDebt={totalBorrowed}
              isLoading={connected && loadedProtocolCount === 0}
              loadedSources={loadedProtocolCount}
              expectedSources={connected ? expectedProtocolCount : 0}
              unknown={!connected}
            />
          </div>
        </section>
      )}

      {selectedEvmNetwork?.warning && (
        <p className="text-k-muted m-0 flex items-start gap-2 text-sm">
          <ExclamationTriangleIcon aria-hidden="true" className="mt-0.5 size-4 flex-none" />
          {selectedEvmNetwork.warning}
        </p>
      )}

      {selectedNetwork === "hardhat" && (
        <div className="alert alert-warning text-sm">
          Local Hardhat network is for development only. Ensure your node is running on 127.0.0.1:8545.
        </div>
      )}
    </div>
  );

  return (
    <DashboardLayout>
      <div className="flex flex-col gap-4">
        {/* TODO: replace this strip with the hero from docs/redesign/screens/positions.html
            ("Your debt costs $X a year. It could cost $Y." + the rate line). */}
        {/* Draws into the header (AppHeader's network slot); it stays here because this page owns
            the selected network. Without a slot it renders in place. */}
        <NetworkFilter
          networks={networkOptions}
          value={selectedNetwork}
          defaultNetwork={initialNetwork}
          onNetworkChange={onNetworkChange}
        />
        {selectedNetwork === "starknet" || !selectedEvmNetwork ? (
          <>
            {lead}
            {selectedNetwork === "starknet" && <StarknetNetworkPane key={scope} />}
          </>
        ) : (
          <EvmNetworkPane key={scope} network={selectedEvmNetwork} lead={lead} />
        )}
      </div>
    </DashboardLayout>
  );
}

export default App;
