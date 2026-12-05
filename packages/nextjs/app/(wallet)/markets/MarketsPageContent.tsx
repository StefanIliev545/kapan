"use client";

import { type ChangeEvent, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MarketsGrouped } from "~~/components/markets/MarketsGrouped";
import {
  DEFAULT_FILTERS,
  type MarketFilters,
  NETWORKS,
  readMarketFilters,
} from "~~/components/markets/marketDirectory";
import { TOKEN_CATEGORIES, TOKEN_CATEGORY_ORDER } from "~~/utils/tokenCategories";

function setFilters(patch: Partial<MarketFilters>) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(patch)) {
    if (!value || (key !== "q" && value === "all")) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  window.history.replaceState(null, "", url);
}

const loading = (
  <div className="space-y-2">
    <p role="status">Loading interactive markets…</p>
    <Link className="link" href="/rates" prefetch={false}>
      Browse rates by network
    </Link>
  </div>
);
const resetFilters = () => setFilters(DEFAULT_FILTERS);
const selectNetwork = (event: ChangeEvent<HTMLSelectElement>) =>
  setFilters({ network: event.currentTarget.value as MarketFilters["network"] });
const selectCategory = (event: ChangeEvent<HTMLSelectElement>) =>
  setFilters({ category: event.currentTarget.value as MarketFilters["category"] });

function MarketExplorer() {
  const params = useSearchParams();
  const { network, category, q } = readMarketFilters(params);
  const [input, setInput] = useState(q);
  useEffect(() => setInput(q), [q]);
  const search = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setInput(event.currentTarget.value);
    setFilters({ q: event.currentTarget.value });
  }, []);
  const deferredSearch = useDeferredValue(input);
  const filters = useMemo(() => ({ network, category, q: deferredSearch }), [network, category, deferredSearch]);
  return (
    <>
      <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
          Search markets
          <input
            type="search"
            value={input}
            onChange={search}
            placeholder="Asset, collateral, protocol or pool"
            className="input input-bordered w-full"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Network
          <select value={filters.network} className="select select-bordered" onChange={selectNetwork}>
            <option value="all">All networks</option>
            {Object.entries(NETWORKS).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Asset type
          <select value={filters.category} className="select select-bordered" onChange={selectCategory}>
            {TOKEN_CATEGORY_ORDER.map(id => (
              <option key={id} value={id}>
                {id === "all" ? "All assets" : id === "pt" ? "Principal tokens (PT)" : TOKEN_CATEGORIES[id].label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <MarketsGrouped filters={filters} reset={resetFilters} />
    </>
  );
}

export default function MarketsPageContent() {
  return (
    <div className="mx-auto min-h-screen w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Lending markets</h1>
        <p className="text-base-content/80">
          Compare what an asset earns when supplied and what it costs to borrow across protocols and networks.
        </p>
        <details className="max-w-2xl text-sm text-base-content/75">
          <summary className="cursor-pointer">How rates are compared</summary>
          <p className="mt-2">
            Rates are annual percentage yields (APY). For sources that quote APR, we estimate APY with daily
            compounding. Expand an asset to see each market, its collateral or vault, and any separately reported token
            yield. Vesu’s reported supply yield can include staking and incentive rewards. Rates change with market
            conditions.
          </p>
        </details>
      </header>
      <Suspense fallback={loading}>
        <MarketExplorer />
      </Suspense>
    </div>
  );
}
