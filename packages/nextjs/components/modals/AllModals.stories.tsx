import type { Meta, StoryObj } from "@storybook/react";
import { TokenActionCard } from "./TokenActionModal";
import { SwapModalShell, type SwapAsset } from "./SwapModalShell";
import { RefinanceModal } from "./RefinanceModal";
import { MultiplyEvmModal } from "./MultiplyEvmModal";

// eslint-disable-next-line @typescript-eslint/no-empty-function
const noop = () => {};

// =============================================================================
// MOCK DATA
// =============================================================================

const tokens = {
  usdc: {
    name: "USDC",
    icon: "/logos/usdc.svg",
    address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831",
    currentRate: 3.5,
    usdPrice: 1.0,
    decimals: 6,
  },
  weth: {
    name: "WETH",
    icon: "/logos/ethereum.svg",
    address: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1",
    currentRate: 2.1,
    usdPrice: 3500,
    decimals: 18,
  },
  wbtc: {
    name: "WBTC",
    icon: "/logos/wbtc.svg",
    address: "0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f",
    currentRate: 0.5,
    usdPrice: 97000,
    decimals: 8,
  },
  dai: {
    name: "DAI",
    icon: "/logos/dai.svg",
    address: "0xDA10009cBd5D07dd0CeCc66161FC93D7c9000da1",
    currentRate: 4.2,
    usdPrice: 1.0,
    decimals: 18,
  },
} as const;

// =============================================================================
// TOKEN ACTION CARD STORIES (Deposit, Withdraw, Borrow, Repay)
// =============================================================================

const tokenActionMeta: Meta<typeof TokenActionCard> = {
  title: "Modals/TokenActions",
  component: TokenActionCard,
  parameters: {
    layout: "centered",
  },
  decorators: [
    (Story) => (
      <div className="w-[500px] max-w-full">
        <Story />
      </div>
    ),
  ],
};

export default tokenActionMeta;
type Story = StoryObj<typeof TokenActionCard>;

// --- DEPOSIT STORIES ---

export const DepositUSDC_Aave: Story = {
  name: "Deposit USDC (Aave)",
  render: () => (
    <TokenActionCard
      action="Deposit"
      token={tokens.usdc}
      protocolName="Aave"
      apyLabel="Supply APY"
      apy={3.5}
      metricLabel="Total supplied"
      before={1000}
      balance={BigInt("5000000000")}
      hf={2.5}
      ltv={45}
      network="evm"
      utilization={65}
    />
  ),
};

export const DepositWETH_Compound: Story = {
  name: "Deposit WETH (Compound)",
  render: () => (
    <TokenActionCard
      action="Deposit"
      token={tokens.weth}
      protocolName="Compound"
      apyLabel="Supply APY"
      apy={2.1}
      metricLabel="Total supplied"
      before={2.5}
      balance={BigInt("1500000000000000000")}
      hf={3.2}
      ltv={35}
      network="evm"
      utilization={55}
    />
  ),
};

export const DepositWBTC_Morpho: Story = {
  name: "Deposit WBTC (Morpho)",
  render: () => (
    <TokenActionCard
      action="Deposit"
      token={tokens.wbtc}
      protocolName="Morpho"
      apyLabel="Supply APY"
      apy={0.8}
      metricLabel="Total supplied"
      before={0.1}
      balance={BigInt("5000000")}
      hf={4.0}
      ltv={25}
      network="evm"
      utilization={40}
    />
  ),
};

// --- WITHDRAW STORIES ---

export const WithdrawUSDC_Aave: Story = {
  name: "Withdraw USDC (Aave)",
  render: () => (
    <TokenActionCard
      action="Withdraw"
      token={tokens.usdc}
      protocolName="Aave"
      apyLabel="Supply APY"
      apy={3.5}
      metricLabel="Total supplied"
      before={10000}
      balance={BigInt("10000000000")}
      hf={2.1}
      ltv={52}
      network="evm"
      utilization={70}
    />
  ),
};

