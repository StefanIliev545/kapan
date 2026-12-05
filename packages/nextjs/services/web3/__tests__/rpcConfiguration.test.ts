// @vitest-environment node
import { mainnet as starknet } from "@starknet-react/chains";
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

it("selects public chain RPCs for interactive reads when only a server-side key exists", async () => {
  vi.stubEnv("ALCHEMY_API_KEY", "private-fixture");
  vi.stubEnv("NEXT_PUBLIC_ALCHEMY_API_KEY", "");
  const { default: config } = await import("~~/scaffold.config");
  const { getAlchemyHttpUrl } = await import("~~/utils/scaffold-eth/networks");
  const { default: provider } = await import("../provider");
  expect(config.alchemyApiKey).toBe("");
  expect(getAlchemyHttpUrl(1)).toBeUndefined();
  expect(config.targetEVMNetworks[0].rpcUrls.default.http[0]).toMatch(/^https:/);
  expect(starknet.rpcUrls.public.http).toContain(provider(starknet)?.channel.nodeUrl);
});

it("honors a configured browser key independently of the server key", async () => {
  vi.stubEnv("ALCHEMY_API_KEY", "private-fixture");
  vi.stubEnv("NEXT_PUBLIC_ALCHEMY_API_KEY", "browser-fixture");
  const { getAlchemyHttpUrl } = await import("~~/utils/scaffold-eth/networks");
  const { default: provider } = await import("../provider");
  expect(getAlchemyHttpUrl(1)).toBe("https://eth-mainnet.g.alchemy.com/v2/browser-fixture");
  expect(provider(starknet)?.channel.nodeUrl).toContain("/v2/browser-fixture");
});
