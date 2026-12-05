import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAccount } from "~~/hooks/useAccount";
import { CairoCustomEnum, CairoOption, CairoOptionVariant, CallData, uint256 } from "starknet";
import { useDeployedContractInfo, useScaffoldMultiWriteContract } from "~~/hooks/scaffold-stark";
import { useLendingAuthorizations } from "~~/hooks/useLendingAuthorizations";
import { buildModifyDelegationRevokeCalls } from "~~/utils/authorizations";
import { normalizeStarknetAddress } from "~~/utils/vesu";
import { parseUnits } from "viem";
// No NetworkType import needed here

type LegacyParams = {
  isOpen: boolean;
  fromProtocol: string;
  toProtocol: string;
  selectedVersion: "v1" | "v2";
  debtAmount: string;
  isDebtMaxClicked: boolean;
  position: { tokenAddress: string; decimals: number; poolId?: bigint | string };
  addedCollaterals: Record<string, string>;
  collateralIsMaxMap: Record<string, boolean>;
  collaterals: Array<{ address: string; symbol: string; decimals: number; rawBalance: bigint; balance: number }>;
  selectedPoolId: bigint;
  selectedV2PoolAddress: string;
};

type LegacyResult = {
  calls: any[];
  isLoadingAuths: boolean;
  sendAsync: (() => Promise<any>) | null;
  error: string | null;
};

import { addrKey } from "~~/utils/address";
const toOutputPointer = (i: number) => ({ instruction_index: BigInt(i), output_index: 0n });

/** Resolve the source pool ID for Vesu/VesuV2, or null for non-Vesu protocols. */
function resolveSourcePool(
  fromProtocol: string,
  poolId: bigint | string | undefined,
  fallbackAddress: string,
): bigint | null {
  if (fromProtocol === "Vesu") {
    return typeof poolId === "string" ? BigInt(poolId) : (poolId ?? 0n);
  }
  if (fromProtocol === "VesuV2") {
    return BigInt(normalizeStarknetAddress(poolId ?? fallbackAddress));
  }
  return null;
}

/** Build a CairoOption context for source protocol operations. */
function buildSourceContext(srcPool: bigint | null, pairAddress: string): CairoOption<bigint[]> {
  if (srcPool === null) return new CairoOption<bigint[]>(CairoOptionVariant.None);
  return new CairoOption<bigint[]>(CairoOptionVariant.Some, [srcPool, BigInt(pairAddress)]);
}

/** Build deposit/borrow CairoOption contexts for the destination protocol. */
function buildDestinationContexts(
  toProtocol: string,
  selectedVersion: "v1" | "v2",
  selectedPoolId: bigint,
  selectedV2PoolAddress: string,
  debtTokenAddress: string,
  colAddress: string,
): { depositCtx: CairoOption<bigint[]>; borrowCtx: CairoOption<bigint[]> } {
  const none = () => new CairoOption<bigint[]>(CairoOptionVariant.None);
  const some = (pool: bigint, token: string) =>
    new CairoOption<bigint[]>(CairoOptionVariant.Some, [pool, BigInt(token)]);

  if (toProtocol === "Vesu" && selectedVersion === "v1") {
    return { depositCtx: some(selectedPoolId, debtTokenAddress), borrowCtx: some(selectedPoolId, colAddress) };
  }
  if (toProtocol === "Vesu" || toProtocol === "VesuV2") {
    const dstPool = BigInt(normalizeStarknetAddress(selectedV2PoolAddress));
    return { depositCtx: some(dstPool, debtTokenAddress), borrowCtx: some(dstPool, colAddress) };
  }
  return { depositCtx: none(), borrowCtx: none() };
}

