"use client";

import { type ChangeEvent, useCallback, useMemo, useState } from "react";
import Image from "next/image";
import { useConnectModal } from "@rainbow-me/rainbowkit";
import { ChevronDownIcon, ShieldCheckIcon } from "@heroicons/react/24/outline";
import { RateLine } from "~~/components/app-ui/RateLine";
import { tokenNameToLogo } from "~~/contracts/externalContracts";
import { useChainRates } from "~~/hooks/useChainRates";
import type { RatePoint } from "~~/utils/rateLine";
import type { RatesProtocol } from "~~/utils/server/protocolRates.server";
import { canonicalizeTokenName } from "~~/utils/tokenSymbols";

/**
 * Positions page before a wallet connects (docs/redesign/screens/positions-no-wallet.html):
 * "Same loan. Four different prices." with a small calculator on real rates.
 *
 * Every number comes from GET /api/rates/[chainId]. When the rates are not available (loading,
 * failed, or a chain the server can't read) the calculator is left out and no number is shown
 * (HANDOFF.md, rule 2: never fall back to a default).
 *
 * TODO, still missing from the screen:
 *  - Morpho and Euler on the line (see app/api/rates/[chainId]/route.ts)
 *  - "Cheapest to borrow, any network" / "Best places to supply, any network" lists
 *  - "Protocols on <network>" cards
 */

const PROTOCOLS: Record<RatesProtocol, { name: string; icon: string }> = {
  aave: { name: "Aave", icon: "/logos/aave.svg" },
  spark: { name: "Spark", icon: "/logos/spark.svg" },
  compound: { name: "Compound", icon: "/logos/compound.svg" },
  venus: { name: "Venus", icon: "/logos/venus.svg" },
};

/** Tokens offered first in the picker, when the network has them */
const PREFERRED_TOKENS = ["USDC", "USDT", "ETH", "DAI"];
const COUNT_WORDS = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];
const AMOUNT = { min: 1_000, max: 250_000, step: 1_000, initial: 25_000 };

interface TokenRates {
  symbol: string;
  /** Lowest borrow rate per protocol, in percent */
  byProtocol: Map<RatesProtocol, number>;
}

interface NoWalletHeroProps {
  chainId?: number;
  networkName: string;
}

// Hero numbers: whole dollars for what you type, cents for what you save (HANDOFF.md, "Wording")
const usd = (value: number, digits: 0 | 2) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);

const pillSelect =
  "bg-k-raised text-k-text relative inline-flex h-12 items-center gap-2 rounded-3xl pl-4 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-k-accent";
const selectReset = "h-12 cursor-pointer appearance-none rounded-3xl border-0 bg-transparent pr-10 outline-none";

