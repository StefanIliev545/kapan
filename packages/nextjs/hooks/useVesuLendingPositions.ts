import { useMemo } from "react";
import { formatUnits } from "viem";

import type { ProtocolPosition } from "~~/components/ProtocolView";
import type { CollateralWithAmount } from "~~/components/specific/collateral/CollateralSelector";
import {
  createVesuContextV1,
  normalizeStarknetAddress,
  type VesuContext,
  type VesuProtocolKey,
} from "~~/utils/vesu";
import { tokenNameToLogo } from "~~/contracts/externalContracts";
import { hasUnpricedVesuBalance, useVesuPositionPages } from "./useVesuPositionPages";
import { useVesuAssets } from "~~/hooks/useVesuAssets";
import type { AssetWithRates } from "~~/hooks/useVesuAssets";
import { feltToString } from "~~/utils/protocols";
import { resolveTokenDisplayName } from "~~/contracts/tokenNameFallbacks";
import {
  toHexAddress,
  normalizePrice,
  computeUsdValue,
} from "./useProtocolPositions";

export type VesuPositionRow = {
  key: string;
  supply: ProtocolPosition;
  borrow?: ProtocolPosition;
  isVtoken: boolean;
  collateralSymbol: string;
  debtSymbol?: string;
  collateralAsset: AssetWithRates;
  debtAsset?: AssetWithRates;
  borrowContext: VesuContext;
  hasDebt: boolean;
  ltvPercent?: number | null;
  moveCollaterals?: CollateralWithAmount[];
  poolKey: string;
  protocolKey: VesuProtocolKey;
};

interface UseVesuLendingPositionsResult {
  assetsWithRates: AssetWithRates[];
  suppliablePositions: ProtocolPosition[];
  borrowablePositions: ProtocolPosition[];
  rows: VesuPositionRow[];
  isUpdating: boolean;
  hasLoadedOnce: boolean;
  isLoadingPositions: boolean;
  isLoadingAssets: boolean;
  refetchPositions: () => void;
  refetchAssets: () => void;
  assetsError?: unknown;
  positionsError?: unknown;
  valuationUnavailable: boolean;
}

