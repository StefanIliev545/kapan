import { orderNetwork, orderRpcClient } from "./orderNetwork";
import { type Address, type Hex, decodeFunctionResult, isAddressEqual, maxUint256, zeroHash } from "viem";
import { z } from "zod";
import deployedContracts from "~~/contracts/hardhat/deployedContracts";
import { getContractAddress } from "~~/utils/constants/contracts";

export const walletAddress = z
  .string()
  .regex(/^0x[0-9a-f]{40}$/i)
  .transform(value => value.toLowerCase() as Address);
const hash = z
  .string()
  .regex(/^0x[0-9a-f]{64}$/i)
  .transform(value => value.toLowerCase() as Hex);
const amount = z
  .string()
  .regex(/^[1-9]\d{0,77}$/)
  .refine(value => value.length < 78 || value <= maxUint256.toString());
const label = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[\p{L}\p{N} ._+$\/()%-]+$/u)
  .optional()
  .catch(undefined);
const chainId = z.number().int().positive().max(2147483647);
export const orderClaim = z
  .object({
    orderUid: hash,
    salt: hash.optional(),
    orderHash: hash.optional(),
    userAddress: walletAddress,
    chainId,
    sellToken: walletAddress,
    buyToken: walletAddress,
    sellAmount: amount,
    buyAmount: amount,
    orderType: z.enum(["unknown", "leverage_up", "collateral_swap", "debt_swap", "close_position"]).default("unknown"),
    protocol: label,
    sellTokenSymbol: label,
    buyTokenSymbol: label,
  })
  .refine(value => !value.salt || value.salt === value.orderUid);
export type OrderClaim = z.infer<typeof orderClaim>;

export class OrderVerificationError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const managerAbi = deployedContracts[1].KapanConditionalOrderManager.abi;
const triggerAbi = deployedContracts[1].LimitPriceTrigger.abi;

function matchesLegacyBuy(type: OrderClaim["orderType"], quoted: bigint, target: bigint): boolean {
  if (quoted >= target) return false;
  if (type === "debt_swap") return (quoted * 100001n) / 100000n === target;
  if (type !== "close_position") return false;
  // Earlier close forms recorded the repay input before adding a whole-basis-point interest buffer.
  const bufferBps = ((target - quoted) * 10000n + quoted - 1n) / quoted;
  return quoted + (quoted * bufferBps) / 10000n === target;
}

export async function verifyOrder(claim: OrderClaim) {
  const manager = getContractAddress(claim.chainId, "KapanConditionalOrderManager");
  const trigger = getContractAddress(claim.chainId, "LimitPriceTrigger");
  if (!manager || !trigger || !orderNetwork(claim.chainId)) {
    throw new OrderVerificationError(400, "Unsupported conditional order network.");
  }
  const client = orderRpcClient(claim.chainId);
  const contract = { address: manager, abi: managerAbi };
  const orderHash = await client.readContract({
    ...contract,
    functionName: "userSaltToOrderHash",
    args: [claim.userAddress, claim.orderUid],
  });
  if (orderHash === zeroHash) throw new OrderVerificationError(404, "Order is not visible on chain yet.");
  if (claim.orderHash && claim.orderHash !== orderHash) throw new OrderVerificationError(422, "Order hash mismatch.");
  const { params, status, createdAt } = await client.readContract({
    ...contract,
    functionName: "getOrder",
    args: [orderHash],
  });
  if (
    !status ||
    !isAddressEqual(params.user, claim.userAddress) ||
    !isAddressEqual(params.trigger, trigger) ||
    !isAddressEqual(params.sellToken, claim.sellToken) ||
    !isAddressEqual(params.buyToken, claim.buyToken)
  ) {
    throw new OrderVerificationError(422, "Order owner, trigger or assets do not match.");
  }

  // This deployed pure function returns precisely the ABI-encoded LimitPriceTrigger struct.
  let limit;
  try {
    limit = decodeFunctionResult({
      abi: triggerAbi,
      functionName: "decodeTriggerParams",
      data: params.triggerStaticData,
    });
  } catch {
    throw new OrderVerificationError(422, "Invalid limit order trigger data.");
  }
  if (
    !isAddressEqual(limit.sellToken, params.sellToken) ||
    !isAddressEqual(limit.buyToken, params.buyToken) ||
    limit.isKindBuy !== params.isKindBuy ||
    limit.totalSellAmount !== BigInt(claim.sellAmount) ||
    limit.limitPrice === 0n
  ) {
    throw new OrderVerificationError(422, "Order trigger or sell amount does not match.");
  }

  const quotedBuy = BigInt(claim.buyAmount);
  let buyAmount = limit.totalBuyAmount;
  if (!limit.isKindBuy && buyAmount === 0n) {
    // Older collateral-swap orders encode the quote as a fixed-point price, rounded down.
    const buyScale = limit.totalSellAmount * 10n ** BigInt(limit.buyDecimals);
    const sellScale = 100000000n * 10n ** BigInt(limit.sellDecimals);
    if ((quotedBuy * sellScale) / buyScale !== limit.limitPrice)
      throw new OrderVerificationError(422, "Order price mismatch.");
    buyAmount = (limit.limitPrice * buyScale) / sellScale;
  } else if (quotedBuy !== buyAmount && !(limit.isKindBuy && matchesLegacyBuy(claim.orderType, quotedBuy, buyAmount))) {
    throw new OrderVerificationError(422, "Order buy amount does not match.");
  }
  // Old BUY clients sent pre-buffer debt. Always persist the signed target including its buffer.
  if (buyAmount <= 0n || buyAmount > maxUint256) throw new OrderVerificationError(422, "Invalid order amounts.");
  return {
    orderHash,
    salt: claim.orderUid,
    userAddress: claim.userAddress,
    sellToken: params.sellToken.toLowerCase(),
    buyToken: params.buyToken.toLowerCase(),
    sellAmount: limit.totalSellAmount.toString(),
    buyAmount: buyAmount.toString(),
    createdAt: new Date(Number(createdAt) * 1000),
    status: status === 3 ? ("cancelled" as const) : status === 2 ? ("filled" as const) : ("open" as const),
  };
}