export const NoWalletHero = ({ chainId, networkName }: NoWalletHeroProps) => {
  const { rows, isLoading } = useChainRates(chainId);
  const { openConnectModal } = useConnectModal();
  const [tokenChoice, setTokenChoice] = useState<string>();
  const [fromChoice, setFromChoice] = useState<RatesProtocol>();
  const [amount, setAmount] = useState(AMOUNT.initial);

  // Tokens that at least two protocols lend, so there is a price to compare
  const tokens = useMemo(() => {
    const bySymbol = new Map<string, TokenRates>();
    for (const row of rows) {
      if (!row.symbol || !(row.borrowApy > 0)) continue;
      const symbol = canonicalizeTokenName(row.symbol);
      const entry = bySymbol.get(symbol) ?? { symbol, byProtocol: new Map() };
      const known = entry.byProtocol.get(row.protocol);
      if (known === undefined || row.borrowApy < known) entry.byProtocol.set(row.protocol, row.borrowApy);
      bySymbol.set(symbol, entry);
    }
    const rank = (symbol: string) => {
      const i = PREFERRED_TOKENS.indexOf(symbol.toUpperCase());
      return i === -1 ? PREFERRED_TOKENS.length : i;
    };
    return [...bySymbol.values()]
      .filter(t => t.byProtocol.size >= 2)
      .sort((a, b) => rank(a.symbol) - rank(b.symbol) || a.symbol.localeCompare(b.symbol));
  }, [rows]);

  const token = tokens.find(t => t.symbol === tokenChoice) ?? tokens[0];

  const points = useMemo<RatePoint[]>(() => {
    if (!token) return [];
    return [...token.byProtocol.entries()]
      .map(([protocol, rate]) => ({ id: protocol, name: PROTOCOLS[protocol].name, icon: PROTOCOLS[protocol].icon, rate }))
      .sort((a, b) => a.rate - b.rate);
  }, [token]);

  const best = points[0];
  // Start from the most expensive place, where the difference is plain to see
  const from = points.find(p => p.id === fromChoice) ?? points[points.length - 1];
  const alreadyBest = !!best && !!from && best.id === from.id;
  const savingPerYear = best && from ? (amount * (from.rate - best.rate)) / 100 : 0;

  const linePoints = useMemo<RatePoint[]>(
    () => points.map(p => (p.id === from?.id ? { ...p, name: `You, on ${p.name}` } : p)),
    [points, from?.id],
  );

  const handleToken = useCallback((e: ChangeEvent<HTMLSelectElement>) => {
    setTokenChoice(e.target.value);
    setFromChoice(undefined);
  }, []);
  const handleFrom = useCallback((e: ChangeEvent<HTMLSelectElement>) => {
    setFromChoice(e.target.value as RatesProtocol);
  }, []);
  const handleAmount = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setAmount(Number(e.target.value));
  }, []);

  const hasRates = !!token && !!best && !!from;
  const countWord = hasRates ? COUNT_WORDS[points.length] ?? String(points.length) : "";
  const fill = `${((amount - AMOUNT.min) / (AMOUNT.max - AMOUNT.min)) * 100}%`;

  return (
    <div className="flex flex-col gap-4">
      <section className="bg-k-card rounded-k-card tablet:px-10 tablet:py-10 wide:px-12 flex flex-col gap-6 px-[18px] py-6">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <h1 className="font-display text-k-text tablet:text-[52px] m-0 text-4xl font-medium leading-[1.06] tracking-[-0.02em]">
            Same loan.
            <br />
            {hasRates ? `${countWord} different prices.` : "Different prices."}
          </h1>

          {hasRates && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
              <span className="text-k-muted">I borrowed</span>
              <label className={pillSelect}>
                <Image src={tokenNameToLogo(token.symbol.toLowerCase())} alt="" width={22} height={22} className="size-[22px] flex-none rounded-full" />
                <select aria-label="Token" value={token.symbol} onChange={handleToken} className={selectReset}>
                  {tokens.map(t => (
                    <option key={t.symbol} value={t.symbol}>
                      {t.symbol}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon aria-hidden="true" className="text-k-muted pointer-events-none absolute right-4 size-4" />
              </label>
              <span className="text-k-muted">from</span>
              <label className={pillSelect}>
                <Image src={from.icon ?? ""} alt="" width={22} height={22} className="size-[22px] flex-none rounded-full" />
                <select aria-label="Protocol" value={from.id} onChange={handleFrom} className={selectReset}>
                  {points.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <ChevronDownIcon aria-hidden="true" className="text-k-muted pointer-events-none absolute right-4 size-4" />
              </label>
              <span className="text-k-muted">on {networkName}</span>
            </div>
          )}
        </div>

        {hasRates ? (
          <>
            <RateLine
              points={linePoints}
              youId={from.id}
              bestId={best.id}
              chip={54}
              ariaLabel={`${token.symbol} borrow rates on ${networkName}. ${points.map(p => `${p.name} ${p.rate.toFixed(2)} percent`).join(", ")}.`}
            />

            <div className="border-k-line flex flex-wrap items-center gap-x-12 gap-y-6 border-t pt-6">
              <label className="min-w-[240px] flex-1 basis-[300px]">
                <span className="flex items-baseline justify-between gap-4">
                  <span className="text-k-muted">Amount borrowed</span>
                  <span className="font-display text-k-text text-[22px]">{usd(amount, 0)}</span>
                </span>
                <input
                  type="range"
                  className="k-range"
                  min={AMOUNT.min}
                  max={AMOUNT.max}
                  step={AMOUNT.step}
                  value={amount}
                  onChange={handleAmount}
                  style={{ "--p": fill } as React.CSSProperties}
                  aria-valuetext={usd(amount, 0)}
                />
              </label>

              <div className="min-w-[240px] flex-1 basis-[300px]" role="status">
                {alreadyBest ? (
                  <p className="font-display text-k-text m-0 text-[28px] leading-[1.15]">
                    {from.name} is the cheapest here.
                  </p>
                ) : (
                  <>
                    <p className="font-display text-k-accent m-0 text-[38px] font-medium leading-[1.1]">
                      Save {usd(savingPerYear, 2)} <span className="text-lg font-normal">a year</span>
                    </p>
                    <p className="text-k-muted m-0 mt-1 flex items-center gap-2 text-[17px]">
                      by moving to
                      <Image src={best.icon ?? ""} alt="" width={18} height={18} className="size-[18px] rounded-full" />
                      <span className="text-k-text font-medium">{best.name}</span>
                    </p>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={openConnectModal}
                disabled={!openConnectModal}
                className="bg-k-accent text-k-on-accent tablet:w-auto h-[60px] w-full flex-none rounded-[30px] px-8 text-[17px] font-semibold transition-[filter] duration-150 hover:brightness-105 disabled:opacity-60"
              >
                Connect to see your rates
              </button>
            </div>
          </>
        ) : (
          <div className="border-k-line flex flex-wrap items-center justify-between gap-x-12 gap-y-5 border-t pt-6">
            <p className="text-k-muted m-0 max-w-[52ch] text-[17px]" role="status">
              {isLoading
                ? `Loading borrow rates on ${networkName}.`
                : `Connect a wallet to see what your loans cost on ${networkName}, and where they would cost less.`}
            </p>
            <button
              type="button"
              onClick={openConnectModal}
              disabled={!openConnectModal}
              className="bg-k-accent text-k-on-accent tablet:w-auto h-[60px] w-full flex-none rounded-[30px] px-8 text-[17px] font-semibold transition-[filter] duration-150 hover:brightness-105 disabled:opacity-60"
            >
              Connect to see your rates
            </button>
          </div>
        )}
      </section>

      <p className="text-k-muted m-0 flex items-start gap-2">
        <ShieldCheckIcon aria-hidden="true" className="text-k-accent mt-0.5 size-5 flex-none" />
        Non-custodial. One transaction, without closing your position first.
      </p>
    </div>
  );
};
