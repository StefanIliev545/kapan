import {
  type Address,
  BaseError,
  ContractFunctionRevertedError,
  ContractFunctionZeroDataError,
  type Hex,
  compactSignatureToSignature,
  createPublicClient,
  hashMessage,
  http,
  parseAbi,
  parseCompactSignature,
  verifyMessage,
} from "viem";
import { mainnet } from "viem/chains";
import { z } from "zod";
import { formatReferralCode, isValidReferralCode } from "~~/utils/referralCode";
import { buildReferralMessage, isReferralChain } from "~~/utils/referralConsent";

export const referralClaim = z.object({
  refereeWallet: z
    .string()
    .regex(/^0x[0-9a-fA-F]{40}$/)
    .transform(value => value.toLowerCase() as Address),
  referralCode: z.string().max(13).refine(isValidReferralCode).transform(formatReferralCode),
  chainId: z.number().int().refine(isReferralChain),
  expiresAt: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  signature: z
    .string()
    .max(32_770)
    .regex(/^0x(?:[a-fA-F0-9]{2})+$/)
    .transform(value => value as Hex),
});

const signatureAbi = parseAbi(["function isValidSignature(bytes32 hash, bytes signature) view returns (bytes4)"]);

// The invitation is immutable per wallet. Authorizing the same wallet/code twice has the same effect as once.
export async function verifyReferralConsent(claim: z.infer<typeof referralClaim>): Promise<boolean> {
  const { refereeWallet, referralCode, chainId, expiresAt, signature } = claim;
  const now = Math.floor(Date.now() / 1000);
  if (expiresAt <= now || expiresAt > now + 600) return false;
  const message = buildReferralMessage({ wallet: refereeWallet, code: referralCode, chainId, expiresAt });

  if (signature.length === 132 || signature.length === 130) {
    // Deployed wallets may also provide a 65-byte signature. A failed EOA check falls through to ERC-1271.
    const eoaSignature =
      signature.length === 130 ? compactSignatureToSignature(parseCompactSignature(signature)) : signature;
    const valid = await verifyMessage({ address: refereeWallet, message, signature: eoaSignature }).catch(() => false);
    if (valid) return true;
  }
  // Existing associations are global by address. Give deployed smart wallets one unambiguous authority network.
  if (chainId !== mainnet.id) return false;
  const key = process.env.ALCHEMY_API_KEY || process.env.NEXT_PUBLIC_ALCHEMY_API_KEY;
  const url = key ? `https://eth-mainnet.g.alchemy.com/v2/${key}` : undefined;
  const client = createPublicClient({ chain: mainnet, transport: http(url, { retryCount: 1, timeout: 5000 }) });
  try {
    // Verify against deployed wallet code at a single mainnet block.
    const blockNumber = await client.getBlockNumber();
    const code = await client.getCode({ address: refereeWallet, blockNumber });
    if (!code || code === "0x") return false;
    const magic = await client.readContract({
      address: refereeWallet,
      blockNumber,
      abi: signatureAbi,
      functionName: "isValidSignature",
      args: [hashMessage(message), signature],
    });
    return magic === "0x1626ba7e";
  } catch (error) {
    if (
      error instanceof BaseError &&
      error.walk(
        cause => cause instanceof ContractFunctionRevertedError || cause instanceof ContractFunctionZeroDataError,
      )
    )
      return false;
    throw error;
  }
}
