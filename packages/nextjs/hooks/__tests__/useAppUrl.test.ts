// @vitest-environment node
import { createElement } from "react";
import { resolveAppUrl, useAppUrl } from "../common/useAppUrl";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

describe("resolveAppUrl", () => {
  it.each(["https://kapan.finance", "https://www.kapan.finance", "http://kapan.finance"])(
    "opens the HTTPS production app from %s",
    origin => {
      expect(resolveAppUrl(new URL(origin))).toBe("https://app.kapan.finance");
    },
  );

  it("forwards the valid URL referral across hosts without forwarding unrelated parameters", () => {
    const url = new URL("https://kapan.finance/?ref=kap-abcd-2345&address=private");
    expect(resolveAppUrl(url, "KAP-DEFG-6789")).toBe("https://app.kapan.finance?ref=KAP-ABCD-2345");
  });

  it("uses a valid saved referral when the URL has none or has an invalid value", () => {
    expect(resolveAppUrl(new URL("http://localhost:3000/?ref=invalid"), "KAP-DEFG-6789")).toBe(
      "/app?ref=KAP-DEFG-6789",
    );
    expect(resolveAppUrl(new URL("https://kapan.finance/"), "bad")).toBe("https://app.kapan.finance");
  });

  it("keeps the existing production app origin", () => {
    expect(resolveAppUrl(new URL("https://app.kapan.finance/markets"))).toBe("https://app.kapan.finance");
  });

  it.each([
    "https://kapan-git-landing-team.vercel.app",
    "https://app.kapan-preview.vercel.app",
    "http://localhost",
    "http://localhost:3000",
    "http://localhost:4173",
    "http://app.localhost:3000",
    "http://127.0.0.1",
    "http://127.0.0.1:4173",
  ])("keeps %s on the current deployment", origin => {
    const location = new URL(origin);
    const appUrl = resolveAppUrl(location);

    expect(appUrl).toBe("/app");
    expect(new URL(appUrl, location).href).toBe(`${location.origin}/app`);
  });
});

describe("useAppUrl", () => {
  it("renders a working relative app link without a browser", () => {
    const AppLink = () => createElement("a", { href: useAppUrl() }, "Launch app");

    expect(typeof window).toBe("undefined");
    expect(renderToString(createElement(AppLink))).toBe('<a href="/app">Launch app</a>');
  });
});
