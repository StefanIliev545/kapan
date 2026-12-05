import { redactAnalyticsUrl, track } from "../analytics";
import { rememberCampaign } from "../campaign";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveAppUrl } from "~~/hooks/common/useAppUrl";

const { sendEvent } = vi.hoisted(() => ({ sendEvent: vi.fn() }));
vi.mock("@vercel/analytics", () => ({ track: sendEvent }));

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe("analytics boundary", () => {
  const wallet = "0x" + "ab".repeat(20);
  const transaction = "0x" + "cd".repeat(32);

  it("only sends bounded product dimensions to the analytics SDK", () => {
    track("token_action_tx_complete", {
      network: "evm",
      chainId: 8453,
      isMax: true,
      action: "Repay",
      status: "success",
      address: wallet,
      error: "RPC error " + wallet,
      amount: "123.45",
      batchId: transaction,
      tokenAddress: wallet,
      txHash: transaction,
      market: wallet,
      protocol: wallet,
      connector: wallet,
    });
    expect(sendEvent).toHaveBeenCalledWith("token_action_tx_complete", {
      network: "evm",
      chainId: 8453,
      isMax: true,
      action: "Repay",
      status: "success",
      connector: "other",
    });
  });

  it.each([
    [`/orders/${transaction}?owner=${wallet}&ref=KAP-ABCD-2345#secret`, "/orders/detail"],
    [`https://app.kapan.finance/tx/${transaction}`, "https://app.kapan.finance/tx/detail"],
    [
      `/rates/base/usdc?utm_source=discord&utm_campaign=base-usdc&address=${wallet}`,
      "/rates/base/asset?utm_source=discord&utm_campaign=base-usdc",
    ],
    [`/private/${wallet}?utm_source=${wallet}`, "/other"],
    ["/blog/understanding-interest-rate-differences", "/blog/article"],
  ])("redacts URL %s for analytics and performance measurements", (url, expected) => {
    expect(redactAnalyticsUrl({ type: "event", url })).toEqual({ type: "event", url: expected });
  });

  it("also redacts the provider's optional diagnostic route", () => {
    expect(redactAnalyticsUrl({ type: "vital", url: "/orders", route: `/orders/${transaction}` })?.route).toBe(
      "/orders/detail",
    );
    expect(redactAnalyticsUrl({ url: "javascript:alert(1)" })).toBeNull();
  });

  it("attributes a tagged visit across views and app hosts without leaking unrelated parameters", () => {
    rememberCampaign(`?utm_source=telegram&utm_medium=community&utm_campaign=starknet-pools&address=${wallet}`);
    track("Explore markets", { button: "Landing Hero" });
    expect(sendEvent).toHaveBeenCalledWith("Explore markets", {
      button: "Landing Hero",
      utm_source: "telegram",
      utm_medium: "community",
      utm_campaign: "starknet-pools",
    });
    const destination = new URL(resolveAppUrl(new URL(`https://kapan.finance/?ref=KAP-ABCD-2345&address=${wallet}`)));
    expect(destination.origin).toBe("https://app.kapan.finance");
    expect(Object.fromEntries(destination.searchParams)).toEqual({
      utm_source: "telegram",
      utm_medium: "community",
      utm_campaign: "starknet-pools",
      ref: "KAP-ABCD-2345",
    });
  });

  it("drops user-supplied values disguised as campaign tags", () => {
    rememberCampaign(`?utm_source=${wallet}&utm_campaign=user-12345`);
    track("To App conversion", { button: wallet, chainId: 999999999, isMax: "sensitive" });
    expect(sendEvent).toHaveBeenCalledWith("To App conversion", {});
  });
});
