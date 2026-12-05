import { getContractAddress } from "./constants/contracts";
import { normalizeProtocolName } from "./v2/instructionHelpers";
import { validateAmount } from "./validation";
import { type Address, type Hex, decodeAbiParameters, encodeAbiParameters, isAddress, zeroAddress } from "viem";
import type { ChainRateSnapshot, RatesProtocol } from "~~/utils/server/protocolRates.server";

const writeGateways: Record<string, string> = {
  aave: "AaveGatewayWrite",
  spark: "SparkGatewayWrite",
  compound: "CompoundGatewayWrite",
  venus: "VenusGatewayWrite",
  zerolend: "ZeroLendGatewayWrite",
  euler: "EulerGatewayWrite",
  "morpho-blue": "MorphoBlueGatewayWrite",
};
export const snapshotChains = new Set([1, 10, 8453, 42161, 59144]);
const isNonzero = (value: string | undefined): value is Address =>
  !!value && isAddress(value, { strict: false }) && value.toLowerCase() !== zeroAddress;

export function moveGateway(chainId: number | undefined, protocol: string) {
  const name = writeGateways[normalizeProtocolName(protocol)];
  return name ? getContractAddress(chainId, name) : undefined;
}

export function validMoveSource(chainId: number | undefined, name: string, token: string, context?: Hex) {
  const protocol = normalizeProtocolName(name);
  if (
    !isNonzero(token) ||
    !isNonzero(moveGateway(chainId, protocol)) ||
    !isNonzero(getContractAddress(chainId, "KapanRouter"))
  )
    return false;
  try {
    if (protocol === "euler") {
      const [, vaults] = decodeAbiParameters(
        [{ type: "address" }, { type: "address[]" }, { type: "uint8" }],
        context ?? "0x",
      );
      return isNonzero(vaults[0]);
    }
    if (protocol === "morpho-blue") {
      const [loan, collateral] = decodeAbiParameters(
        [{ type: "address" }, { type: "address" }, { type: "address" }, { type: "address" }, { type: "uint256" }],
        context ?? "0x",
      );
      return isNonzero(loan) && collateral.toLowerCase() === token.toLowerCase();
    }
    if (protocol === "compound") {
      return context?.length === 66 && isNonzero(decodeAbiParameters([{ type: "address" }], context)[0]);
    }
    return true;
  } catch {
    return false;
  }
}

export function moveDestinations(rows: ChainRateSnapshot["rows"], chainId: number, from: string, token: Address) {
  const matches = new Map<RatesProtocol, { protocol: RatesProtocol; supplyApr: number; toContext: Hex }>();
  const ambiguous = new Set<RatesProtocol>();
  for (const row of rows) {
    if (
      !["aave", "spark", "venus", "compound"].includes(row.protocol) ||
      row.protocol === normalizeProtocolName(from) ||
      row.tokenAddress?.toLowerCase() !== token.toLowerCase() ||
      !Number.isFinite(row.supplyApr) ||
      row.supplyApr < 0 ||
      !isNonzero(moveGateway(chainId, row.protocol))
    )
      continue;
    // Multiple rows with the same underlying cannot identify a unique destination pool.
    if (matches.has(row.protocol)) ambiguous.add(row.protocol);
    matches.set(row.protocol, {
      protocol: row.protocol,
      supplyApr: row.supplyApr,
      toContext: row.protocol === "compound" ? encodeAbiParameters([{ type: "address" }], [token]) : "0x",
    });
  }
  return [...matches.values()].filter(row => !ambiguous.has(row.protocol)).sort((a, b) => b.supplyApr - a.supplyApr);
}

export function validMoveAmount(amount: string, decimals: number | undefined, balance: bigint, max: boolean) {
  if (decimals === undefined || !Number.isInteger(decimals) || decimals < 0 || decimals > 255) return false;
  const result = validateAmount(amount, decimals, { min: 1n, balance });
  return result.isValid && (!max || result.parsedAmount === balance);
}
