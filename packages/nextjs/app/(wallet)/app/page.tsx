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

const sectionOrder = { positions: 0, wallet: 1, unconfirmed: 2, empty: 3 } as const;

function ProtocolSections({ sections, connected }: {
  sections: { source: string; view: ReactNode }[];
  connected: boolean;
}) {
  const { protocols: totals } = useDashboardTotals();
  const [showUnconfirmed, setShowUnconfirmed] = useState(false);
  const [showEmpty, setShowEmpty] = useState(false);
  const ordered = sections.map(section => {
    const report = totals[section.source];
    const funded = report && (report.supply > 0 || report.borrow > 0);
    const group = section.source === "Wallet" ? "wallet" : funded ? "positions" : report?.complete ? "empty" : "unconfirmed";
    return { ...section, group, hasDebt: (report?.borrow ?? 0) > 0 } as const;
  }).sort((left, right) => sectionOrder[left.group] - sectionOrder[right.group] || Number(right.hasDebt) - Number(left.hasDebt));

  // Keep the source components mounted. Their reads determine which section each one belongs to.
  return (
    <div>
      {ordered.map(({ source, view, group }, index) => {
        const first = ordered[index - 1]?.group !== group;
        const isDirectory = group === "unconfirmed" || group === "empty";
        const expanded = group === "empty" ? showEmpty : showUnconfirmed;
        const groupSections = first && isDirectory ? ordered.filter(section => section.group === group) : [];
        const groupLabel = group === "empty" ? "No reported balance" : connected ? "Unconfirmed balances" : "Explore protocols";
        return (
          <div key={source} data-protocol={source}>
            {first && group === "positions" && (
              <h2 className="sr-only">Open positions</h2>
            )}
            {first && isDirectory && (
              <h2 className="m-0 border-t border-base-content/15">
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-controls={groupSections.map(section => `portfolio-source-${section.source}`).join(" ")}
                  className="flex min-h-14 w-full items-center gap-3 text-left text-sm font-medium hover:text-base-content"
                  onClick={() => group === "empty" ? setShowEmpty(!showEmpty) : setShowUnconfirmed(!showUnconfirmed)}
                >
                  <span>{groupLabel}</span>
                  <span className="text-xs tabular-nums text-base-content/65">{groupSections.length}</span>
                  <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor"
                    className={`ml-auto size-4 text-base-content/70 transition-transform ${expanded ? "rotate-180" : ""}`}>
                    <path d="m3.5 6 4.5 4.5L12.5 6" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
                  </svg>
                </button>
              </h2>
            )}
            <div id={`portfolio-source-${source}`} hidden={(isDirectory && !expanded) || (group === "wallet" && !connected)}
              className="mb-5">
              <ProtocolSlot>{view}</ProtocolSlot>
            </div>
          </div>
        );
      })}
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
      <div className="flex flex-col gap-5 sm:gap-6">
        <header className="flex flex-col gap-3 sm:gap-4">
          <div className="flex items-center justify-between gap-3">
            <h1 className="m-0 text-[1.75rem] font-semibold leading-tight tracking-tight sm:text-[2rem]">Portfolio</h1>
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
          {selectedEvmNetwork?.warning && (
            <p className="m-0 flex items-center gap-2 text-xs leading-normal text-base-content/70">
              <svg aria-hidden="true" className="size-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 20 20">
                <circle cx="10" cy="10" r="7.5" /><path d="M10 9v5m0-8v1" strokeWidth="1.4" />
              </svg>
              {selectedEvmNetwork.warning}
            </p>
          )}
        </header>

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
        <SupportBanner />
      </div>
    </DashboardLayout>
  );
}

export default App;
