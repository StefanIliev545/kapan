"use client";

import { type ChangeEvent, type MouseEvent, type SyntheticEvent, useCallback, useMemo, useState } from "react";
import Image from "next/image";
import { PharosGradeBadge } from "../common/PharosGradeBadge";
import { TokenSymbolDisplay } from "../common/TokenSymbolDisplay";
import styles from "./MarketTable.module.css";
import {
  type Market,
  type MarketFilters,
  type MarketGroup,
  NETWORKS,
  PROTOCOLS,
  compareValues,
  groupMarkets,
} from "./marketDirectory";
import { useMarketDirectory } from "./useMarketDirectory";
import { ChevronDown, ExternalLink } from "lucide-react";
import { tokenNameToLogo } from "~~/contracts/externalContracts";
import { track } from "~~/utils/analytics";

const percent = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});
const PAGE_SIZE = 25;
const reload = () => window.location.reload();
const formatRate = (rate: number | null | undefined) =>
  typeof rate === "number" && Number.isFinite(rate) ? `${percent.format(rate)}%` : "—";

const METRICS = {
  supply: "Supply APY",
  borrow: "Borrow APY",
  utilization: "Utilization",
  suppliedUsd: "Supplied (USD)",
} as const;
type Metric = keyof typeof METRICS;
const metrics = Object.keys(METRICS) as Metric[];
const sortChoices = metrics.flatMap(by =>
  [true, false].map(descending => ({
    by,
    descending,
    value: `${by}-${descending ? "desc" : "asc"}`,
    label: `${METRICS[by]} · ${descending ? "highest" : "lowest"} first`,
  })),
);

function MetricCell({ metric, value }: { metric: Metric; value: number | null | undefined }) {
  const reported = typeof value === "number" && Number.isFinite(value);
  const optional = metric === "utilization" || metric === "suppliedUsd";
  const formatted = metric === "suppliedUsd" && reported ? dollars.format(value) : formatRate(value);
  return (
    <td
      role="cell"
      aria-label={`${METRICS[metric]} ${reported ? formatted : "Unavailable"}`}
      className={`p-3 text-right ${optional && !reported ? styles.missingDetail : ""}`}
    >
      <span className={`${styles.metricLabel} text-base-content/75`}>{METRICS[metric]}</span>
      <span className="font-mono tabular-nums">{formatted}</span>
    </td>
  );
}

