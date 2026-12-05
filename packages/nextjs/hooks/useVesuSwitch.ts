import { useCallback, useEffect, useMemo, useState } from "react";
import { SEPOLIA_BASE_URL, fetchBuildExecuteTransaction, fetchQuotes } from "@avnu/avnu-sdk";
import type { Quote } from "@avnu/avnu-sdk";
import { CairoCustomEnum, CairoOption, CairoOptionVariant, CallData, constants, uint256 } from "starknet";
import { useAccount } from "~~/hooks/useAccount";
import { DEBOUNCE_DELAYS } from "~~/hooks/useDebouncedEffect";
import {
  type BaseProtocolInstruction,
  type LendingAuthorization,
  useLendingAuthorizations,
} from "~~/hooks/useLendingAuthorizations";
import { buildModifyDelegationRevokeCalls } from "~~/utils/authorizations";
import { type VesuProtocolKey, buildVesuContextOption, createVesuContext } from "~~/utils/vesu";

const SLIPPAGE = 0.05;
const BUFFER_BPS = 500n; // 5%
const DEBOUNCE_MS = DEBOUNCE_DELAYS.STANDARD;

const withBuffer = (amount: bigint, bufferBps: bigint = BUFFER_BPS) => {
  if (amount === 0n) return 0n;
  return (amount * (10_000n + bufferBps)) / 10_000n;
};

const toOutputPointer = (
  instructionIndex: number,
  outputIndex = 0,
): { instruction_index: bigint; output_index: bigint } => ({
  instruction_index: BigInt(instructionIndex),
  output_index: BigInt(outputIndex),
});

const toContextOption = (protocolKey: VesuProtocolKey, poolKey: string, counterpartToken: string) =>
  buildVesuContextOption(createVesuContext(protocolKey, poolKey, counterpartToken));

export interface TokenInfo {
  name: string;
  address: string;
  decimals: number;
  icon: string;
}

type SwitchType = "collateral" | "debt" | "close";

interface UseVesuSwitchArgs {
  isOpen: boolean;
  type: SwitchType;
  currentCollateral: TokenInfo;
  currentDebt: TokenInfo;
  targetToken: TokenInfo | null;
  collateralBalance: bigint;
  debtBalance: bigint;
  poolKey: string;
  protocolKey: VesuProtocolKey;
}

type PreparedCalls = LendingAuthorization[];

// AVNU's optional Unix expiry can arrive in seconds or milliseconds.
function expiryMs(quote?: Quote) {
  const expiry = quote?.expiry;
  if (expiry == null) return Infinity;
  return expiry < 1e12 ? expiry * 1000 : expiry;
}

