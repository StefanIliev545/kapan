import { getDb, referralCodes, referrals } from "../db";
import { asc, eq, sql } from "drizzle-orm";
import { formatReferralCode, generateReferralCode, normalizeAddress } from "~~/utils/referral";

// A new wallet has no row to lock. Both writers take the same transaction-scoped
// lock before reading so concurrent requests can safely check and then insert.
function walletLock(wallet: string) {
  return sql`select pg_advisory_xact_lock(hashtextextended(${"kapan:referral:" + wallet}, 0))`;
}

export async function findReferralCode(wallet: string, db: Pick<ReturnType<typeof getDb>, "select"> = getDb()) {
  const [record] = await db
    .select({ code: referralCodes.code, createdAt: referralCodes.createdAt })
    .from(referralCodes)
    .where(eq(referralCodes.walletAddress, normalizeAddress(wallet)))
    .orderBy(asc(referralCodes.createdAt), asc(referralCodes.id))
    .limit(1);
  return record;
}

export async function getOrCreateReferralCode(wallet: string) {
  const normalizedWallet = normalizeAddress(wallet);
  return getDb().transaction(
    async tx => {
      await tx.execute(walletLock(normalizedWallet));
      const existing = await findReferralCode(normalizedWallet, tx);
      if (existing) return { ...existing, created: false };

      for (let attempt = 0; attempt < 5; attempt++) {
        const [record] = await tx
          .insert(referralCodes)
          .values({ walletAddress: normalizedWallet, code: generateReferralCode() })
          .onConflictDoNothing({ target: referralCodes.code })
          .returning({ code: referralCodes.code, createdAt: referralCodes.createdAt });
        if (record) return { ...record, created: true };
      }
      throw new Error("Could not allocate a unique referral code");
    },
    { isolationLevel: "read committed" },
  );
}

type RegistrationResult =
  | { kind: "created"; referrerAddress: string; createdAt: Date | null }
  | { kind: "existing"; referrerAddress: string; existingCode: string }
  | { kind: "missing" }
  | { kind: "self" };

export async function registerReferral(wallet: string, code: string): Promise<RegistrationResult> {
  const refereeAddress = normalizeAddress(wallet);
  const referralCode = formatReferralCode(code);
  return getDb().transaction(
    async (tx): Promise<RegistrationResult> => {
      await tx.execute(walletLock(refereeAddress));
      const [existing] = await tx
        .select({ referrerAddress: referrals.referrerAddress, existingCode: referrals.referralCode })
        .from(referrals)
        .where(eq(referrals.refereeAddress, refereeAddress))
        .orderBy(asc(referrals.createdAt), asc(referrals.id))
        .limit(1);
      if (existing) return { kind: "existing", ...existing };

      const [referrer] = await tx
        .select({ referrerAddress: referralCodes.walletAddress })
        .from(referralCodes)
        .where(eq(referralCodes.code, referralCode))
        .limit(1);
      if (!referrer) return { kind: "missing" };
      if (normalizeAddress(referrer.referrerAddress) === refereeAddress) return { kind: "self" };

      const [record] = await tx
        .insert(referrals)
        .values({ refereeAddress, referralCode, referrerAddress: referrer.referrerAddress })
        .returning({ createdAt: referrals.createdAt });
      return { kind: "created", ...referrer, createdAt: record.createdAt };
    },
    { isolationLevel: "read committed" },
  );
}
