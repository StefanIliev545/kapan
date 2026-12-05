import { useMemo } from "react";
import {
  VESU_V1_POOLS,
  VESU_V2_POOLS,
  type VesuV1PoolName,
  type VesuV2PoolName,
  getV1PoolDisplay,
  getV2PoolDisplay,
} from "../specific/vesu/pools";
import { type Market, aprToApy, asPercent } from "./marketDirectory";
import { resolveTokenDisplayName } from "~~/contracts/tokenNameFallbacks";
import { useDeployedContractInfo } from "~~/hooks/scaffold-stark/useDeployedContractInfo";
import { useScaffoldReadContract } from "~~/hooks/scaffold-stark/useScaffoldReadContract";
import { parseNostraAssetInfos, parseNostraInterestRates } from "~~/hooks/useNostraAssets";
import { useVesuV2Assets } from "~~/hooks/useVesuV2Assets";
import { type TokenMetadata, feltToString, toAnnualRates } from "~~/utils/protocols";
import { ContractCodeStatus } from "~~/utils/scaffold-stark/contract";

const hexAddress = (address: bigint) => `0x${address.toString(16).padStart(64, "0")}`;

function useNostraMarkets(enabled: boolean) {
  const assets = useScaffoldReadContract({
    contractName: "NostraGateway",
    functionName: "get_supported_assets_info",
    args: ["0x0"],
    enabled,
  });
  const infos = useMemo(() => parseNostraAssetInfos(assets.data), [assets.data]);
  const addresses = useMemo(() => infos.map(asset => asset.address), [infos]);
  const rates = useScaffoldReadContract({
    contractName: "NostraGateway",
    functionName: "get_interest_rates",
    args: [addresses],
    enabled: enabled && addresses.length > 0,
  });
  const markets = useMemo(() => {
    const byAddress = parseNostraInterestRates(rates.data, addresses);
    return infos.map(({ address, symbol }): Market => {
      const rate = byAddress[address];
      return {
        id: `nostra-${address}`,
        network: "starknet",
        protocol: "nostra",
        symbol: resolveTokenDisplayName(symbol, address),
        supply: rate?.supplyAPY ?? null,
        borrow: rate ? aprToApy(rate.borrowAPR) : null,
      };
    });
  }, [addresses, infos, rates.data]);
  return { markets, loading: assets.isLoading || rates.isLoading, error: assets.error ?? rates.error };
}

function vesuMarket(asset: TokenMetadata, pool: string, supply: number | null, borrow: number | null): Market {
  const address = hexAddress(asset.address);
  return {
    id: `vesu-${pool}-${address}`,
    network: "starknet",
    protocol: "vesu",
    pool,
    symbol: resolveTokenDisplayName(feltToString(asset.symbol), address),
    supply,
    borrow,
    utilization: asPercent(Number(asset.utilization) / 1e18),
  };
}

function useVesuV1Markets(name: VesuV1PoolName, enabled: boolean) {
  const args = [VESU_V1_POOLS[name]] as const;
  const assets = useScaffoldReadContract({
    contractName: "VesuGateway",
    functionName: "get_supported_assets_ui",
    args,
    enabled,
  });
  const debts = useScaffoldReadContract({
    contractName: "VesuGateway",
    functionName: "get_supported_debt_assets",
    args,
    enabled,
  });
  const markets = useMemo(() => {
    const supported = new Set((debts.data as unknown as readonly bigint[] | undefined) ?? []);
    const rows = assets.data as unknown as readonly TokenMetadata[] | undefined;
    return (rows ?? []).map(asset => {
      const { supplyAPY, borrowAPR } = toAnnualRates(
        asset.fee_rate,
        asset.total_nominal_debt,
        asset.last_rate_accumulator,
        asset.reserve,
        asset.scale,
      );
      return vesuMarket(
        asset,
        getV1PoolDisplay(name).name,
        asset.scale === 0n ? null : asPercent(supplyAPY),
        supported.has(asset.address) && asset.scale > 0n ? aprToApy(borrowAPR * 100) : null,
      );
    });
  }, [assets.data, debts.data, name]);
  return { markets, loading: assets.isLoading || debts.isLoading, error: assets.error ?? debts.error };
}

function useVesuV2Markets(name: VesuV2PoolName, enabled: boolean) {
  const { assetsWithRates, poolRates, debtSet, isLoading, assetsError } = useVesuV2Assets(
    VESU_V2_POOLS[name],
    { enabled, includeCollateralList: false },
  );
  const markets = useMemo(
    () =>
      assetsWithRates.map(asset => {
        const address = hexAddress(asset.address);
        const rate = poolRates?.[address];
        return vesuMarket(
          asset,
          getV2PoolDisplay(name).name,
          asPercent(rate?.supplyAPY),
          debtSet.has(address) && rate?.borrowAPR != null ? aprToApy(rate.borrowAPR * 100) : null,
        );
      }),
    [assetsWithRates, debtSet, name, poolRates],
  );
  return { markets, loading: isLoading, error: assetsError };
}

export function useStarkMarkets(enabled: boolean) {
  const contracts = [
    useDeployedContractInfo("VesuGateway"),
    useDeployedContractInfo("VesuGatewayV2"),
    useDeployedContractInfo("NostraGateway"),
  ];
  const nostra = useNostraMarkets(enabled);
  const genesis = useVesuV1Markets("Genesis", enabled);
  const runes = useVesuV1Markets("CarmineRunes", enabled);
  const ecosystem = useVesuV1Markets("Re7StarknetEcosystem", enabled);
  const strk = useVesuV1Markets("Re7xSTRK", enabled);
  const prime = useVesuV2Markets("Prime", enabled);
  const btc = useVesuV2Markets("Re7xBTC", enabled);
  const core = useVesuV2Markets("Re7USDCCore", enabled);
  const usdcPrime = useVesuV2Markets("Re7USDCPrime", enabled);
  const stable = useVesuV2Markets("Re7USDCStableCore", enabled);
  const sources = [nostra, genesis, runes, ecosystem, strk, prime, btc, core, usdcPrime, stable];
  const markets = useMemo(
    () => [
      ...nostra.markets,
      ...genesis.markets,
      ...runes.markets,
      ...ecosystem.markets,
      ...strk.markets,
      ...prime.markets,
      ...btc.markets,
      ...core.markets,
      ...usdcPrime.markets,
      ...stable.markets,
    ],
    [
      nostra.markets,
      genesis.markets,
      runes.markets,
      ecosystem.markets,
      strk.markets,
      prime.markets,
      btc.markets,
      core.markets,
      usdcPrime.markets,
      stable.markets,
    ],
  );
  return {
    markets,
    loading: enabled && (contracts.some(c => c.isLoading) || sources.some(source => source.loading)),
    error:
      enabled &&
      (contracts.some(c => c.status === ContractCodeStatus.NOT_FOUND) || sources.some(source => source.error)),
  };
}