async function prepareSwap(
  request: Omit<BuildInstructionArgs, "quote" | "avnuData"> & {
    chainId: bigint;
    type: SwitchType;
    routerAddress: string;
  },
  authorize: ReturnType<typeof useLendingAuthorizations>["getAuthorizations"],
  signal: AbortSignal,
) {
  const { address, currentCollateral, currentDebt, targetToken, collateralBalance, debtBalance, chainId, type } =
    request;
  const exactIn = type === "collateral";
  const sellTokenAddress = type === "debt" ? targetToken.address : currentCollateral.address;
  const buyTokenAddress = exactIn ? targetToken.address : currentDebt.address;
  const options = {
    abortSignal: signal,
    baseUrl: chainId === BigInt(constants.StarknetChainId.SN_SEPOLIA) ? SEPOLIA_BASE_URL : undefined,
  };
  const quotes = await fetchQuotes(
    {
      sellTokenAddress,
      buyTokenAddress,
      takerAddress: address,
      ...(exactIn ? { sellAmount: collateralBalance } : { buyAmount: debtBalance }),
    },
    options,
  );
  const quote = quotes.find(
    candidate =>
      BigInt(candidate.chainId) === chainId &&
      BigInt(candidate.sellTokenAddress) === BigInt(sellTokenAddress) &&
      BigInt(candidate.buyTokenAddress) === BigInt(buyTokenAddress) &&
      (exactIn ? candidate.sellAmount === collateralBalance : candidate.buyAmount === debtBalance),
  );
  if (!quote) throw new Error("No matching swap quote is available.");
  if (expiryMs(quote) <= Date.now()) throw new Error("This quote expired. Request a new quote.");
  const tx = await fetchBuildExecuteTransaction(quote.quoteId, address, SLIPPAGE, false, options);
  const entrypoint = exactIn ? "multi_route_swap" : "swap_exact_token_to";
  const calldata = tx.calls.find(call => call.entrypoint === entrypoint)?.calldata;
  if (BigInt(tx.chainId) !== chainId || !Array.isArray(calldata) || !calldata.length) {
    throw new Error("The swap provider returned an unsupported route.");
  }
  const builders = {
    collateral: buildCollateralSwitchInstructions,
    debt: buildDebtSwitchInstructions,
    close: buildCloseInstructions,
  };
  const instructions = builders[type]({ ...request, quote, avnuData: calldata.map(value => BigInt(value.toString())) });
  // Each Vesu operation in this transaction targets the same pool. Its withdrawal
  // requires the same pool delegation as borrowing and reborrowing.
  const withdrawal = instructions[0].instructions.find(instruction => instruction.activeVariant() === "Withdraw");
  if (!withdrawal) throw new Error("Cannot prepare the Vesu withdrawal.");
  signal.throwIfAborted();
  const auths = await authorize([{ protocol_name: request.protocolKey, instructions: [withdrawal] }]);
  if (!auths.length) throw new Error("Vesu delegation could not be verified.");
  const calls: PreparedCalls = [
    ...auths,
    {
      contractAddress: request.routerAddress,
      entrypoint: "move_debt",
      calldata: Array.from(CallData.compile({ instructions })),
    },
    ...buildModifyDelegationRevokeCalls(auths),
  ];
  return { quote, calls };
}

export const useVesuSwitch = ({
  isOpen,
  type,
  currentCollateral,
  currentDebt,
  targetToken,
  collateralBalance,
  debtBalance,
  poolKey,
  protocolKey,
}: UseVesuSwitchArgs) => {
  const { address, chainId, isViewingOtherAddress } = useAccount();
  const { getAuthorizations, isReady, routerAddress } = useLendingAuthorizations();
  const collateralAddress = currentCollateral.address;
  const debtAddress = currentDebt.address;
  const targetAddress = targetToken?.address;
  const request = useMemo(() => {
    if (
      !isOpen ||
      !isReady ||
      !routerAddress ||
      isViewingOtherAddress ||
      !address ||
      !chainId ||
      !targetAddress ||
      collateralBalance <= 0n ||
      (type !== "collateral" && debtBalance <= 0n)
    )
      return null;
    return {
      type,
      address,
      chainId,
      routerAddress,
      currentCollateral: { address: collateralAddress },
      currentDebt: { address: debtAddress },
      targetToken: { address: targetAddress },
      collateralBalance,
      debtBalance,
      poolKey,
      protocolKey,
    };
  }, [
    isOpen,
    isReady,
    routerAddress,
    isViewingOtherAddress,
    address,
    chainId,
    targetAddress,
    collateralAddress,
    debtAddress,
    collateralBalance,
    debtBalance,
    poolKey,
    protocolKey,
    type,
  ]);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  const [state, setState] = useState<{
    request: typeof request;
    attempt: number;
    quote?: Quote;
    calls?: PreparedCalls;
    error?: string;
  }>();
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const prepared = await prepareSwap(request, getAuthorizations, controller.signal);
        if (!controller.signal.aborted) setState({ request, attempt, ...prepared });
      } catch (failure) {
        if (!controller.signal.aborted)
          setState({
            request,
            attempt,
            error: failure instanceof Error ? failure.message : "Could not prepare the transaction.",
          });
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [request, getAuthorizations, attempt]);
  const current = request && state?.request === request && state.attempt === attempt ? state : undefined;
  const expiresAt = expiryMs(current?.quote);
  const canSubmit = () => !!current?.calls?.length && Date.now() < expiresAt;
  useEffect(() => {
    if (!current?.quote || !Number.isFinite(expiresAt)) return;
    const timeLeft = expiresAt - Date.now();
    // Browser timer delays are limited to signed 32-bit milliseconds.
    if (timeLeft > 2_147_483_647) return;
    const timer = setTimeout(
      () => setState({ request, attempt, error: "This quote expired. Request a new quote." }),
      Math.max(0, timeLeft),
    );
    return () => clearTimeout(timer);
  }, [current, expiresAt, request, attempt]);
  const selectedQuote = current?.quote;
  const swapSummary =
    selectedQuote && targetToken
      ? {
          sellToken: type === "debt" ? targetToken : currentCollateral,
          buyToken: type === "collateral" ? targetToken : currentDebt,
          sellAmount: selectedQuote.sellAmount,
          buyAmount: selectedQuote.buyAmount,
        }
      : null;
  return {
    loading: !!request && !current,
    error: current?.error,
    selectedQuote,
    swapSummary,
    calls: current?.calls ?? [],
    retry,
    canSubmit,
  };
};

