// @vitest-environment node
import { POST } from "../route";
import {
  type Address,
  hashMessage,
  parseSignature,
  serializeCompactSignature,
  signatureToCompactSignature,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { registerReferral } from "~~/lib/referral/records";
import { buildReferralMessage } from "~~/utils/referralConsent";

const rpc = vi.hoisted(() => ({ getBlockNumber: vi.fn(), getCode: vi.fn(), readContract: vi.fn() }));
vi.mock("viem", async importOriginal => ({
  ...(await importOriginal<typeof import("viem")>()),
  createPublicClient: () => rpc,
}));
vi.mock("~~/lib/referral/records", () => ({ registerReferral: vi.fn() }));

const account = privateKeyToAccount(`0x${"17".repeat(32)}`);
const now = Date.parse("2026-01-01T10:00:00Z");
const registration = {
  refereeWallet: account.address,
  referralCode: "KAP-ABCD-EFGH",
  chainId: 8453,
  expiresAt: Math.floor(now / 1000) + 300,
};
const persist = vi.mocked(registerReferral);
const differentWallet = `0x${"23".repeat(20)}` as Address;

const submit = (body: unknown) =>
  POST(
    new Request("https://kapan.finance/api/referral/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
const message = (fields: typeof registration) =>
  buildReferralMessage({
    wallet: fields.refereeWallet,
    code: fields.referralCode,
    chainId: fields.chainId,
    expiresAt: fields.expiresAt,
  });
const signed = async () => ({
  ...registration,
  signature: await account.signMessage({ message: message(registration) }),
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(now);
  vi.resetAllMocks();
  persist.mockResolvedValue({ kind: "created", referrerAddress: differentWallet, createdAt: new Date(now) });
});
afterEach(() => vi.useRealTimers());

it("requires a complete actionable authorization and an allowed network", async () => {
  for (const body of [
    null,
    registration,
    { ...(await signed()), chainId: 31337 },
    { ...(await signed()), refereeWallet: "invalid" },
  ]) {
    expect((await submit(body)).status).toBe(400);
  }
  expect(persist).not.toHaveBeenCalled();
});

it("accepts EIP-191 wallet consent in conventional and compact format without RPC", async () => {
  const request = await signed();
  for (const signature of [
    request.signature,
    serializeCompactSignature(signatureToCompactSignature(parseSignature(request.signature))),
  ]) {
    expect((await submit({ ...request, signature })).status).toBe(201);
  }
  expect(persist).toHaveBeenCalledWith(account.address.toLowerCase(), registration.referralCode);
  expect(rpc.getBlockNumber).not.toHaveBeenCalled();
});

it("binds the wallet, service action, code, signing chain and expiration", async () => {
  const request = await signed();
  for (const change of [
    { refereeWallet: differentWallet },
    { referralCode: "KAP-ABCD-ABCD" },
    { chainId: 10 },
    { expiresAt: request.expiresAt + 1 },
    { signature: await account.signMessage({ message: "Another service" }) },
  ]) {
    expect((await submit({ ...request, ...change })).status).toBe(401);
  }
  expect(persist).not.toHaveBeenCalled();
});

it("rejects expired or excessively future-dated proof before wallet or database calls", async () => {
  for (const expiresAt of [now / 1000, now / 1000 + 601]) {
    const claim = { ...registration, expiresAt };
    const signature = await account.signMessage({ message: message(claim) });
    expect((await submit({ ...claim, signature })).status).toBe(401);
  }
  expect(rpc.getBlockNumber).not.toHaveBeenCalled();
  expect(persist).not.toHaveBeenCalled();
});

it("checks deployed mainnet wallet code and its ERC-1271 result at the same block", async () => {
  const claim = { ...registration, chainId: 1, refereeWallet: differentWallet, signature: "0xaabb" };
  rpc.getBlockNumber.mockResolvedValue(17n);
  rpc.getCode.mockResolvedValueOnce(undefined).mockResolvedValue("0x6000");
  rpc.readContract.mockResolvedValueOnce("0xffffffff").mockResolvedValueOnce("0x1626ba7e");
  expect((await submit(claim)).status).toBe(401);
  expect(rpc.readContract).not.toHaveBeenCalled();
  expect((await submit(claim)).status).toBe(401);
  expect((await submit(claim)).status).toBe(201);
  expect(rpc.getCode).toHaveBeenCalledWith({ address: differentWallet, blockNumber: 17n });
  expect(rpc.readContract).toHaveBeenCalledWith(
    expect.objectContaining({
      address: differentWallet,
      functionName: "isValidSignature",
      args: [hashMessage(message(claim)), "0xaabb"],
      blockNumber: 17n,
    }),
  );
  expect(persist).toHaveBeenCalledTimes(1);
});

it("fails closed when the smart-wallet authority network is unavailable", async () => {
  rpc.getBlockNumber.mockRejectedValue(new Error("provider unavailable"));
  const response = await submit({ ...registration, refereeWallet: differentWallet, chainId: 1, signature: "0xaabb" });
  expect(response.status).toBe(503);
  expect(persist).not.toHaveBeenCalled();
});

it("returns the same association on retry and preserves conflicting prior registrations", async () => {
  const request = await signed();
  persist.mockResolvedValueOnce({
    kind: "existing",
    referrerAddress: differentWallet,
    existingCode: registration.referralCode,
  });
  const replay = await submit(request);
  expect(replay.status).toBe(200);
  expect(await replay.json()).toMatchObject({ registered: false, existingCode: registration.referralCode });
  persist.mockResolvedValueOnce({ kind: "existing", referrerAddress: differentWallet, existingCode: "KAP-ABCD-ABCD" });
  expect((await submit(request)).status).toBe(409);
  persist.mockResolvedValueOnce({ kind: "self" });
  expect((await submit(request)).status).toBe(400);
  persist.mockResolvedValueOnce({ kind: "missing" });
  expect((await submit(request)).status).toBe(404);
});
