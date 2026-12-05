import { formatReferralCode } from "./referralCode";

const referralChains = new Set([1, 10, 130, 8453, 9745, 42161, 59144]);
export const isReferralChain = (chainId: number) => referralChains.has(chainId);

export function buildReferralMessage({
  wallet,
  code,
  chainId,
  expiresAt,
}: {
  wallet: string;
  code: string;
  chainId: number;
  expiresAt: number;
}): string {
  return [
    "Kapan Finance referral registration",
    "",
    "I agree to link this wallet to the referral code below. This association is publicly visible.",
    "This signature authorizes referral attribution only.",
    "",
    "Service: https://kapan.finance",
    `Wallet: ${wallet.toLowerCase()}`,
    `Referral code: ${formatReferralCode(code)}`,
    `Signing network (chain ID): ${chainId}`,
    `Expires: ${new Date(expiresAt * 1000).toISOString()}`,
  ].join("\n");
}
