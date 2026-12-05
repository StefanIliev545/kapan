"use client";

import { type ReactNode, startTransition, useCallback, useState } from "react";
import dynamic from "next/dynamic";
import type { NextPage } from "next";
import { hardhat } from "viem/chains";
import { useAccount as useEvmAccount } from "wagmi";
import { arbitrum, base, linea, mainnet, optimism, plasma, unichain } from "wagmi/chains";
import { NetworkFilter, type NetworkOption } from "~~/components/NetworkFilter";
import { ProtocolSkeleton } from "~~/components/common/ProtocolSkeleton";
import StableArea from "~~/components/common/StableArea";
import { SupportBanner } from "~~/components/common/SupportBanner";
import { DashboardMetrics } from "~~/components/dashboard/DashboardMetrics";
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

type ProtocolDefinition = { id: keyof typeof protocolViews; render: (chainId: number) => ReactNode };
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

const sourceNames: Record<keyof typeof protocolViews, string> = {
  aave: "Aave", aaveSwapOnly: "Aave", alchemix: "Alchemix", aerodrome: "Aerodrome", compound: "Compound",
  euler: "Euler", morpho: "Morpho", spark: "Spark", uniswap: "Uniswap", venus: "Venus",
};

const starknetSections = [
  { source: "Vesu", view: <VesuProtocolView /> },
  { source: "Nostra", view: <NostraProtocolView /> },
];

function ProtocolSections({ sections, connected }: {
  sections: { source: string; view: ReactNode }[];
  connected: boolean;
}) {
  const { protocols: totals } = useDashboardTotals();
  const ordered = sections.map(section => {
    const report = totals[section.source];
    const funded = report && (report.supply > 0 || report.borrow > 0);
    // Wallet stays above the market directory until a protocol reports a position.
    const group = section.source === "Wallet" ? 1 : funded ? 0 : report?.complete ? 3 : 2;
    return { ...section, group };
  }).sort((left, right) => left.group - right.group);
  const headings = ["Protocols with positions", null, connected ? "Unconfirmed balances" : "Protocols", "No reported balance"];

  return (
    <div className="space-y-2 sm:space-y-3">
      {ordered.map(({ source, view, group }, index) => (
        <div key={source} data-protocol={source}>
          {headings[group] && ordered[index - 1]?.group !== group && (
            <h2 className="text-base-content/75 mb-2 px-4 pt-3 text-xs font-semibold tracking-wide sm:px-0">
              {headings[group]}
            </h2>
          )}
          <ProtocolSlot>{view}</ProtocolSlot>
        </div>
      ))}
    </div>
  );
}

const EvmNetworkPane = ({ network, connected }: { network: EvmNetworkDefinition; connected: boolean }) => (
  <ProtocolSections connected={connected} sections={[
    { source: "Wallet", view: <WalletSection chainId={network.chainId} /> },
    ...network.protocols.map(({ id, render }) => ({
      source: id === "aerodrome" && network.chainId === optimism.id ? "Velodrome" : sourceNames[id],
      view: render(network.chainId),
    })),
  ]} />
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

function ScopedDashboardMetrics({ connected, networkName, expectedSources }: {
  connected: boolean;
  networkName: string | undefined;
  expectedSources: number;
}) {
  const { protocols, totalSupplied, totalBorrowed, totalNet, loadedProtocolCount } = useDashboardTotals();
  return (
    <DashboardMetrics
      netWorth={totalNet}
      totalSupply={totalSupplied}
      totalDebt={totalBorrowed}
      isLoading={connected && Object.keys(protocols).length === 0}
      connected={connected}
      networkName={networkName}
      loadedSources={loadedProtocolCount}
      expectedSources={expectedSources}
    />
  );
}

function DashboardContent({ scope, initialNetwork, selectedNetwork, onNetworkChange, connected }: DashboardContentProps) {
  const selectedEvmNetwork = evmNetworks[selectedNetwork];
  const evmSourceCount = selectedEvmNetwork ? selectedEvmNetwork.protocols.length + 1 : 0;
  const expectedProtocolCount = selectedNetwork === "starknet" ? 2 : evmSourceCount;

  return (
    <DashboardLayout>
      <div className="flex flex-col gap-4">
        <header className="flex flex-col gap-3 px-4 sm:px-0">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <h1 className="text-base-content text-xl font-bold tracking-tight">Portfolio</h1>
            <NetworkFilter
              networks={networkOptions}
              value={selectedNetwork}
              defaultNetwork={initialNetwork}
              onNetworkChange={onNetworkChange}
            />
          </div>
          <ScopedDashboardMetrics
            connected={connected}
            networkName={networkOptions.find(option => option.id === selectedNetwork)?.name}
            expectedSources={connected ? expectedProtocolCount : 0}
          />
        </header>

        {selectedEvmNetwork?.warning && (
          <p className="text-base-content/65 border-base-content/20 mx-4 border-l-2 pl-3 text-xs sm:mx-0">
            {selectedEvmNetwork.warning}
          </p>
        )}

        {selectedNetwork === "hardhat" && (
          <div className="alert alert-warning text-sm">
            Local Hardhat network is for development only. Ensure your node is running on 127.0.0.1:8545.
          </div>
        )}

        {selectedNetwork === "starknet" ? (
          <ProtocolSections key={scope} connected={connected} sections={starknetSections} />
        ) : selectedEvmNetwork ? (
          <EvmNetworkPane key={scope} network={selectedEvmNetwork} connected={connected} />
        ) : null}
        <div className="mt-12">
          <SupportBanner />
        </div>
      </div>
    </DashboardLayout>
  );
}

export default App;
