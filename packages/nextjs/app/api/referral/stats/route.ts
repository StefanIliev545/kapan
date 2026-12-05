import { NextRequest } from "next/server";
import { asc, eq, desc, count } from "drizzle-orm";
import { getDb, referrals } from "~~/lib/db";
import { findReferralCode } from "~~/lib/referral/records";
import { normalizeAddress } from "~~/utils/referral";

interface ReferralInfo {
  refereeAddress: string;
  createdAt: Date | null;
}

interface ReferralStatsResponse {
  code: string | null;
  totalReferrals: number;
  referredBy: string | null;
  recentReferrals: ReferralInfo[];
}

/**
 * GET /api/referral/stats?wallet=0x...
 * Fetches referral statistics for a wallet address.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const wallet = searchParams.get("wallet");

  if (!wallet) {
    return Response.json({ error: "Missing wallet parameter" }, { status: 400 });
  }

  const normalizedWallet = normalizeAddress(wallet);

  try {
    // Fetch all data in parallel
    const [codeResult, referredByResult, referralsResult, countResult] = await Promise.all([
      // Get user's referral code
      findReferralCode(normalizedWallet),

      // Check if user was referred by someone
      getDb()
        .select({ referrerAddress: referrals.referrerAddress })
        .from(referrals)
        .where(eq(referrals.refereeAddress, normalizedWallet))
        .orderBy(asc(referrals.createdAt), asc(referrals.id))
        .limit(1),

      // Get recent users this wallet has referred
      getDb()
        .select({ refereeAddress: referrals.refereeAddress, createdAt: referrals.createdAt })
        .from(referrals)
        .where(eq(referrals.referrerAddress, normalizedWallet))
        .orderBy(desc(referrals.createdAt))
        .limit(10),

      // Get total count
      getDb()
        .select({ count: count() })
        .from(referrals)
        .where(eq(referrals.referrerAddress, normalizedWallet)),
    ]);

    const code = codeResult?.code ?? null;
    const referredBy = referredByResult[0]?.referrerAddress ?? null;
    const totalReferrals = countResult[0]?.count ?? 0;

    const recentReferrals: ReferralInfo[] = referralsResult.map(r => ({
      refereeAddress: r.refereeAddress,
      createdAt: r.createdAt,
    }));

    const response: ReferralStatsResponse = {
      code,
      totalReferrals,
      referredBy,
      recentReferrals,
    };

    return Response.json(response, { status: 200 });
  } catch (error) {
    console.error("Error fetching referral stats:", error);
    return Response.json({ error: "Failed to fetch referral stats" }, { status: 500 });
  }
}
