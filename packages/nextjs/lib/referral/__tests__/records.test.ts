import { referralCodes, referrals } from "../../db/schema";
import { getOrCreateReferralCode, registerReferral } from "../records";
import { type SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, expect, it, vi } from "vitest";
import { GET, POST } from "~~/app/api/referral/code/route";
import { generateReferralCode } from "~~/utils/referral";

const transaction = vi.hoisted(() => vi.fn());
vi.mock("../../db", async () => ({ ...(await import("../../db/schema")), getDb: () => ({ transaction, select }) }));
vi.mock("~~/utils/referral", async importOriginal => ({
  ...(await importOriginal<typeof import("~~/utils/referral")>()),
  generateReferralCode: vi.fn(),
}));

const wallet = "0x000000000000000000000000000000000000abcd";
const referrer = "0x0000000000000000000000000000000000001234";
const firstCode = "KAP-AAAA-BBBB";
const secondCode = "KAP-CCCC-DDDD";
const timestamp = new Date("2025-01-01T00:00:00Z");
const codes = new Map<string, string>(); // code -> referrer's wallet
const associations = new Map<string, { referrerAddress: string; existingCode: string }>();
const lockQueue = new Map<string, Promise<void>>();
const dialect = new PgDialect();
const minted = vi.mocked(generateReferralCode);

function select(fields: Record<string, unknown>) {
  return {
    from: (table: typeof referrals | typeof referralCodes) => ({
      where: (where: SQL) => {
        const [key] = dialect.sqlToQuery(where).params as string[];
        const limit = async () => {
          if (table === referrals) return associations.get(key) ? [associations.get(key)] : [];
          if ("referrerAddress" in fields) return codes.has(key) ? [{ referrerAddress: codes.get(key) }] : [];
          const code = [...codes].find(([, owner]) => owner === key)?.[0];
          return code ? [{ code, createdAt: timestamp }] : [];
        };
        return { limit, orderBy: () => ({ limit }) };
      },
    }),
  };
}

type Values = {
  code: string;
  walletAddress: string;
  referrerAddress: string;
  refereeAddress: string;
  referralCode: string;
};
function insert(table: typeof referrals | typeof referralCodes) {
  return {
    values: (values: Values) => ({
      onConflictDoNothing: () => ({
        returning: () => {
          if (codes.has(values.code)) return [];
          codes.set(values.code, values.walletAddress);
          return [{ code: values.code, createdAt: timestamp }];
        },
      }),
      returning: () => {
        expect(table).toBe(referrals);
        expect(associations.has(values.refereeAddress)).toBe(false);
        associations.set(values.refereeAddress, {
          referrerAddress: values.referrerAddress,
          existingCode: values.referralCode,
        });
        return [{ createdAt: timestamp }];
      },
    }),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  minted.mockReset();
  associations.clear();
  codes.clear();
  lockQueue.clear();
  // Model transaction-scoped PostgreSQL locks, including the waiting transaction's fresh read
  // after the first transaction commits. Assert the real SQL and bind values emitted by Drizzle.
  transaction.mockImplementation(async (run, options) => {
    expect(options).toEqual({ isolationLevel: "read committed" });
    let unlock: (() => void) | undefined;
    const execute = async (statement: SQL) => {
      const query = dialect.sqlToQuery(statement);
      expect(query.sql).toBe("select pg_advisory_xact_lock(hashtextextended($1, 0))");
      const [key] = query.params as string[];
      expect(key).toMatch(/^kapan:referral:0x[0-9a-f]+$/);
      const previous = lockQueue.get(key);
      lockQueue.set(
        key,
        new Promise<void>(resolve => {
          unlock = resolve;
        }),
      );
      await previous;
    };
    try {
      return await run({ execute, select, insert });
    } finally {
      unlock?.();
    }
  });
});

it("serializes concurrent claims by wallet and preserves the first association on retry", async () => {
  codes.set(firstCode, referrer);
  codes.set(secondCode, "0x0000000000000000000000000000000000005678");
  const [created, concurrent] = await Promise.all([
    registerReferral(wallet, firstCode.toLowerCase()),
    registerReferral(wallet.toUpperCase(), secondCode),
  ]);
  expect(created).toEqual({ kind: "created", referrerAddress: referrer, createdAt: timestamp });
  expect(concurrent).toEqual({ kind: "existing", referrerAddress: referrer, existingCode: firstCode });
  expect(await registerReferral(wallet, firstCode)).toEqual(concurrent);
  expect(associations.size).toBe(1);
});

it("preserves a historical registration even when its code is no longer available", async () => {
  associations.set(wallet, { referrerAddress: referrer, existingCode: firstCode });
  expect(await registerReferral(wallet, secondCode)).toEqual({
    kind: "existing",
    referrerAddress: referrer,
    existingCode: firstCode,
  });
  expect(associations.size).toBe(1);
});

it("keeps unknown and self codes from creating an association", async () => {
  expect(await registerReferral(wallet, firstCode)).toEqual({ kind: "missing" });
  codes.set(firstCode, wallet.toUpperCase());
  expect(await registerReferral(wallet, firstCode)).toEqual({ kind: "self" });
  expect(associations.size).toBe(0);
});

it("mints one code for concurrent public requests and retries a code collision", async () => {
  codes.set(firstCode, referrer);
  minted.mockReturnValueOnce(firstCode).mockReturnValueOnce(secondCode);
  const results = await Promise.all([getOrCreateReferralCode(wallet), getOrCreateReferralCode(wallet)]);
  expect(results).toEqual([
    { code: secondCode, createdAt: timestamp, created: true },
    { code: secondCode, createdAt: timestamp, created: false },
  ]);
  expect(minted).toHaveBeenCalledTimes(2);
  expect(codes.get(firstCode)).toBe(referrer);
});

it("retains public reads for legacy wallet formats while validating new wallet input", async () => {
  const legacyWallet = "0x" + "a".repeat(62);
  codes.set(firstCode, legacyWallet);
  const response = await GET(new Request(`https://kapan.finance/api/referral/code?wallet=${legacyWallet}`));
  expect(await response.json()).toMatchObject({ code: firstCode });
  for (const body of [null, { wallet: 12 }, { wallet: "0x1234" }, { wallet: "0x" + "0".repeat(40) }]) {
    const invalid = await POST(
      new Request("https://kapan.finance/api/referral/code", { method: "POST", body: JSON.stringify(body) }),
    );
    expect(invalid.status).toBe(400);
  }
  expect(transaction).not.toHaveBeenCalled();
});
