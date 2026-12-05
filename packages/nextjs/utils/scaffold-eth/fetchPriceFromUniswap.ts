import { type ChainWithAttributes, getAlchemyHttpUrl } from "./networks";
import {
  type Address,
  createPublicClient,
  encodePacked,
  erc20Abi,
  fallback,
  getCreate2Address,
  http,
  keccak256,
  parseAbi,
} from "viem";
import { mainnet } from "viem/chains";

const DAI: Address = "0x6B175474E89094C44Da98b954EedeAC495271d0F";
const WETH: Address = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";
const FACTORY: Address = "0x5C69bEe701ef814a2B6a3EDD4B1652CB9cc5aA6f";
const PAIR_INIT_CODE_HASH = "0x96e8ac4277198ff8b6f785478aa9a39f403cb768dd02cbee326c3e7da348845f";
const reservesAbi = parseAbi(["function getReserves() view returns (uint112, uint112, uint32)"]);
const alchemyUrl = getAlchemyHttpUrl(mainnet.id);
const mainnetClient = createPublicClient({
  chain: mainnet,
  transport: fallback(alchemyUrl ? [http(alchemyUrl), http()] : [http()]),
});

export function nativeQuoteToken(network: ChainWithAttributes) {
  if (network.nativeCurrencyTokenAddress) return network.nativeCurrencyTokenAddress as Address;
  return ["ETH", "SEP"].includes(network.nativeCurrency.symbol) ? WETH : undefined;
}

// Round the rational reserve ratio half-up to six significant digits, as Uniswap's midPrice did.
function midPrice(nativeReserve: bigint, daiReserve: bigint, decimals: number) {
  if (!nativeReserve || !daiReserve) return 0;
  const numerator = daiReserve * 10n ** BigInt(decimals);
  const denominator = nativeReserve * 10n ** 18n;
  // Normalize both sides to produce a six-digit integer, including for prices below one.
  let places = 6 + denominator.toString().length - numerator.toString().length;
  const scaledNumerator = numerator * 10n ** BigInt(Math.max(0, places));
  let scaledDenominator = denominator * 10n ** BigInt(Math.max(0, -places));
  if (scaledNumerator >= scaledDenominator * 1000000n) {
    places--;
    scaledDenominator *= 10n;
  }
  const significant = (2n * scaledNumerator + scaledDenominator) / (2n * scaledDenominator);
  return Number(`${significant}e${-places}`);
}

export async function fetchPriceFromUniswap(network: ChainWithAttributes): Promise<number> {
  const token = nativeQuoteToken(network);
  if (!token || token.toLowerCase() === DAI.toLowerCase()) return 0;
  try {
    // The V2 factory sorts addresses numerically. That same order determines reserve0/reserve1.
    const nativeFirst = token.toLowerCase() < DAI.toLowerCase();
    const salt = keccak256(encodePacked(["address", "address"], nativeFirst ? [token, DAI] : [DAI, token]));
    const pair = getCreate2Address({ from: FACTORY, salt, bytecodeHash: PAIR_INIT_CODE_HASH });
    const [reserves, decimals] = await Promise.all([
      mainnetClient.readContract({ address: pair, abi: reservesAbi, functionName: "getReserves" }),
      token.toLowerCase() === WETH.toLowerCase()
        ? 18
        : mainnetClient.readContract({ address: token, abi: erc20Abi, functionName: "decimals" }),
    ]);
    return midPrice(reserves[nativeFirst ? 0 : 1], reserves[nativeFirst ? 1 : 0], decimals);
  } catch {
    // Missing pairs, failed RPC reads and unsupported representations have no display quote.
    return 0;
  }
}
