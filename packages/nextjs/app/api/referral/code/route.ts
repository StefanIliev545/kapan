import { isAddress, zeroAddress } from "viem";
import { findReferralCode, getOrCreateReferralCode } from "~~/lib/referral/records";

export async function GET(req: Request) {
  const wallet = new URL(req.url).searchParams.get("wallet");
  if (!wallet) return Response.json({ error: "Missing wallet parameter" }, { status: 400 });

  try {
    const record = await findReferralCode(wallet);
    return Response.json(record ?? { code: null });
  } catch {
    return Response.json({ error: "Failed to fetch referral code" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const body: unknown = await req.json().catch(() => null);
  const wallet = body && typeof body === "object" && "wallet" in body ? body.wallet : undefined;
  if (typeof wallet !== "string" || !isAddress(wallet, { strict: false }) || wallet.toLowerCase() === zeroAddress) {
    return Response.json({ error: "A valid EVM wallet address is required" }, { status: 400 });
  }

  try {
    const result = await getOrCreateReferralCode(wallet);
    return Response.json(result, { status: result.created ? 201 : 200 });
  } catch {
    return Response.json({ error: "Failed to create referral code" }, { status: 500 });
  }
}