const buildCloseInstructions = ({
  address,
  poolKey,
  protocolKey,
  currentCollateral,
  currentDebt,
  collateralBalance,
  debtBalance,
  avnuData,
}: BuildInstructionArgs): BaseProtocolInstruction[] => {
  const repayContext = toContextOption(protocolKey, poolKey, currentCollateral.address);
  const withdrawContext = toContextOption(protocolKey, poolKey, currentDebt.address);

  const repayAmount = debtBalance;

  const repayInstruction = new CairoCustomEnum({
    Deposit: undefined,
    Borrow: undefined,
    Repay: {
      basic: { token: currentDebt.address, amount: uint256.bnToUint256(repayAmount), user: address },
      repay_all: true,
      context: repayContext,
    },
    Withdraw: undefined,
    Redeposit: undefined,
    Reborrow: undefined,
    Swap: undefined,
    SwapExactIn: undefined,
    Reswap: undefined,
  });

  const withdrawInstruction = new CairoCustomEnum({
    Deposit: undefined,
    Borrow: undefined,
    Repay: undefined,
    Withdraw: {
      basic: {
        token: currentCollateral.address,
        amount: uint256.bnToUint256(collateralBalance + collateralBalance / 100n), // add 1% on top
        user: address,
      },
      withdraw_all: true,
      context: withdrawContext,
    },
    Redeposit: undefined,
    Reborrow: undefined,
    Swap: undefined,
    SwapExactIn: undefined,
    Reswap: undefined,
  });

  const reswapInstruction = new CairoCustomEnum({
    Deposit: undefined,
    Borrow: undefined,
    Repay: undefined,
    Withdraw: undefined,
    Redeposit: undefined,
    Reborrow: undefined,
    Swap: undefined,
    SwapExactIn: undefined,
    Reswap: {
      exact_out: { instruction_index: 0, output_index: 0 },
      max_in: { instruction_index: 1, output_index: 0 },
      user: address,
      should_pay_out: false,
      should_pay_in: true,
      context: new CairoOption(CairoOptionVariant.Some, avnuData),
    },
  });

  return [
    { protocol_name: protocolKey, instructions: [repayInstruction, withdrawInstruction] },
    { protocol_name: "avnu", instructions: [reswapInstruction] },
  ];
};

interface BuildInstructionArgs {
  address: string;
  poolKey: string;
  currentCollateral: Pick<TokenInfo, "address">;
  currentDebt: Pick<TokenInfo, "address">;
  targetToken: Pick<TokenInfo, "address">;
  collateralBalance: bigint;
  debtBalance: bigint;
  quote: Quote;
  avnuData: bigint[];
  protocolKey: VesuProtocolKey;
}