export const useStarknetMovePositionLegacy = (params: LegacyParams): LegacyResult => {
  const {
    isOpen,
    fromProtocol,
    toProtocol,
    selectedVersion,
    debtAmount,
    isDebtMaxClicked,
    position,
    addedCollaterals,
    collateralIsMaxMap,
    collaterals,
    selectedPoolId,
    selectedV2PoolAddress,
  } = params;

  const { address: starkUserAddress, chainId, isConnected } = useAccount();
  const { data: routerGateway } = useDeployedContractInfo("RouterGateway");
  const { getAuthorizations, isReady: isAuthReady } = useLendingAuthorizations();
  const { pairInstructions, authInstructions, authCalldataKey } = useMemo(() => {
    if (!isOpen || !debtAmount || !starkUserAddress || !routerGateway?.address) {
      return { pairInstructions: [], authInstructions: [], authCalldataKey: "" };
    }
    const parsed = parseUnits(debtAmount, position.decimals);
    const sourceName = fromProtocol === "VesuV2" ? "vesu_v2" : fromProtocol.toLowerCase();
    const targetName = toProtocol === "Vesu" ? (selectedVersion === "v2" ? "vesu_v2" : "vesu") : toProtocol.toLowerCase();

    const entries = Object.entries(addedCollaterals).map(([a, v]) => ({ lower: addrKey(a), amt: v })).sort((a, b) => a.lower.localeCompare(b.lower));
    if (entries.length === 0) return { pairInstructions: [], authInstructions: [], authCalldataKey: "" };

    const n = BigInt(entries.length);
    const share = parsed / n;
    const remainder = parsed - share * n;

    const MAX_UINT = (1n << 256n) - 1n;
    const buf = (x: bigint) => ((x * 101n) / 100n) + 1n;

    if (entries.some(e => !collaterals.some(c => addrKey(c.address) === e.lower))) {
      return { pairInstructions: [], authInstructions: [], authCalldataKey: "" };
    }

    const pairs = entries.map((e, i) => {
      const col = collaterals.find(c => addrKey(c.address) === e.lower);
      if (!col) return null;
      const isLast = i === entries.length - 1;
      const repayAll = isDebtMaxClicked && isLast;
      const repayAmt = isLast ? (repayAll ? parsed - share * BigInt(entries.length - 1) : share + remainder) : share;

      const srcPool = resolveSourcePool(fromProtocol, position.poolId, selectedV2PoolAddress);
      const repayCtx = buildSourceContext(srcPool, col.address);
      const withdrawCtx = buildSourceContext(srcPool, position.tokenAddress);

      const repay = new CairoCustomEnum({
        Deposit: undefined,
        Borrow: undefined,
        Repay: { basic: { token: position.tokenAddress, amount: uint256.bnToUint256(repayAmt), user: starkUserAddress }, repay_all: repayAll, context: repayCtx },
        Withdraw: undefined, Redeposit: undefined, Reborrow: undefined,
      });

      const mapMax = collateralIsMaxMap[e.lower] === true;
      const typedRaw = parseUnits(e.amt || "0", col.decimals);
      const typedIsExactlyMax = typedRaw === col.rawBalance;
      const isMax = mapMax || typedIsExactlyMax;
      // If Vesu source and treated as MAX, slightly bump to cover rounding (0.01% + 1)
      const bump = (x: bigint) => ((x * 10001n) / 10000n) + 1n;
      const withAmt = isMax ? bump(col.rawBalance) : typedRaw;
      const withdraw = new CairoCustomEnum({
        Deposit: undefined, Borrow: undefined, Repay: undefined,
        Withdraw: { basic: { token: col.address, amount: uint256.bnToUint256(withAmt), user: starkUserAddress }, withdraw_all: isMax, context: withdrawCtx },
        Redeposit: undefined, Reborrow: undefined,
      });

      const repayPtr = toOutputPointer(0);
      const withdrawPtr = toOutputPointer(1);

      // Target contexts: if Vesu target, encode pool and pair tokens; otherwise None (e.g., Nostra)
      const { depositCtx, borrowCtx } = buildDestinationContexts(
        toProtocol, selectedVersion, selectedPoolId, selectedV2PoolAddress,
        position.tokenAddress, col.address,
      );

      const redeposit = new CairoCustomEnum({
        Deposit: undefined, Borrow: undefined, Repay: undefined, Withdraw: undefined,
        Redeposit: { token: col.address, target_output_pointer: withdrawPtr, user: starkUserAddress, context: depositCtx },
        Reborrow: undefined,
      });

      const approval = repayAll ? MAX_UINT : buf(repayAmt);
      const reborrow = new CairoCustomEnum({
        Deposit: undefined, Borrow: undefined, Repay: undefined, Withdraw: undefined, Redeposit: undefined,
        Reborrow: { token: position.tokenAddress, target_output_pointer: repayPtr, approval_amount: uint256.bnToUint256(approval), user: starkUserAddress, context: borrowCtx },
      });

      return [
        { protocol_name: sourceName, instructions: [repay, withdraw] },
        { protocol_name: targetName, instructions: [redeposit, reborrow] },
      ];
    }).filter(Boolean) as Array<{ protocol_name: string; instructions: CairoCustomEnum[] }[]>;

    const auths = pairs.flatMap(pair => {
      const src = pair[0].instructions;
      const dst = pair[1].instructions;
      return [
        { protocol_name: sourceName, instructions: [src[1]] }, // Withdraw
        { protocol_name: targetName, instructions: [dst[1]] }, // Reborrow
      ];
    });

    return {
      pairInstructions: pairs,
      authInstructions: auths,
      authCalldataKey: JSON.stringify(CallData.compile({ instructions: auths, rawSelectors: false })),
    };
  }, [
    isOpen,
    debtAmount,
    fromProtocol,
    toProtocol,
    selectedVersion,
    position.tokenAddress,
    position.decimals,
    position.poolId,
    addedCollaterals,
    collateralIsMaxMap,
    collaterals,
    selectedPoolId,
    selectedV2PoolAddress,
    isDebtMaxClicked,
    starkUserAddress,
    routerGateway?.address,
  ]);

  const canAuthorize = isOpen && !!isConnected && isAuthReady && !!authCalldataKey;
  const authorization = useQuery({
    queryKey: ["starknet-move-authorizations", chainId?.toString(), starkUserAddress, routerGateway?.address, authCalldataKey],
    queryFn: () => getAuthorizations(authInstructions),
    enabled: canAuthorize,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const authorizations = canAuthorize && authorization.isSuccess && !authorization.isFetching
    ? authorization.data
    : undefined;
  const calls = useMemo(() => {
    if (!authorizations || !pairInstructions.length) return [];
    const revokeAuthorizations = buildModifyDelegationRevokeCalls(authorizations);
    const moveCalls = pairInstructions.map(instructions => ({
      contractName: "RouterGateway" as const,
      functionName: "move_debt" as const,
      args: CallData.compile({ instructions }),
    }));
    return [
      ...(authorizations as any),
      ...moveCalls,
      ...(revokeAuthorizations as any),
    ];
  }, [pairInstructions, authorizations]);

  const { sendAsync } = useScaffoldMultiWriteContract({ calls });

  return {
    calls,
    isLoadingAuths: canAuthorize && authorization.isFetching,
    sendAsync: calls.length > 0 ? sendAsync : null,
    error: canAuthorize && authorization.error ? authorization.error.message : null,
  };
};