export const WithdrawWETH_Compound: Story = {
  name: "Withdraw WETH (Compound)",
  render: () => (
    <TokenActionCard
      action="Withdraw"
      token={tokens.weth}
      protocolName="Compound"
      apyLabel="Supply APY"
      apy={2.1}
      metricLabel="Total supplied"
      before={5.0}
      balance={BigInt("5000000000000000000")}
      hf={2.8}
      ltv={40}
      network="evm"
      utilization={60}
    />
  ),
};

// --- BORROW STORIES ---

export const BorrowUSDC_Aave: Story = {
  name: "Borrow USDC (Aave)",
  render: () => (
    <TokenActionCard
      action="Borrow"
      token={tokens.usdc}
      protocolName="Aave"
      apyLabel="Borrow APY"
      apy={5.2}
      metricLabel="Total debt"
      before={500}
      balance={BigInt("3000000000")}
      hf={1.8}
      ltv={60}
      network="evm"
      utilization={75}
    />
  ),
};

export const BorrowWETH_Morpho: Story = {
  name: "Borrow WETH (Morpho)",
  render: () => (
    <TokenActionCard
      action="Borrow"
      token={tokens.weth}
      protocolName="Morpho"
      apyLabel="Borrow APY"
      apy={2.8}
      metricLabel="Total debt"
      before={0.5}
      balance={BigInt("2000000000000000000")}
      hf={1.9}
      ltv={55}
      network="evm"
      utilization={68}
    />
  ),
};

export const BorrowDAI_Venus: Story = {
  name: "Borrow DAI (Venus)",
  render: () => (
    <TokenActionCard
      action="Borrow"
      token={tokens.dai}
      protocolName="Venus"
      apyLabel="Borrow APY"
      apy={6.1}
      metricLabel="Total debt"
      before={1000}
      balance={BigInt("5000000000000000000000")}
      hf={2.2}
      ltv={48}
      network="evm"
      utilization={62}
    />
  ),
};

// --- REPAY STORIES ---

export const RepayUSDC_Aave: Story = {
  name: "Repay USDC (Aave)",
  render: () => (
    <TokenActionCard
      action="Repay"
      token={tokens.usdc}
      protocolName="Aave"
      apyLabel="Borrow APY"
      apy={5.2}
      metricLabel="Total debt"
      before={2500}
      balance={BigInt("3000000000")}
      hf={1.5}
      ltv={72}
      network="evm"
      utilization={85}
    />
  ),
};

export const RepayWETH_Compound: Story = {
  name: "Repay WETH (Compound)",
  render: () => (
    <TokenActionCard
      action="Repay"
      token={tokens.weth}
      protocolName="Compound"
      apyLabel="Borrow APY"
      apy={3.1}
      metricLabel="Total debt"
      before={1.2}
      balance={BigInt("2000000000000000000")}
      hf={1.7}
      ltv={65}
      network="evm"
      utilization={78}
    />
  ),
};

// --- RISK SCENARIO STORIES ---

export const LowHealthFactor: Story = {
  name: "Low Health Factor (Danger)",
  render: () => (
    <TokenActionCard
      action="Repay"
      token={tokens.usdc}
      protocolName="Aave"
      apyLabel="Borrow APY"
      apy={5.2}
      metricLabel="Total debt"
      before={5000}
      balance={BigInt("6000000000")}
      hf={1.15}
      ltv={85}
      network="evm"
      utilization={92}
    />
  ),
};

export const HighHealthFactor: Story = {
  name: "High Health Factor (Safe)",
  render: () => (
    <TokenActionCard
      action="Deposit"
      token={tokens.weth}
      protocolName="Compound"
      apyLabel="Supply APY"
      apy={2.1}
      metricLabel="Total supplied"
      before={10}
      balance={BigInt("5000000000000000000")}
      hf={5.5}
      ltv={18}
      network="evm"
      utilization={25}
    />
  ),
};

export const MaxedOutPosition: Story = {
  name: "Maxed Out Position",
  render: () => (
    <TokenActionCard
      action="Borrow"
      token={tokens.usdc}
      protocolName="Aave"
      apyLabel="Borrow APY"
      apy={5.2}
      metricLabel="Total debt"
      before={8000}
      balance={BigInt("500000000")}
      hf={1.25}
      ltv={80}
      network="evm"
      utilization={95}
    />
  ),
};