const buildCollateralSwitchInstructions = ({
  address,
  poolKey,
  currentCollateral,
  currentDebt,
  targetToken,
  collateralBalance,
  debtBalance,
  quote,
  avnuData,
  protocolKey,
}: BuildInstructionArgs): BaseProtocolInstruction[] => {
  const instructions: BaseProtocolInstruction[] = [];
  const vesuFirst: CairoCustomEnum[] = [];
  const vesuSecond: CairoCustomEnum[] = [];

  let currentIndex = 0;
  let repayIndex: number | null = null;
  const reswapIndex: number = debtBalance > 0n ? 2 : 1;

  if (debtBalance > 0n) {
    const repayInstruction = new CairoCustomEnum({
      Deposit: undefined,
      Borrow: undefined,
      Repay: {
        basic: { token: currentDebt.address, amount: uint256.bnToUint256(debtBalance), user: address },
        repay_all: true,
        context: toContextOption(protocolKey, poolKey, currentCollateral.address),
      },
      Withdraw: undefined,
      Redeposit: undefined,
      Reborrow: undefined,
      Swap: undefined,
      SwapExactIn: undefined,
      Reswap: undefined,
      ReswapExactIn: undefined,
    });
    vesuFirst.push(repayInstruction);
    repayIndex = currentIndex;
    currentIndex += 1;
  }

  const withdrawInstruction = new CairoCustomEnum({
    Deposit: undefined,
    Borrow: undefined,
    Repay: undefined,
    Withdraw: {
      basic: {
        token: currentCollateral.address,
        amount: uint256.bnToUint256(withBuffer(collateralBalance, 100n)),
        user: address,
      },
      withdraw_all: true,
      context: toContextOption(protocolKey, poolKey, currentDebt.address),
    },
    Redeposit: undefined,
    Reborrow: undefined,
    Swap: undefined,
    SwapExactIn: undefined,
    Reswap: undefined,
    ReswapExactIn: undefined,
  });
  vesuFirst.push(withdrawInstruction);
  const withdrawIndex = currentIndex;
  currentIndex += 1;

  const minOut = quote.buyAmount - (quote.buyAmount * BigInt(Math.floor(SLIPPAGE * 10_000))) / 10_000n;
  const reswapExactIn = new CairoCustomEnum({
    Deposit: undefined,
    Borrow: undefined,
    Repay: undefined,
    Withdraw: undefined,
    Redeposit: undefined,
    Reborrow: undefined,
    Swap: undefined,
    SwapExactIn: undefined,
    Reswap: undefined,
    ReswapExactIn: {
      exact_in: toOutputPointer(withdrawIndex),
      min_out: uint256.bnToUint256(minOut > 0n ? minOut : quote.buyAmount),
      token_out: targetToken.address,
      user: address,
      should_pay_out: false,
      should_pay_in: false,
      context: new CairoOption(CairoOptionVariant.Some, avnuData),
    },
  });
  const avnuInstructions = [reswapExactIn];

  const redepositInstruction = new CairoCustomEnum({
    Deposit: undefined,
    Borrow: undefined,
    Repay: undefined,
    Withdraw: undefined,
    Redeposit: {
      token: targetToken.address,
      target_output_pointer: toOutputPointer(reswapIndex, 1),
      user: address,
      context: toContextOption(protocolKey, poolKey, currentDebt.address),
    },
    Reborrow: undefined,
    Swap: undefined,
    SwapExactIn: undefined,
    Reswap: undefined,
    ReswapExactIn: undefined,
  });
  vesuSecond.push(redepositInstruction);
  currentIndex += 1;

  if (debtBalance > 0n) {
    const approvalAmount = withBuffer(debtBalance, BUFFER_BPS);
    const reborrowInstruction = new CairoCustomEnum({
      Deposit: undefined,
      Borrow: undefined,
      Repay: undefined,
      Withdraw: undefined,
      Redeposit: undefined,
      Reborrow: {
        token: currentDebt.address,
        target_output_pointer: toOutputPointer(repayIndex ?? 0),
        approval_amount: uint256.bnToUint256(approvalAmount),
        user: address,
        context: toContextOption(protocolKey, poolKey, targetToken.address),
      },
      Swap: undefined,
      SwapExactIn: undefined,
      Reswap: undefined,
      ReswapExactIn: undefined,
    });
    vesuSecond.push(reborrowInstruction);
  }

  if (vesuFirst.length > 0) instructions.push({ protocol_name: protocolKey, instructions: vesuFirst });
  instructions.push({ protocol_name: "avnu", instructions: avnuInstructions });
  if (vesuSecond.length > 0) instructions.push({ protocol_name: protocolKey, instructions: vesuSecond });

  return instructions;
};

