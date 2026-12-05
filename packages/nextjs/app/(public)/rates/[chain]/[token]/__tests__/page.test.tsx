// @vitest-environment node
import Guide from "../../../../info/InfoPageContent";
import RatesDirectory from "../../../page";
import ChainRates from "../../page";
import TokenRates, { generateMetadata, generateStaticParams } from "../page";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { getChainRateSnapshot } from "~~/utils/server/protocolRates.server";

type PublicLink = { children: ReactNode; href: string; prefetch?: boolean };
const linkProps = vi.hoisted((): PublicLink[] => []);
vi.mock("next/link", () => ({
  default: (props: PublicLink) => {
    linkProps.push(props);
    return <a href={props.href}>{props.children}</a>;
  },
}));
vi.mock("~~/utils/server/protocolRates.server", () => ({ getChainRateSnapshot: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
const params = (chain: string, token: string) => ({ params: Promise.resolve({ chain, token }) });

beforeEach(() => {
  vi.resetAllMocks();
  linkProps.length = 0;
});

it("validates paths before requesting market data and generates no RPC-dependent pages during build", async () => {
  expect(generateStaticParams()).toEqual([]);
  await expect(generateMetadata(params("constructor", "eth"))).rejects.toThrow("404");
  await expect(generateMetadata(params("base", "ETH"))).rejects.toThrow("404");
  expect(getChainRateSnapshot).not.toHaveBeenCalled();
});

it("only returns a missing-market 404 after a complete read", async () => {
  const read = vi.mocked(getChainRateSnapshot);
  read.mockResolvedValueOnce({ rows: [], complete: true, fetchedAt: "2026-01-01T00:00:00Z" });
  await expect(generateMetadata(params("base", "eth"))).rejects.toThrow("404");
  read.mockResolvedValueOnce({ rows: [], complete: false, fetchedAt: "2026-01-01T00:00:00Z" });
  expect(await generateMetadata(params("base", "eth"))).toMatchObject({
    robots: { index: false },
    alternates: { canonical: "/rates/base/eth" },
    openGraph: { url: "/rates/base/eth" },
  });
});

it("waits for navigation before fetching wallet routes from the guide and public rates pages", async () => {
  vi.mocked(getChainRateSnapshot).mockResolvedValue({ rows: [], complete: false, fetchedAt: "2026-01-01T00:00:00Z" });
  const base = params("base", "usdc");
  renderToStaticMarkup(<><Guide /><RatesDirectory />{await ChainRates(base)}{await TokenRates(base)}</>);

  const walletLinks = linkProps.filter(({ href }) => /^\/(?:markets|orders|app)\b/.test(href));
  expect(walletLinks.map(({ href }) => href).sort()).toEqual([
    "/markets",
    "/markets",
    "/markets?network=base",
    "/markets?network=base&q=USDC",
    "/orders",
  ]);
  expect(walletLinks.every(({ prefetch }) => prefetch === false)).toBe(true);
});
