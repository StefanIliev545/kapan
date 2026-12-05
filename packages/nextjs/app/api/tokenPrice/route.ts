const API = "https://api.coingecko.com/api/v3/simple";
const PLATFORMS: Record<string, string> = {
  "1": "ethereum",
  "42161": "arbitrum-one",
  "8453": "base",
  "10": "optimistic-ethereum",
  "59144": "linea",
  "56": "binance-smart-chain",
};
const FRESH_MS = 60_000;
const STALE_MS = 600_000;
const MAX_ENTRIES = 4_096;
const addressPrices = new Map<string, { price: number; time: number }>();

function readPrice(data: Record<string, unknown>, key: string, vs: string) {
  const entry = data[key];
  const value = entry && typeof entry === "object" ? (entry as Record<string, unknown>)[vs] : undefined;
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

class PriceResponseError extends Error {
  constructor(readonly status: number) {
    super("Price service unavailable");
  }
}

async function quotes(path: string, params: URLSearchParams, signal: AbortSignal): Promise<Record<string, unknown>> {
  const response = await fetch(`${API}/${path}?${params}`, { next: { revalidate: 60 }, signal });
  if (!response.ok) throw new PriceResponseError(response.status);
  const data = await response.json();
  if (!data || typeof data !== "object" || Array.isArray(data) || data.error || data.status?.error_code) {
    throw new Error("Invalid price service response");
  }
  return data;
}

function remember(key: string, price: number) {
  addressPrices.delete(key);
  if (addressPrices.size >= MAX_ENTRIES) addressPrices.delete(addressPrices.keys().next().value!);
  addressPrices.set(key, { price, time: Date.now() });
}

async function byAddress(platform: string, addresses: string[], vs: string, signal: AbortSignal) {
  const prices: Record<string, number> = {};
  const stale: string[] = [];
  let unavailable = false;
  let stopFetching = false;
  let next = 0;
  // The keyless endpoint accepts one contract per call. Limit concurrent calls and share a deadline.
  async function worker() {
    while (next < addresses.length) {
      const address = addresses[next++];
      const key = `${platform}:${vs}:${address}`;
      const cached = addressPrices.get(key);
      if (cached && Date.now() - cached.time < FRESH_MS) {
        prices[address] = cached.price;
        continue;
      }
      try {
        if (stopFetching) throw new Error("Price service unavailable");
        signal.throwIfAborted();
        const params = new URLSearchParams({ contract_addresses: address, vs_currencies: vs });
        const price = readPrice(await quotes(`token_price/${platform}`, params, signal), address, vs);
        if (price !== undefined) {
          remember(key, price);
          prices[address] = price;
        }
      } catch (error) {
        unavailable = true;
        if (error instanceof PriceResponseError && (error.status === 429 || error.status >= 500)) stopFetching = true;
        if (cached && Date.now() - cached.time < STALE_MS) {
          prices[address] = cached.price;
          stale.push(address);
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, addresses.length) }, worker));
  if (unavailable && !Object.keys(prices).length) return failure(503);
  return Response.json({ prices, ...(unavailable ? { partial: true } : {}), ...(stale.length ? { stale } : {}) });
}

function values(raw: string | null) {
  return [
    ...new Set(
      (raw ?? "")
        .split(",")
        .map(value => value.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

function failure(status: number) {
  const error =
    status === 400
      ? "Invalid price query"
      : status === 404
        ? "Price unavailable for this token"
        : "Price service unavailable";
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const vs = (query.get("vs") || "usd").toLowerCase();
  if (!/^[a-z0-9]{1,16}$/.test(vs)) return failure(400);
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(12_000)]);
  if (query.has("addresses")) {
    const addresses = values(query.get("addresses"));
    const chain = query.get("chainId") ?? "";
    if (
      !/^\d+$/.test(chain) ||
      !addresses.length ||
      addresses.length > 200 ||
      addresses.some(a => !/^0x[0-9a-f]{40}$/.test(a))
    ) {
      return failure(400);
    }
    const platform = PLATFORMS[chain];
    return platform ? byAddress(platform, addresses, vs, signal) : Response.json({ prices: {} });
  }

  const batch = query.has("symbols");
  const symbols = values(query.get(batch ? "symbols" : "symbol"));
  if (!symbols.length || symbols.length > 200 || (!batch && symbols.length !== 1) || symbols.some(s => s.length > 100))
    return failure(400);
  try {
    // CoinGecko's symbol lookup selects its highest-ranked exact ticker. Identity-sensitive callers use addresses.
    const params = new URLSearchParams({ symbols: symbols.join(","), vs_currencies: vs });
    const data = await quotes("price", params, signal);
    const prices: Record<string, number> = Object.create(null);
    for (const symbol of symbols) {
      const price = readPrice(data, symbol, vs);
      if (price !== undefined) prices[symbol] = price;
    }
    if (batch) return Response.json({ prices });
    const price = prices[symbols[0]];
    return price === undefined ? failure(404) : Response.json({ price });
  } catch {
    return failure(503);
  }
}