const buildDebtSwitchInstructions = ({
  address,
  poolKey,
  currentCollateral,
  currentDebt,
  targetToken,
  collateralBalance,
  debtBalance,
  quote,
  avnuData,
  protocolKey,
}: BuildInstructionArgs): BaseProtocolInstruction[] => {
  const instructions: BaseProtocolInstruction[] = [];
  const vesuFirst: CairoCustomEnum[] = [];
  const vesuSecond: CairoCustomEnum[] = [];

  let currentIndex = 0;

  const repayInstruction = new CairoCustomEnum({
    Deposit: undefined,
    Borrow: undefined,
    Repay: {
      basic: { token: currentDebt.address, amount: uint256.bnToUint256(debtBalance), user: address },
      repay_all: true,
      context: toContextOption(protocolKey, poolKey, currentCollateral.address),
    },
    Withdraw: undefined,
    Redeposit: undefined,
    Reborrow: undefined,
    Swap: undefined,
    SwapExactIn: undefined,
    Reswap: undefined,
    ReswapExactIn: undefined,
  });
  vesuFirst.push(repayInstruction);
  const repayIndex = currentIndex;
  currentIndex += 1;

  const withdrawInstruction = new CairoCustomEnum({
    Deposit: undefined,
    Borrow: undefined,
    Repay: undefined,
    Withdraw: {
      basic: {
        token: currentCollateral.address,
        amount: uint256.bnToUint256(withBuffer(collateralBalance, 100n)),
        user: address,
      },
      withdraw_all: true,
      context: toContextOption(protocolKey, poolKey, currentDebt.address),
    },
    Redeposit: undefined,
    Reborrow: undefined,
    Swap: undefined,
    SwapExactIn: undefined,
    Reswap: undefined,
    ReswapExactIn: undefined,
  });
  vesuFirst.push(withdrawInstruction);
  const withdrawIndex = currentIndex;
  currentIndex += 1;

  const redepositInstruction = new CairoCustomEnum({
    Deposit: undefined,
    Borrow: undefined,
    Repay: undefined,
    Withdraw: undefined,
    Redeposit: {
      token: currentCollateral.address,
      target_output_pointer: toOutputPointer(withdrawIndex),
      user: address,
      context: toContextOption(protocolKey, poolKey, targetToken.address),
    },
    Reborrow: undefined,
    Swap: undefined,
    SwapExactIn: undefined,
    Reswap: undefined,
    ReswapExactIn: undefined,
  });
  vesuSecond.push(redepositInstruction);
  currentIndex += 1;

  const borrowAmount = withBuffer(quote.sellAmount, BUFFER_BPS);
  const borrowInstruction = new CairoCustomEnum({
    Deposit: undefined,
    Borrow: {
      basic: { token: targetToken.address, amount: uint256.bnToUint256(borrowAmount), user: address },
      context: toContextOption(protocolKey, poolKey, currentCollateral.address),
    },
    Repay: undefined,
    Withdraw: undefined,
    Redeposit: undefined,
    Reborrow: undefined,
    Swap: undefined,
    SwapExactIn: undefined,
    Reswap: undefined,
    ReswapExactIn: undefined,
  });
  vesuSecond.push(borrowInstruction);
  const borrowIndex = currentIndex;
  currentIndex += 1;

  const reswapInstruction = new CairoCustomEnum({
    Deposit: undefined,
    Borrow: undefined,
    Repay: undefined,
    Withdraw: undefined,
    Redeposit: undefined,
    Reborrow: undefined,
    Swap: undefined,
    SwapExactIn: undefined,
    Reswap: {
      exact_out: toOutputPointer(repayIndex),
      max_in: toOutputPointer(borrowIndex),
      user: address,
      should_pay_out: false,
      should_pay_in: true,
      context: new CairoOption(CairoOptionVariant.Some, avnuData),
    },
    ReswapExactIn: undefined,
  });
  const avnuInstructions = [reswapInstruction];

  instructions.push({ protocol_name: protocolKey, instructions: vesuFirst });
  instructions.push({ protocol_name: protocolKey, instructions: vesuSecond });
  instructions.push({ protocol_name: "avnu", instructions: avnuInstructions });

  return instructions;
};