function fixtureAsset(token: (typeof tokens)[keyof typeof tokens], balance: number, rawBalance: bigint): SwapAsset {
  return {
    address: token.address,
    symbol: token.name,
    icon: token.icon,
    decimals: token.decimals,
    balance,
    rawBalance,
    usdValue: balance * token.usdPrice,
    price: BigInt(token.usdPrice * 100_000_000),
  };
}

const usdc = fixtureAsset(tokens.usdc, 5000, 5_000_000_000n);
const weth = fixtureAsset(tokens.weth, 3.5, 3_500_000_000_000_000_000n);
const wbtc = fixtureAsset(tokens.wbtc, 0.5, 50_000_000n);
const dai = fixtureAsset(tokens.dai, 5000, 5_000_000_000_000_000_000_000n);

function swapStory(
  title: string,
  from: SwapAsset,
  to: SwapAsset,
  amountIn: string,
  amountOut: string,
  fromLabel: string,
  toLabel: string,
): StoryObj {
  const fromAssets = [from];
  const toAssets = [to];
  return {
    name: title,
    parameters: { layout: "fullscreen" },
    render: () => (
      <SwapModalShell
        isOpen
        onClose={noop}
        title={title}
        protocolName="Aave"
        fromAssets={fromAssets}
        toAssets={toAssets}
        selectedFrom={from}
        selectedTo={to}
        setSelectedFrom={noop}
        setSelectedTo={noop}
        fromLabel={fromLabel}
        toLabel={toLabel}
        fromReadOnly
        toReadOnly
        amountIn={amountIn}
        amountOut={amountOut}
        setAmountIn={noop}
        isMax={false}
        setIsMax={noop}
        isQuoteLoading={false}
        slippage={0.5}
        setSlippage={noop}
        isSubmitting={false}
        canSubmit={false}
        submitLabel={title}
        onSubmit={noop}
      />
    ),
  };
}

export const CollateralSwap = swapStory("Collateral Swap", weth, wbtc, "2.5", "0.089", "Swap From", "Swap To");
export const DebtSwap = swapStory("Debt Swap", usdc, dai, "5000", "4985", "Repay Debt", "New Debt");
export const ClosePositionWithCollateral = swapStory(
  "Close Position with Collateral", usdc, weth, "5000", "1.43", "Debt to Repay", "Collateral to Sell",
);

function refinanceStory(protocol: string, debt: SwapAsset, collateral: SwapAsset): StoryObj {
  const position = {
    name: debt.symbol,
    tokenAddress: debt.address,
    decimals: debt.decimals,
    balance: debt.rawBalance,
    type: "borrow" as const,
  };
  const preSelectedCollaterals = [{
    token: collateral.address,
    symbol: collateral.symbol,
    decimals: collateral.decimals,
    amount: collateral.rawBalance,
  }];
  return {
    name: `Refinance from ${protocol}`,
    parameters: { layout: "fullscreen" },
    render: () => (
      <RefinanceModal
        isOpen
        onClose={noop}
        networkType="evm"
        chainId={42161}
        fromProtocol={protocol}
        position={position}
        preSelectedCollaterals={preSelectedCollaterals}
      />
    ),
  };
}

export const RefinanceAaveToMorpho = refinanceStory("Aave", usdc, weth);
export const RefinanceCompoundToAave = refinanceStory("Compound", usdc, wbtc);

const debtOptions = [usdc];

function multiplyStory(collateral: SwapAsset): StoryObj {
  const collaterals = [collateral];
  return {
    name: `Multiply ${collateral.symbol}`,
    parameters: { layout: "fullscreen" },
    render: () => (
      <MultiplyEvmModal
        isOpen
        onClose={noop}
        protocolName="Aave"
        chainId={42161}
        collaterals={collaterals}
        debtOptions={debtOptions}
      />
    ),
  };
}

export const MultiplyWETH = multiplyStory(weth);
export const MultiplyWBTC = multiplyStory(wbtc);
