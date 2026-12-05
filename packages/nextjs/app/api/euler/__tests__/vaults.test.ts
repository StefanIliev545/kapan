// @vitest-environment node
import { NextRequest } from "next/server";
import { GET } from "../[chainId]/vaults/route";
import { type Address, encodeAbiParameters } from "viem";
import { afterEach, expect, it, vi } from "vitest";

const address = (n: number) => ("0x" + n.toString(16).padStart(40, "0")) as Address;
const encoded = (addresses: Address[]) => encodeAbiParameters([{ type: "address[]" }], [addresses]);
const [a, b, c, d] = [1, 2, 3, 4].map(address);
const ctx = { params: Promise.resolve({ chainId: "42161" }) };
const req = () => new NextRequest("https://test.local/");
const known = { [a]: { type: "evk" }, [b]: { type: "evk" }, [d]: { type: "earn" }, countryCode: "US" };
const vaults = [a, b].map((id, i) => ({
  chainId: 42161,
  address: id,
  asset: { address: c, symbol: "USDC", decimals: 6 },
  symbol: "eUSDC",
  totalAssets: "123456789",
  totalBorrows: "12345000",
  borrowCap: i ? (2n ** 256n - 1n).toString() : "20000000",
  supplyApy: 2,
  borrowApy: null,
  collaterals: [c, d].map(address => ({
    collateral: address,
    asset: c,
    collateralSymbol: "eUSDC",
    assetSymbol: "USDC",
    assetDecimals: 6,
    borrowLTV: "8000",
  })),
}));
function upstream(curation: () => Response) {
  return vi.fn(async (url, init) => {
    if (String(url).includes("/api/public/metadata")) return curation();
    const body = JSON.parse(init.body);
    if (String(url).includes("/evk/vaults/batch"))
      return Response.json({ data: vaults.filter(v => body.addresses.includes(v.address)) });
    return Response.json([
      { id: body[1].id, result: encoded([d]) },
      { id: body[0].id, result: encoded([c]) },
    ]);
  });
}
afterEach(() => vi.unstubAllGlobals());
it("associates unordered onchain collateral replies and converts V3 raw amounts, percent APYs and caps", async () => {
  vi.stubGlobal(
    "fetch",
    upstream(() => Response.json(known)),
  );
  const data = await (await GET(req(), ctx)).json();
  expect(data.vaults.map((v: any) => [v.id, v.collaterals[0].vaultAddress])).toEqual([
    [a, c],
    [b, d],
  ]);
  expect(data.vaults[0]).toMatchObject({
    totalSupply: "123.456789",
    totalBorrows: "12.345",
    availableBorrowCapacity: "7.655",
    borrowCap: "20",
    supplyApy: 0.02,
    borrowApy: 0,
    unreportedRates: ["borrow"],
  });
  expect(data.vaults[1].borrowCap).toBeNull();
});
it("keeps an empty known EVK set empty, excluding retired and non-EVK vaults", async () => {
  vi.stubGlobal(
    "fetch",
    upstream(() => Response.json({ [a]: { type: "evk", deprecated: true }, [b]: { type: "earn" } })),
  );
  expect(await (await GET(req(), ctx)).json()).toEqual({ vaults: [] });
});
it.each([() => new Response(null, { status: 503 }), () => Response.json({ stale: "unknown" })])(
  "returns upstream failure when known-vault metadata cannot be read",
  async respond => {
    vi.stubGlobal("fetch", upstream(respond));
    expect((await GET(req(), ctx)).status).toBe(502);
  },
);
it("uses the explicitly requested unverified directory and never treats a missing batch row as zero assets", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ data: [{ chainId: 42161, address: a }] }))
    .mockResolvedValueOnce(Response.json({ data: [], meta: { notFound: [a] } }));
  vi.stubGlobal("fetch", fetcher);
  const response = await GET(new NextRequest("https://test.local/?includeUnverified=true&first=3&skip=5"), ctx);
  expect(String(fetcher.mock.calls[0][0])).toContain("offset=5");
  expect(JSON.parse(fetcher.mock.calls[1][1].body).addresses).toEqual([a]);
  expect(response.status).toBe(502);
});