function MarketTable({ markets, initialSort }: { markets: Market[]; initialSort: "supply" | "borrow" }) {
  const [sort, setSort] = useState<{ by: Metric; descending: boolean }>({
    by: initialSort,
    descending: initialSort === "supply",
  });
  const [limit, setLimit] = useState(PAGE_SIZE);
  const showMore = useCallback(() => setLimit(count => count + PAGE_SIZE), []);
  const sortByMetric = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    const by = event.currentTarget.value as Metric;
    setSort(prev => ({ by, descending: prev.by === by ? !prev.descending : by !== "borrow" }));
  }, []);
  const chooseOrder = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    const next = sortChoices.find(choice => choice.value === event.currentTarget.value);
    if (next) setSort({ by: next.by, descending: next.descending });
  }, []);
  const rows = useMemo(
    () =>
      [...markets].sort((a, b) => compareValues(a[sort.by], b[sort.by], sort.descending) || a.id.localeCompare(b.id)),
    [markets, sort],
  );

  return (
    <div className={`${styles.container} border-x border-b border-base-content/10 bg-base-100`}>
      {markets.length > 1 && (
        <label className={styles.mobileOrder}>
          Sort markets
          <select
            className="select select-bordered select-sm min-w-0 max-w-full"
            onChange={chooseOrder}
            value={`${sort.by}-${sort.descending ? "desc" : "asc"}`}
          >
            {sortChoices.map(choice => (
              <option key={choice.value} value={choice.value}>
                {choice.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <table role="table" className={`${styles.table} text-left text-sm`}>
        <caption className="sr-only">Markets for {markets[0].symbol}</caption>
        <thead role="rowgroup" className={`${styles.header} bg-base-200 text-xs`}>
          <tr>
            <th scope="col" className="px-4 py-3">
              Market
            </th>
            <th scope="col" className="p-3">
              Network
            </th>
            {metrics.map(by => (
              <th
                scope="col"
                className="px-3 text-right"
                key={by}
                aria-sort={sort.by === by ? (sort.descending ? "descending" : "ascending") : undefined}
              >
                <button
                  type="button"
                  className="whitespace-nowrap py-3 hover:underline"
                  value={by}
                  onClick={sortByMetric}
                >
                  {METRICS[by]} {sort.by === by && <span aria-hidden="true">{sort.descending ? "↓" : "↑"}</span>}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className={styles.body}>
          {rows.slice(0, limit).map(row => {
            const name = `${PROTOCOLS[row.protocol]}${row.pool ? ` · ${row.pool}` : ""}`;
            return (
              <tr key={row.id} role="row" className={`${styles.row} border-t border-base-content/10`}>
                <th scope="row" role="rowheader" className={`${styles.venue} max-w-64 px-4 py-3 text-left font-medium`}>
                  {row.url ? (
                    <a
                      href={row.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {name}
                      <ExternalLink aria-hidden="true" className="ml-1 inline size-3" />
                    </a>
                  ) : (
                    name
                  )}
                  <span className={`${styles.mobileNetwork} text-base-content/75`}> {NETWORKS[row.network]}</span>
                  {row.collateral && (
                    <span className="block text-xs font-normal text-base-content/75">{row.collateral} collateral</span>
                  )}
                  {row.assetYield && (
                    <span className="block text-xs font-normal text-base-content/75">
                      {row.assetYield.symbol} {row.assetYield.source} · {formatRate(row.assetYield.apy)}
                    </span>
                  )}
                </th>
                <td role="cell" className={`${styles.network} p-3`}>
                  {NETWORKS[row.network]}
                </td>
                {metrics.map(metric => (
                  <MetricCell key={metric} metric={metric} value={row[metric]} />
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length > limit && (
        <button type="button" className="btn btn-ghost btn-sm m-2" onClick={showMore}>
          Show more markets ({limit} of {rows.length})
        </button>
      )}
    </div>
  );
}

function BestRate({ market, kind }: { market: Market | null; kind: "supply" | "borrow" }) {
  return (
    <div className="min-w-0">
      <span className="block text-xs text-base-content/75">
        {kind === "supply" ? "Highest supply" : "Lowest borrow"}
      </span>
      <span className={`block font-mono text-lg font-bold tabular-nums ${kind === "supply" ? "text-success" : ""}`}>
        {formatRate(market?.[kind])}
      </span>
      {market && (
        <span className="block break-words text-xs text-base-content/75">
          {PROTOCOLS[market.protocol]} · {NETWORKS[market.network]}
        </span>
      )}
    </div>
  );
}

function AssetMarkets({
  group,
  sort,
  network,
}: {
  group: MarketGroup;
  sort: "supply" | "borrow";
  network: MarketFilters["network"];
}) {
  const [expanded, setExpanded] = useState(false);
  const logo = tokenNameToLogo(group.symbol.toLowerCase());
  const toggle = useCallback(
    (event: SyntheticEvent<HTMLDetailsElement>) => {
      if (event.target !== event.currentTarget) return;
      const open = event.currentTarget.open;
      setExpanded(open);
      if (open) track("Market explored", { network });
    },
    [network],
  );
  return (
    <details className="group" onToggle={toggle}>
      <summary className="grid cursor-pointer list-none grid-cols-[1fr_auto] items-center gap-3 border border-base-content/10 bg-base-200/50 p-4 hover:bg-base-200 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
        <div className="flex min-w-0 items-center gap-3">
          <Image
            src={typeof logo === "string" ? logo : "/logos/token.svg"}
            alt=""
            width={32}
            height={32}
            className="size-8 shrink-0 object-contain"
          />
          <div className="min-w-0">
            <TokenSymbolDisplay symbol={group.symbol} size="base" className="break-all" />
            <span className="block text-xs text-base-content/75">
              {group.markets.length} {group.markets.length === 1 ? "market" : "markets"}
            </span>
          </div>
          <PharosGradeBadge symbol={group.symbol} />
        </div>
        <div className="col-span-2 row-start-2 grid grid-cols-2 gap-3 sm:col-span-1 sm:col-start-2 sm:row-start-1">
          <BestRate market={group.supply} kind="supply" />
          <BestRate market={group.borrow} kind="borrow" />
        </div>
        <ChevronDown
          aria-hidden="true"
          className="col-start-2 row-start-1 size-4 transition-transform group-open:rotate-180 sm:col-start-3"
        />
      </summary>
      {expanded && <MarketTable markets={group.markets} initialSort={sort} />}
    </details>
  );
}

export function MarketsGrouped({ filters, reset }: { filters: MarketFilters; reset: () => void }) {
  const { markets, error, loading } = useMarketDirectory(filters.network);
  const [sort, setSort] = useState<"supply" | "borrow">("supply");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const showMore = useCallback(() => setLimit(count => count + PAGE_SIZE), []);
  const sortGroups = useCallback((event: ChangeEvent<HTMLSelectElement>) => {
    setSort(event.currentTarget.value === "supply" ? "supply" : "borrow");
  }, []);
  const groups = useMemo(() => groupMarkets(markets, filters, sort), [markets, filters, sort]);
  const hasFilters = !!filters.q || filters.network !== "all" || filters.category !== "all";

  return (
    <section aria-label="Market results" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span role="status" className="text-sm text-base-content/75">
          {groups.length > 0 ? `${groups.length} ${groups.length === 1 ? "asset" : "assets"}` : ""}
          {groups.length > 0 && loading ? " · " : ""}
          {loading && "Loading rates…"}
        </span>
        <label className="flex items-center gap-2 text-sm">
          Sort by
          <select className="select select-bordered select-sm" value={sort} onChange={sortGroups}>
            <option value="supply">Highest supply APY</option>
            <option value="borrow">Lowest borrow APY</option>
          </select>
        </label>
      </div>

      {error && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 border border-warning/40 bg-base-200 px-4 py-3 text-sm"
        >
          Some rate sources are unavailable. Results may be incomplete.
          <button type="button" onClick={reload} className="link">
            Retry
          </button>
        </div>
      )}
      {groups.length > 0 ? (
        <div className="space-y-2">
          {groups.slice(0, limit).map(group => (
            <AssetMarkets key={group.symbol} group={group} sort={sort} network={filters.network} />
          ))}
          {groups.length > limit && (
            <button type="button" className="btn btn-outline btn-sm mt-4" onClick={showMore}>
              Show more assets ({limit} of {groups.length})
            </button>
          )}
        </div>
      ) : loading ? (
        <div aria-hidden="true" className="space-y-2">
          {[1, 2, 3].map(i => (
            <div key={i} className="h-20 bg-base-200 motion-safe:animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-3 border border-dashed border-base-content/15 p-8 text-center">
          <p>
            {error
              ? "No rates are available for this selection."
              : hasFilters
                ? "No markets match these filters."
                : "No markets have reported rates."}
          </p>
          {hasFilters && (
            <button type="button" className="btn btn-outline btn-sm" onClick={reset}>
              Clear filters
            </button>
          )}
        </div>
      )}
    </section>
  );
}
