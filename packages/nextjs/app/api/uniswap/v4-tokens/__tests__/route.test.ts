// @vitest-environment node
import { NextRequest } from "next/server";
import { GET } from "../route";
import { afterEach, expect, it, vi } from "vitest";
import { GET as holdings } from "~~/app/api/wallet/holdings/route";

const owner = `0x${"a".repeat(40)}`;
const request = () => new NextRequest(`https://example.test/api?chainId=1&owner=${owner}`);
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("reports V4 and wallet token discovery as unavailable without making keyless Alchemy requests", async () => {
  vi.stubEnv("ALCHEMY_API_KEY", "");
  vi.stubEnv("NEXT_PUBLIC_ALCHEMY_API_KEY", "");
  const upstream = vi.fn();
  vi.stubGlobal("fetch", upstream);
  const response = await GET(request());
  expect(response.status).toBe(503);
  const scan = await (await holdings(request())).json();
  expect(scan).toMatchObject({ enumerationComplete: false, issues: [{ kind: "enumeration", code: "unavailable" }] });
  expect(upstream).not.toHaveBeenCalled();
});

it.each([
  ["private-fixture", "private-fixture"],
  ["", "browser-fixture"],
])("enumerates owned V4 token IDs with the available server credential", async (privateKey, expected) => {
  vi.stubEnv("ALCHEMY_API_KEY", privateKey);
  vi.stubEnv("NEXT_PUBLIC_ALCHEMY_API_KEY", "browser-fixture");
  const upstream = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ownedNfts: [{ tokenId: "0x10" }], pageKey: "next" }))
    .mockResolvedValueOnce(Response.json({ ownedNfts: [{ tokenId: "17" }] }));
  vi.stubGlobal("fetch", upstream);
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ tokenIds: ["16", "17"] });
  expect(upstream.mock.calls[0][0].pathname).toContain(`/nft/v3/${expected}/`);
  expect(upstream.mock.calls[1][0].searchParams.get("pageKey")).toBe("next");
});
