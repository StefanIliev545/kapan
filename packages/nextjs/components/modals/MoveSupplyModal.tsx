import { useCallback, useMemo, useRef, useState, type ChangeEvent, type MouseEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { getAccount } from "@wagmi/core";
import { type Address, type Hex, formatUnits, isAddress, parseAbi } from "viem";
import { useAccount, useConfig, useReadContracts, useSwitchChain } from "wagmi";
import { ProtocolLogo, formatProtocolName } from "~~/components/common";
import { useBatchingPreference } from "~~/hooks/useBatchingPreference";
import { useKapanRouterV2 } from "~~/hooks/useKapanRouterV2";
import { getContractAddress } from "~~/utils/constants/contracts";
import { moveDestinations, moveGateway, snapshotChains, validMoveAmount, validMoveSource } from "~~/utils/moveSupply";
import type { ChainRateSnapshot } from "~~/utils/server/protocolRates.server";
import { normalizeProtocolName } from "~~/utils/v2/instructionHelpers";
import { ConfirmationUnavailableError } from "~~/utils/waitForSuccessfulReceipt";

interface MoveSupplyModalProps {
  isOpen: boolean;
  onClose: () => void;
  token: {
    name: string;
    icon: string;
    address: string;
    rawBalance: bigint;
    currentRate: number;
    decimals?: number;
    price?: bigint;
  };
  fromProtocol: string;
  fromContext?: Hex;
  chainId?: number;
}

const gatewayAbi = parseAbi(["function gateways(string) view returns (address)"]);

export function MoveSupplyModal(props: MoveSupplyModalProps) {
  return props.isOpen ? <OpenMoveSupply {...props} /> : null;
}

function useMoveDestinations(chainId: number | undefined, source: string, token: string, fromContext: Hex | undefined, sameOwner: boolean) {
  const validSource = validMoveSource(chainId, source, token, fromContext);
  const supported = !!chainId && snapshotChains.has(chainId);
  const rates = useQuery({
    queryKey: ["market-gateway-rates", chainId],
    queryFn: async ({ signal }): Promise<ChainRateSnapshot> => {
      const response = await fetch(`/api/markets/${chainId}/rates`, { signal });
      if (!response.ok) throw new Error("Market rates unavailable");
      const data = await response.json();
      if (!Array.isArray(data?.rows)) throw new Error("Invalid market response");
      return data;
    },
    enabled: validSource && supported && sameOwner,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const candidates = useMemo(
    () =>
      chainId && rates.data && isAddress(token, { strict: false })
        ? moveDestinations(rates.data.rows, chainId, source, token)
        : [],
    [chainId, rates.data, source, token],
  );
  const router = getContractAddress(chainId, "KapanRouter");
  const names = useMemo(() => [source, ...candidates.map(row => row.protocol)], [source, candidates]);
  const registrations = useReadContracts({
    contracts:
      router && chainId
        ? names.map(name => ({
            address: router,
            abi: gatewayAbi,
            functionName: "gateways" as const,
            args: [name] as const,
            chainId,
          }))
        : [],
    query: { enabled: !!router && !!chainId && validSource && !!candidates.length && sameOwner, staleTime: 30_000 },
  });
  function registered(name: string, index: number) {
    const result = registrations.data?.[index];
    return result?.status === "success" && result.result?.toLowerCase() === moveGateway(chainId, name)?.toLowerCase();
  }
  const destinations =
    !rates.isError && !registrations.isError && registered(source, 0)
      ? candidates.filter((row, i) => registered(row.protocol, i + 1))
      : [];
  const busyLoading = rates.isLoading || (!!candidates.length && registrations.isLoading);
  function message() {
    if (!sameOwner) return "Reopen this position with its connected wallet.";
    if (!validSource) return "This position has no supported withdrawal route.";
    if (!supported) return "Supply move destinations are unavailable on this network.";
    if (busyLoading) return "Checking available destinations…";
    if (rates.isError || registrations.isError) return "Unable to verify destinations right now.";
    if (!destinations.length) return "No verified destination was found for this token on this network.";
    return "";
  }
  return { validSource, destinations, unavailable: message(), partial: rates.data?.complete === false };
}

function OpenMoveSupply({ onClose, token, fromProtocol, fromContext, chainId }: MoveSupplyModalProps) {
  const account = useAccount();
  const config = useConfig();
  const [owner] = useState(account.address);
  const sameOwner = !!owner && owner === account.address;
  const { switchChainAsync } = useSwitchChain();
  const [selection, select] = useState("");
  const [amount, setAmount] = useState({ value: "", max: false });
  const [state, setState] = useState<"idle" | "pending" | "success" | "unconfirmed">("idle");
  const [message, setMessage] = useState("");
  const sending = useRef(false);
  const { createMoveBuilder, executeFlowBatchedIfPossible } = useKapanRouterV2({ chainId });
  const batching = useBatchingPreference();
  const source = normalizeProtocolName(fromProtocol);
  const { validSource, destinations, unavailable, partial } = useMoveDestinations(chainId, source, token.address, fromContext, sameOwner);
  const selected = destinations.find(row => row.protocol === selection);
  const validAmount = validMoveAmount(amount.value, token.decimals, token.rawBalance, amount.max);
  const needsSwitch = !!chainId && account.chainId !== chainId;
  const working = state === "pending";
  const finished = state === "success" || state === "unconfirmed";

  async function submit() {
    if (sending.current || finished || !sameOwner || !chainId || !validAmount || !selected || !validSource) return;
    sending.current = true;
    setMessage("");
    setState("pending");
    try {
      const active = getAccount(config);
      if (active.address !== owner) throw new Error("The connected wallet changed. Reopen this position.");
      if (active.chainId !== chainId) {
        await switchChainAsync({ chainId });
        setState("idle");
        return;
      }
      const builder = createMoveBuilder();
      builder.buildMoveCollateral({
        collateralToken: token.address as Address,
        collateralDecimals: token.decimals,
        fromProtocol: source,
        fromContext,
        toProtocol: selected.protocol,
        toContext: selected.toContext,
        withdraw: amount.max ? { max: true } : { amount: amount.value },
      });
      const instructions = builder.build();
      if (!instructions.length) throw new Error("Unable to prepare this supply move.");
      const result = await executeFlowBatchedIfPossible(instructions, batching.enabled);
      if (!result) throw new ConfirmationUnavailableError("No confirmation returned");
      setState("success");
    } catch (error) {
      if (error instanceof ConfirmationUnavailableError) {
        setState("unconfirmed");
      } else {
        setState("idle");
        setMessage(error instanceof Error ? error.message : "The move could not be completed.");
      }
    } finally {
      sending.current = false;
    }
  }

  const enterAmount = useCallback((event: ChangeEvent<HTMLInputElement>) => setAmount({ value: event.target.value, max: false }), []);
  const selectPercent = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (token.decimals === undefined) return;
    const percent = BigInt(event.currentTarget.value);
    setAmount({ value: formatUnits((token.rawBalance * percent) / 100n, token.decimals), max: percent === 100n });
  }, [token.decimals, token.rawBalance]);
  const chooseMarket = useCallback((event: ChangeEvent<HTMLInputElement>) => select(event.target.value), []);
  const { setEnabled } = batching;
  const toggleBatch = useCallback((event: ChangeEvent<HTMLInputElement>) => setEnabled(event.target.checked), [setEnabled]);
  return (
    <dialog open aria-modal="true" aria-labelledby="move-supply-title" className="modal modal-open">
      <div className="modal-box space-y-4">
        <h3 id="move-supply-title" className="text-xl font-semibold">
          Move {token.name} supply
        </h3>
        <p>From {formatProtocolName(source)}</p>
        {finished ? (
          <p role="status">
            {state === "success"
              ? "Supply move confirmed."
              : "Confirmation is unavailable. Check your wallet before starting another move."}
          </p>
        ) : (
          <fieldset className="space-y-4" disabled={working}>
            {token.decimals !== undefined &&
            Number.isInteger(token.decimals) &&
            token.decimals >= 0 &&
            token.decimals <= 255 ? (
              <div>
                <p className="mb-2 text-sm">
                  Balance {formatUnits(token.rawBalance, token.decimals)} {token.name}
                </p>
                <label htmlFor="move-supply-amount" className="block text-sm font-medium">
                  Amount to move
                </label>
                <input
                  id="move-supply-amount"
                  inputMode="decimal"
                  autoComplete="off"
                  className="input input-bordered mt-1 w-full"
                  value={amount.value}
                  onChange={enterAmount}
                />
                <div className="mt-2 flex gap-2">
                  {[25, 50, 100].map(percent => (
                    <button
                      key={percent}
                      type="button"
                      className="btn btn-ghost btn-xs"
                      value={percent}
                      onClick={selectPercent}
                    >
                      {percent === 100 ? "Max" : `${percent}%`}
                    </button>
                  ))}
                </div>
                {amount.value && !validAmount && (
                  <p className="mt-1 text-sm text-error">
                    Enter a positive amount within the balance and token precision.
                  </p>
                )}
              </div>
            ) : (
              <p>Token precision is unavailable.</p>
            )}
            {unavailable ? (
              <p role="status">{unavailable}</p>
            ) : (
              <fieldset>
                <legend className="mb-2 font-semibold">Destination and supply APR</legend>
                {destinations.map(row => (
                  <label key={row.protocol} className="flex items-center gap-3 py-2">
                    <input
                      type="radio"
                      name="move-destination"
                      checked={row.protocol === selection}
                      value={row.protocol}
                      onChange={chooseMarket}
                      className="radio-primary radio radio-sm"
                    />
                    <ProtocolLogo protocolName={row.protocol} size="sm" />
                    <span>
                      {formatProtocolName(row.protocol)} · {row.supplyApr.toFixed(2)}%
                    </span>
                  </label>
                ))}
                {partial && <p className="text-sm">Some market rates are unavailable.</p>}
              </fieldset>
            )}
            {batching.isLoaded && (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="checkbox checkbox-sm"
                  checked={batching.enabled}
                  onChange={toggleBatch}
                />{" "}
                Batch with a smart account when supported
              </label>
            )}
          </fieldset>
        )}
        {message && (
          <p role="alert" className="break-words text-error">
            {message}
          </p>
        )}
        <div className="modal-action">
          <button type="button" className="btn btn-ghost" disabled={working} onClick={onClose}>
            Close
          </button>
          {!finished && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={submit}
              disabled={working || !sameOwner || !validAmount || !selected}
            >
              {working ? "Waiting for wallet…" : needsSwitch ? "Switch network" : "Move supply"}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}