export const useVesuLendingPositions = (
  userAddress: string | undefined,
  poolId: bigint,
): UseVesuLendingPositionsResult => {
  const { assetsWithRates, assetMap, collateralSet, collateralCount, debtSet, isLoading: isLoadingAssets, assetsError, refetchAssets } = useVesuAssets(poolId);

  const { mergedUserPositions, hasLoadedOnce, isLoadingPositions, isUpdating, positionsError, refetchPositions } =
    useVesuPositionPages("VesuGateway", userAddress, poolId, collateralCount);

  const suppliablePositions = useMemo<ProtocolPosition[]>(() => {
    const zeroCounterpart = normalizeStarknetAddress(0n);
    // Suppliable = union(collaterals, debts). A pool's debt-only asset (e.g.
    // USDC on Re7 Ecosystem V1) is still passively lent — users need to be
    // able to pick it as a deposit target. The gateway's allowlists are
    // UI-only hints anyway; the pool/extension is the real gatekeeper.
    return assetsWithRates
      .filter(asset => {
        const a = toHexAddress(asset.address);
        return collateralSet?.has(a) || debtSet?.has(a);
      })
      .map(asset => {
      const address = toHexAddress(asset.address);
      const symbol = resolveTokenDisplayName(feltToString(asset.symbol), address);
      const price = normalizePrice(asset.price);

      return {
        icon: tokenNameToLogo(symbol.toLowerCase()),
        name: symbol,
        balance: 0,
        tokenBalance: 0n,
        currentRate: (asset.supplyAPY ?? 0) * 100,
        tokenAddress: address,
        tokenDecimals: asset.decimals,
        tokenPrice: price,
        tokenSymbol: symbol,
        vesuContext: {
          deposit: createVesuContextV1(poolId, zeroCounterpart),
        },
      };
      });
  }, [assetsWithRates, poolId, collateralSet, debtSet]);

  const borrowablePositions = useMemo<ProtocolPosition[]>(() => {
    return assetsWithRates
      .filter(asset => debtSet?.has(toHexAddress(asset.address)))
      .map(asset => {
      const address = toHexAddress(asset.address);
      const symbol = resolveTokenDisplayName(feltToString(asset.symbol), address);
      const price = normalizePrice(asset.price);

      return {
        icon: tokenNameToLogo(symbol.toLowerCase()),
        name: symbol,
        balance: 0,
        tokenBalance: 0n,
        currentRate: (asset.borrowAPR ?? 0) * 100,
        tokenAddress: address,
        tokenDecimals: asset.decimals,
        tokenPrice: price,
        tokenSymbol: symbol,
      };
      });
  }, [assetsWithRates, debtSet]);

  const rows = useMemo<VesuPositionRow[]>(() => {
    if (assetMap.size === 0) return [];

    return mergedUserPositions.flatMap((position, index) => {
      const collateralAddress = toHexAddress(position[0]);
      const debtAddress = toHexAddress(position[1]);
      const positionData = position[2];

      const collateralMetadata = assetMap.get(collateralAddress);
      if (!collateralMetadata) return [];

      const collateralSymbol = resolveTokenDisplayName(
        feltToString(collateralMetadata.symbol),
        collateralAddress,
      );
      const collateralPrice = normalizePrice(collateralMetadata.price);
      const collateralUsd = computeUsdValue(positionData.collateral_amount, collateralMetadata.decimals, collateralPrice);
      const formattedCollateral = formatUnits(positionData.collateral_amount, collateralMetadata.decimals);
      const moveCollaterals: CollateralWithAmount[] = [
        {
          token: collateralAddress,
          amount: positionData.collateral_amount,
          symbol: collateralSymbol,
          decimals: collateralMetadata.decimals,
          maxAmount: positionData.collateral_amount,
          supported: true,
          inputValue: formattedCollateral,
        },
      ];

      const disabledReason = positionData.is_vtoken ? "Managing vToken positions is not supported" : undefined;

      const withdrawContext = createVesuContextV1(poolId, debtAddress);
      const depositContext = createVesuContextV1(poolId, debtAddress);

      const supplyPosition: ProtocolPosition = {
        icon: tokenNameToLogo(collateralSymbol.toLowerCase()),
        name: collateralSymbol,
        balance: collateralUsd,
        tokenBalance: positionData.collateral_amount,
        currentRate: (collateralMetadata.supplyAPY ?? 0) * 100,
        tokenAddress: collateralAddress,
        tokenDecimals: collateralMetadata.decimals,
        tokenPrice: collateralPrice,
        tokenSymbol: collateralSymbol,
        vesuContext: {
          deposit: depositContext,
          withdraw: withdrawContext,
        },
        actionsDisabled: positionData.is_vtoken,
        actionsDisabledReason: disabledReason,
      };

      const debtMetadata = assetMap.get(debtAddress);
      const borrowContext: VesuContext = createVesuContextV1(poolId, collateralAddress);
      const hasDebt = positionData.nominal_debt > 0n && Boolean(debtMetadata);

      let borrowPosition: ProtocolPosition | undefined;
      let debtSymbol: string | undefined;
      let ltvPercent: number | null = null;
      let debtUsd: number | null = null;

      if (debtMetadata) {
        debtSymbol = resolveTokenDisplayName(feltToString(debtMetadata.symbol), debtAddress);
        const debtPrice = normalizePrice(debtMetadata.price);

        debtUsd = computeUsdValue(positionData.nominal_debt, debtMetadata.decimals, debtPrice);
        if (collateralUsd > 0 && debtUsd > 0) {
          ltvPercent = (debtUsd / collateralUsd) * 100;
        }

        const baseBorrowPosition: ProtocolPosition = {
          icon: tokenNameToLogo(debtSymbol.toLowerCase()),
          name: debtSymbol,
          balance: 0,
          tokenBalance: positionData.nominal_debt,
          currentRate: (debtMetadata.borrowAPR ?? 0) * 100,
          tokenAddress: debtAddress,
          tokenDecimals: debtMetadata.decimals,
          tokenPrice: debtPrice,
          tokenSymbol: debtSymbol,
          collateralValue: collateralUsd,
          vesuContext: {
            borrow: borrowContext,
            ...(hasDebt ? { repay: createVesuContextV1(poolId, collateralAddress) } : {}),
          },
          actionsDisabled: positionData.is_vtoken,
          actionsDisabledReason: disabledReason,
        };

        if (hasDebt) {
          borrowPosition = {
            ...baseBorrowPosition,
            balance: -(debtUsd ?? 0),
            moveSupport: {
              preselectedCollaterals: moveCollaterals,
              disableCollateralSelection: true,
            },
          };
        } else {
          borrowPosition = baseBorrowPosition;
        }
      }

      return [
        {
          key: `${collateralAddress}-${debtAddress}-${index}`,
          supply: supplyPosition,
          borrow: borrowPosition,
          isVtoken: positionData.is_vtoken,
          collateralSymbol,
          debtSymbol,
          collateralAsset: collateralMetadata,
          debtAsset: debtMetadata,
          borrowContext,
          hasDebt,
          ltvPercent,
          moveCollaterals,
          poolKey: `0x${poolId.toString(16)}`,
          protocolKey: "vesu",
        },
      ];
    });
  }, [assetMap, mergedUserPositions, poolId]);

  return {
    assetsWithRates,
    suppliablePositions,
    borrowablePositions,
    rows,
    isUpdating,
    hasLoadedOnce,
    isLoadingPositions,
    isLoadingAssets,
    refetchPositions,
    refetchAssets,
    assetsError,
    positionsError,
    valuationUnavailable: hasUnpricedVesuBalance(mergedUserPositions, assetMap),
  };
};

export default useVesuLendingPositions;
