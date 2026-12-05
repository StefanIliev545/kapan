# Getting Kapan’s first visitors

**Kapan helps people choose where to lend or borrow, then change the position they opened.** Someone holding USDC can compare lending markets and supply it to a supported venue. Someone borrowing USDC against ETH has a different decision. They can inspect their loan, preview moving the collateral and debt together to another same-chain market, or use part of their collateral to repay. Eligible EVM positions also support orders based on a swap price or a loan-to-value trigger.

Start with a question people can answer in a minute without a wallet. “Which USDC markets on Base would I consider, and why?” The first visit works even for someone who has never borrowed. For a return visit, show the next decision they actually face, whether that is making a deposit, opening a loan or changing one they already have.

| Who to reach | What to offer |
| --- | --- |
| **First audience.** People holding or supplying USDC on Base | A shareable comparison. Expand USDC and compare supply APY and available utilization across two markets. If a reader asks how to supply, show the deposit preview in the matching protocol under Positions. |
| **Next audience.** Borrowers using a supported lending protocol | Lead with the decision the borrower faces. Find their loan and preview a same-chain refinance, a collateral or debt swap, or repayment from collateral, according to the actions that position shows. |

## A ten-day founder launch

| When | Action |
| --- | --- |
| Day 1 | Open the tagged link on a phone. Confirm two comparable USDC rows load and the market-opening event arrives in production analytics. Record the network, asset and two rows with their protocol or vault names. Pick a row with an actionable supply entry on Base for the follow-up demo. Postpone the comparison if the rows are missing. |
| Day 2 | Post the recording from the founder’s X account. Find one recent Base lending discussion where someone asked about USDC rates. Note the protocols readers mention. |
| Days 3–5 | Send the moderator the note below. If invited, answer the original question in the thread, disclose your role and share the comparison. Offer the guide once published if someone asks how to read the figures. [Community comparison](https://kapan.finance/markets?network=base&q=USDC&utm_source=discord&utm_medium=community&utm_campaign=base-usdc) · [Reading guide](https://kapan.finance/blog/how-to-compare-usdc-lending-markets?utm_source=discord&utm_medium=community&utm_campaign=base-usdc) |
| Days 6–8 | Invite a respondent to a five-minute walkthrough. Let them find two markets unaided. Ask “Which would you look into, and what would you check first?” Offer the relevant supplier or borrower demo below. |
| Days 9–10 | Spend twenty minutes reviewing visits, market openings and replies. Choose the next move below. |

### Founder post for X

> Have USDC on Base? I built Kapan so you can compare places to lend it without connecting a wallet. Expand USDC to see supply APY and, where reported, how much of each market’s supply is borrowed. What would you check before choosing one?
>
> https://kapan.finance/markets?network=base&q=USDC&utm_source=x&utm_medium=social&utm_campaign=base-usdc

### Note to a community moderator

> Hi! I build Kapan. I saw the discussion here about comparing USDC lending rates on Base. I can reply with a short screen recording showing how to compare two markets, including where to find utilization. Would that be useful in the thread? Happy to send you the recording first.

Follow the moderator’s preferred format. Leave it there if they decline or don’t reply.

### Founder post for a borrower audience

> Owe USDC and thinking about switching lenders? On supported markets, Kapan can move your debt and collateral together. You can walk through an example before connecting a wallet. What would you need to see before moving your own loan?
>
> https://kapan.finance/?utm_source=x&utm_medium=social&utm_campaign=position-review#position-actions

Use the [20-second illustrative refinance recording](https://github.com/StefanIliev545/kapan/blob/codex/kapan-rendered-review/kapan-refinance-walkthrough.mp4) when readers are already discussing open loans. Show the source and destination, the asset that stays posted, the debt that moves and the fees shown in the preview. In a conversation about leverage, open the Automate example and explain both the trigger and the target. An order still needs a fill.

### Supplier demo, after someone asks how to deposit

> “Here are two markets for the same USDC on Base. This is the protocol and vault I want to inspect. In Positions I’ll choose Base, open that protocol and select Supply for the same asset and market. I can enter an amount and see what my wallet would need to approve. Is this the market you thought you were picking?”

Use your own wallet and a supported market you verified on Day 1. Follow the actual route from the public directory into the app. A source link in Markets can open the external venue. Keep the final approval and signature out of the recording. [Protocol supply entry](../packages/nextjs/components/specific/euler/EulerMarketsSection.tsx)

### Borrower demo, spoken over the screen

> “Here’s a USDC loan backed by collateral. The rates page tells me what another market quotes, but I still need to know what happens to the loan I already have. I’ll open the position, choose Move and check which destination accepts this debt and collateral. Here are the assets that would move and the permissions I’d review. I’ll close the preview here. What else would you need before deciding to move?”

Use a consenting borrower’s position or your own and verify a valid route first. If Move is unavailable, choose a supported repayment preview and describe that action instead. Crop addresses and stop before signing. [Open Positions](https://kapan.finance/app?utm_source=partner&utm_medium=community&utm_campaign=position-review)

## Decide what to repeat

Keep one line per placement with its date, channel, visits, market openings and an anonymous reader remark. In Vercel Analytics, filter tagged Markets pageviews and `Market explored` events by campaign. For the latter, select `network=base`. Each expansion counts, including repeats. The event omits the symbol. Tags persist in the browser session when storage is available. For borrowers, `refinance_modal_open` records the refinance preview. For a repayment walkthrough, use `token_action_modal_open` with `action=repay`. Ask the person whether they found the expected debt and destination. [Attribution rules](../packages/nextjs/utils/campaign.ts) · [Event fields](../packages/nextjs/utils/analytics.ts)

| What happened | Next move |
| --- | --- |
| Little or no traffic | Ask the moderator or a reader where this question actually gets asked. Try one better-matched placement with the same example. |
| Visits arrived, but people struggled to find or interpret the rows | Reproduce the first sticking point on mobile. Fix that instruction or screen and ask the same reader to try again. |
| Independent readers completed the comparison and asked for another asset, network or protocol | Repeat the format for the request you heard twice. Verify that comparison before sharing. |
| A supplier could compare the rows but could not find the same vault in Positions | Record the exact protocol, network and vault where they got stuck. Improve that handoff and have the reader try it again. |
| Borrowers could locate their debt and asked how to change it | Make the next demo about the specific action they requested on a supported position. |

Keep figures out of evergreen copy. If the recording shows rates, label its date, network and displayed unit. Interactive Markets shows lending APY, while the public Rates directory reports APR from selected sources. Describe only the rows that loaded. Rates can change and a displayed rate cannot establish realized savings.


## What to demonstrate in a follow-up

Use these as replies to actual reader questions. Verify the named market, connected account, route and current quote before recording. The links point to the controls and readers behind each claim.

| Reader’s question | Demonstration and limit |
| --- | --- |
| “Why are there two yields on this row?” | In Markets, expand the asset to compare supply and borrow APY, utilization and supplied value where available. A lending rate and a token’s own yield are separate figures. For a Pendle principal token, show its maturity and any quoted implied APY alongside the variable borrowing cost. Vesu V2’s displayed supply yield can include staking and incentive rewards. [Market rows and yield sources](../packages/nextjs/components/markets/useMarketDirectory.ts) · [PT labels](../packages/nextjs/components/common/TokenSymbolDisplay.tsx) · [Vesu yield breakdown](../packages/nextjs/hooks/useVesuV2Assets.ts) |
| “Do I have to unwind my loan myself?” | From Positions, open an eligible position to review moving its debt and collateral to another same-chain market. Depending on the integration, swap collateral or debt, close debt with collateral, start a loan by depositing and borrowing together, or add leverage. Some routes use flash liquidity to bundle steps. A first-use approval may be separate. Eligible leverage routes can quote Pendle conversions. [Positions by network](../packages/nextjs/app/(wallet)/app/page.tsx) · [Refinance](../packages/nextjs/components/modals/RefinanceModal.tsx) · [Combined deposit and borrow](../packages/nextjs/components/modals/DepositAndBorrowModal.tsx) · [Leverage and Pendle quotes](../packages/nextjs/components/modals/MultiplyEvmModal.tsx) |
| “Can I set conditions instead of watching?” | On eligible EVM routes, compare a market swap with a CoW limit order. For leverage automation, set the loan-to-value trigger and target for adding or reducing leverage. Show the difference between an open order, a fill and a cancellation. A trigger does not guarantee a fill or prevent liquidation. [Swap controls](../packages/nextjs/components/modals/common/useDebtSwapConfig.tsx) · [LTV controls](../packages/nextjs/components/modals/LTVAutomationModal.tsx) · [Order status](../packages/nextjs/app/(wallet)/orders/page.tsx) |
| “Can I move wallet funds or pay gas in another token?” | The EVM Wallet section opens a swap or a LI.FI bridge from an eligible token balance. A bridge transfers wallet assets between supported chains. The refinance flow moves a lending position on one chain. On Starknet, the gas selector lists paymaster-supported tokens when available and falls back to STRK. [Wallet actions](../packages/nextjs/components/specific/wallet/WalletSection.tsx) · [Bridge networks](../packages/nextjs/components/modals/BridgeModal.tsx) · [Gas selector](../packages/nextjs/components/GasTokenSelector.tsx) |
| “Can I collect those rewards?” | Explain what the figure measures. The supported Uniswap and Aerodrome liquidity-position views show balances and uncollected fees. Vesu incentives contribute to reported yield. Referral links attribute invitations. Describe these as reporting and attribution. A claim or payout needs its own verified workflow before it belongs in campaign copy. [Liquidity positions](../packages/nextjs/components/lp/LpProtocolView.tsx) · [Referral controls](../packages/nextjs/components/referral/ReferralDropdownSection.tsx) |
