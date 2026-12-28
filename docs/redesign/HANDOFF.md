# Kapan app redesign: handoff

Everything needed to build the new app UI in `packages/nextjs`. The design direction is final: dark only, honey gold accent, full width on large screens. The landing page is not part of it.

**Design canvas:** https://claude.ai/artifact/WFX7njfZPnSoFw33ZeqgFi (private to Toni). The approved screens are the ones whose names start with "D ·". Rows A, B, C and "Identity options" are earlier explorations, so ignore them.

## How to use this folder

| File | What it's for |
|---|---|
| `index.html` | Browse all 50 screens |
| `screens/*.html` | The screens. Open one in a browser, resize the window, click through it. |
| `screenshots/*-1920.jpg`, `-1280`, `-390` | The same screens at desktop, laptop and phone width |
| `tokens.css`, `tailwind.tokens.js` | Colours, type, sizes and breakpoints, ready for `tailwind.config.js` |
| `icons/` | The token and protocol icons used in the screens |

When this document and a screen disagree about looks, **the screen wins**. When they disagree about behaviour, **this document wins**.

Don't port the screens' markup. It is inline-styled and written for a small viewer (`preview.js`). Do read the `Component` class at the bottom of each dialog: `renderVals()` holds the calculations, limits and exact wording.

Before writing code, read `CLAUDE.md` in the repo root. It asks for existing patterns, existing dependencies and shared components first.

## Rules that must not drift

1. **No functionality is lost.** If something exists in the app and isn't drawn, it stays reachable. See "Still without a screen".
2. **Numbers must be true.** If a price, rate or limit is unknown, show "—" or "No rate". Never fall back to a default. Never show ∞ or green for "unknown".
3. **Gold means one thing:** better for the user, or the one main action. Risk colour means closer to liquidation, blocked or failed. Nothing else is coloured. Best supply and lowest borrow rates are both "better".
4. **The rate line is the identity.** Protocols sit on a line at the position of their rate, and the gold stretch between "you" and "best" is the saving. Use it wherever rates are compared.
5. **Every dialog leads with the outcome** in dollars or health, then the form: "Save $276.74 a year", "Health factor falls to 2.15".
6. **Use the full width.** Don't centre the page in a narrow column. `components/layouts/DashboardLayout.tsx` caps it at 1500px today, and that cap has to go.

## Already changed in the code

The design work turned up wrong risk numbers. These fixes are already in the working copy:

| Fix | Where |
|---|---|
| Health factor uses each market's liquidation threshold, not the borrow limit | `utils/position.ts`, and its callers in `ProtocolView`, `AaveForkProtocolView`, `VenusProtocolView`, `CompoundProtocolView`, `MorphoPositionsSection`, `AlchemixProtocolView`, `DepositAndBorrowModal`, `EulerBorrowModal` |
| Compound header shows real yield and net APY; its 100% borrow button stops at the real limit | `components/specific/compound/CompoundProtocolView.tsx` |
| Refinance health factor describes the new loan, using the destination's real limits | `utils/refinanceHealth.ts`, `hooks/useDestinationLltvs.ts`, `hooks/usePredictiveLtv.ts`, `components/modals/RefinanceModalEvm.tsx`, `RefinanceModalStark.tsx`, `components/modals/refinance/` |

28 tests cover them and pass, but **the full project has not been type-checked or linted**. The tests ran in a separate copy with stand-ins for other files. Before anything else, run:

```bash
yarn next:check-types
yarn quality
yarn workspace @se-2/nextjs test
```

Known gaps, marked with TODO in the code:
- Vesu and Nostra pass no liquidation thresholds, so their health factor reads too high (`utils/position.ts`).
- Refinance ignores collateral or debt already on the destination, and uses standard limits when E-Mode is on (`utils/refinanceHealth.ts`, `hooks/useDestinationLltvs.ts`).

## Screens and the files they replace

Paths are relative to `packages/nextjs`.

### Pages and shell

| Screen | Replaces |
|---|---|
| Header and network switcher (on every page) | `components/AppHeader.tsx`, `components/NetworkFilter.tsx`, `components/common/WalletButton.tsx`, `components/common/MobileNavigationDrawer.tsx` |
| Footer (on every page) | `components/Footer.tsx`, `components/common/SupportBanner.tsx` (its three links move here) |
| `positions` | `app/app/page.tsx`, `components/dashboard/DashboardMetrics.tsx`, `components/ProtocolView.tsx`, `components/specific/*`, `components/SupplyPosition.tsx`, `components/BorrowPosition.tsx`, `components/common/BasePosition.tsx`, `components/positions/*`, `components/lp/*` |
| `positions-no-wallet`, `positions-best-rate`, `positions-pendle` | The same page in other states |
| Wallet block in the side column | `components/specific/wallet/WalletSection.tsx`, `WalletHoldingsList.tsx` |
| `markets` | `app/markets/MarketsPageContent.tsx`, `components/markets/*` |
| `orders` | `app/orders/page.tsx`. Its detail column is `app/orders/[orderHash]/page.tsx`, so keep that URL working. |
| `wallet-menu`, `wallet-menu-views` | `components/scaffold-eth/RainbowKitCustomConnectButton/*`, `components/referral/ReferralDropdownSection.tsx` |
| `orders-panel` | `components/common/PendingOrdersDrawer.tsx` |
| `states`, `states-pendle` | `components/common/BalanceError.tsx`, `ErrorDisplay.tsx`, `ProtocolSkeleton.tsx`, `BalanceSkeleton.tsx`, `TransactionStatus.tsx` |

### Protocols and Starknet

| Screen | Replaces |
|---|---|
| `markets-morpho` | `components/specific/morpho/MorphoMarketsSection.tsx`, `components/common/TablePagination.tsx` |
| `markets-aave-compound-euler` | `common/CrossTopologyMarketsSection.tsx` (Aave, Spark, ZeroLend, Venus), `compound/CompoundMarketsSection.tsx`, `euler/EulerMarketsSection.tsx`, all in `components/specific` |
| `e-mode` | `components/specific/aave/EModeToggle.tsx` |
| `venus` | `components/specific/venus/VenusProtocolView.tsx`, `VenusMarketEntry.tsx` |
| `euler`, `euler-add-collateral` | `components/specific/euler/EulerProtocolView.tsx`, `components/modals/AddEulerCollateralModal.tsx` |
| `alchemix`, `alchemix-loop` | `components/specific/alchemix/*`, `components/modals/AlchemixMultiplyModal.tsx` |
| `starknet`, `starknet-states` | `components/specific/vesu/*`, `nostra/*`, `components/scaffold-stark/CustomConnectButton/*`, `components/GasTokenSelector.tsx`, `GasTokenComponent.tsx`, `modals/stark/ClosePositionModalStark.tsx` |
| `starknet-refinance` | `components/modals/RefinanceModalStark.tsx` |

The other dialogs in `modals/stark` use the same screens as their EVM versions, without Market / Limit, flash loan choice or smart account batching.

### Smaller pages

| Screen | Replaces |
|---|---|
| `rates`, `rates-network`, `rates-token` | `app/rates/page.tsx`, `[chain]/page.tsx`, `[chain]/[token]/page.tsx`, `components/common/TrustStrip.tsx` |
| `info` | `app/info/InfoPageContent.tsx` |
| `about` | `app/about/AboutPageContent.tsx` |
| `contracts` | `app/contracts/ContractsPageContent.tsx` |
| `blog`, `blog-article` | `app/blog/BlogContent.tsx`, `[slug]/BlogPostContent.tsx` |
| `license-privacy` | `app/license/page.tsx`, `app/privacy/page.tsx`. Keep two URLs; the switch at the top is two links. |

Keep all metadata, structured data and `revalidate` settings on these pages. Search traffic lands on them.

### Dialogs

All of them sit in one new shell that replaces `components/modals/BaseModal.tsx` and `SwapModalShell.tsx`.

| Screen | Replaces (in `components/modals`) |
|---|---|
| `refinance`, `refinance-collateral` | `RefinanceModalEvm.tsx`, `RefinanceModalStark.tsx`, `refinance/*` |
| `move-supply`, `move-supply-loan` | `MoveSupplyModal.tsx` |
| `deposit-and-borrow` | `DepositAndBorrowModal.tsx`, and the pickers in `EulerBorrowModal.tsx` |
| `deposit`, `withdraw`, `borrow`, `repay` | `TokenActionModal.tsx` with `DepositModal.tsx`, `WithdrawModal.tsx`, `BorrowModal.tsx`, `RepayModal.tsx` |
| `close-position` | `CloseWithCollateralEvmModal.tsx` → `ClosePositionModalV2.tsx` |
| `swap-collateral` | `CollateralSwapModal.tsx` → `CollateralSwapModalV2.tsx` |
| `swap-debt` | `DebtSwapEvmModal.tsx` → `DebtSwapModalV2.tsx` |
| `swap-wallet` | `WalletSwapModal.tsx` → `WalletSwapModalV2.tsx` |
| `loop`, `loop-pendle` | `MultiplyEvmModal.tsx` |
| `automation` | `LTVAutomationModal.tsx` |
| `bridge` | `BridgeModal.tsx` |
| `pick-a-token` | `TokenSelectModal.tsx`, `common/SearchableTokenPicker.tsx` |
| `review-moves` | New. Opens from "Review 3 moves" on Positions. |

The hooks and transaction code behind these stay. This is a UI change.

## Layout

One responsive layout, no separate mobile site. Resize a screen to see it move.

| Window | Page | Dialogs |
|---|---|---|
| Under 760px | One column. Logo, network and address at the top; Positions, Markets, Orders in a bar at the bottom. | Sheet from the bottom, 72px of page still visible |
| 760–1599px | One column, full header, 24px gutters | Centred. 600px wide, Refinance 880px. |
| 1600px and up | Edge to edge, 36px gutters, sticky header. A 460px right column holds the wallet and unused protocols. | Fill the right column. No dimming: positions stay visible and scroll on their own. |
| 2200px and up | 48px gutters, 540px right column, positions in two columns | Same |

- Two exceptions to the dialog column: the wallet menu is a popover under the address from 760px up, and the orders panel is a drawer from the right between 760 and 1599px.
- In a sheet or the right column, the main button sticks to the bottom and the form scrolls under it.
- The phone bar is drawn at the end of the page in the screens. In the app, pin it to the bottom of the window.
- The wallet block and "No position yet" list switch layout by **their own width** (container queries), not the window's. They look different at 460px in the side column and at full width below.
- From 1600px, Markets shows the list on the left and the selected token on the right. Below that, the detail opens inside the row.
- `wallet-menu-views` is a reference sheet, not a responsive screen.

## Tokens

`tokens.css` lists every value with its contrast. The main ones:

| Role | Value |
|---|---|
| Page / card / raised | `#0E1110` / `#151918` / `#262C29` |
| Text / muted | `#ECEFEA` / `#98A19B` |
| Accent / text on accent | `#F2C572` / `#1A1406` |
| Risk / warning sentence | `#F0A396` / `#F2B0A4` |
| Radius: card / box / dialog | 24 / 20 / 32px. Buttons are half their height. |
| Control height: small / main / dialog button | 44 / 52 / 60px |

**Type.** Familjen Grotesk for headings and headline numbers, Figtree for everything else. Tabular numbers everywhere. Load both with `next/font/google` as `--font-familjen` and `--font-figtree`.

| Use | Size | Font |
|---|---|---|
| Hero headline | 46px (50 from 2200, 32 on phones), weight 500, tracking −0.02em, line height 1.1 | Familjen |
| Dialog headline | 27–40px, scales with the dialog | Familjen |
| Amount input | 34–44px, scales with the dialog | Familjen |
| Rate, large / small | 30 / 20px | Familjen |
| Card title | 22px, weight 500 | Familjen |
| Values | 17–20px | Figtree |
| Body | 15px | Figtree |
| Labels, captions | 14px, muted. Nothing that carries meaning goes smaller. | Figtree |

**Keep the landing page safe.** It shares the only daisyUI theme, `kapan`. Don't edit that theme. Add `kapanApp` from `tailwind.tokens.js` as a second one (it also exports `extend` for `theme.extend` and `screens` for `theme.screens`), and put `data-theme="kapan-app"` and the `kapan-app` class on the app's own pages. The header and orders panel render outside `DashboardLayout`, in `ScaffoldEthAppWithProviders.tsx`, so they need it too. Add the new theme to the `darkMode` selector in `tailwind.config.js`.

`styles/globals.css` hides every scrollbar and puts a shadow on every `.btn`. The new dialogs scroll inside the side column, so give them a thin visible scrollbar.

## Components to build

| Component | Notes |
|---|---|
| **RateLine** | Horizontal from 760px, vertical below. Place each protocol by its rate. Leave 17% of the range empty at both ends. If two would touch, put their labels on opposite sides of the line, then nudge the circles apart. Sizes: you and best 60px with a 3px ring, others 48px with a 1px ring. The logic is in `across()` and `down()` in `screens/refinance.html`. |
| **LtvBar** | 10px high. **The end of the bar is liquidation**, not 100%. Solid part stays, tinted part is what this action changes: gold when it gets safer, grey when it adds risk, risk colour when tight. A tick marks the borrow limit or the auto-deleverage point. |
| **MaturityLine** | Value today → value at maturity, days left in the middle. Pendle only. |
| **DialogShell** | The three dialog modes above, plus title, protocol line, close button, headline and sticky footer |
| **AmountBox** | Label, balance on the right, large input, token or token picker, dollar value, 25% / 50% / Max |
| **Segment** | Two or three-way switch: Market / Limit, Supply / Borrow |
| **LimitBox** | Price, distance from market, "Market" reset, number of steps |
| **RouteRow** | Collapsed line "Balancer V2, Kyber, 0.5%". Opens to slippage, router and flash loan. |
| **HowItWorks** | Collapsed, numbered steps |
| **PositionCard** | You supply on the left, you owe on the right, side by side when there's room. Extra positions collapse to one row. |
| **ProtocolHeader** | Balance, 30-day yield, net APY, positions or LTV, Markets, collapse |
| **RatesTable** | One component for every protocol. Columns are optional: collateral accepted, TVL, utilization, rate track, supply, borrow, LTV, collateral switch, actions. Below 760px **of its own width** it keeps two number columns and a chevron that opens the rest. |
| **RateTrack** | Inside RatesTable. 0% to 8%, gold dot for what you earn, white ring for what you pay. Higher rates stop at the right edge. |
| **CollateralSwitch** | 52 × 32px, `role="switch"`, always with "Counts as collateral" or "Not collateral" beside it. On phones the words drop in the table but stay in the position card. |
| **TokenIcon** | Fully round. ETH and WETH need the light plate, or they vanish on dark. |

daisyUI and Radix Themes are both in the project. Reuse their behaviour (dialog, select, checkbox, switch, slider) and restyle it. Don't add another UI library.

## Behaviour

### Main button

It always says what will happen, with the amount: "Repay 3,000.00 USDC", "Move 27,400 USDC to Venus". When it can't be pressed, the label is the reason.

| State | Button | Also |
|---|---|---|
| No amount | "Enter an amount" (disabled) | |
| Over balance | "Not enough USDC" (disabled) | "You have 3,240.55 USDC in your wallet." |
| Over the borrow limit | "Over your limit" (disabled) | The most you can borrow, as a number |
| Limit order | "Place limit order" | |
| Waiting for the wallet | "Confirm in your wallet" (disabled) | Inputs keep their values |
| Done | The dialog becomes a result: "Repaid 3,000.00 USDC", Close, Transaction link | |
| Failed | "Nothing was moved", the reason, Try again, Transaction link | See `states` |
| Wrong network | "Switch to Base". Say the amount is kept, and keep it. | See `states` |

### When to warn

| Condition | What happens |
|---|---|
| Health factor below 1.25 | Number and bar turn risk colour. "This leaves you close to liquidation." |
| Health factor below 1.10 | "This leaves almost no room before liquidation." |
| Passes the auto-deleverage point | Say that automation would start selling |
| Loop: under 6% room (8% for Pendle) | "A 4.2% drop of wstETH against WETH would liquidate this." |
| Refinance: health factor lower than today | Risk colour, one sentence saying why |
| Refinance: remaining loan below 1.05 | Blocked. Say how much collateral to leave. |
| Swap debt to a non-dollar token | Say that what you owe moves with the exchange rate |

### Refinance collateral

- By default, collateral moves in the same share as the debt. Moving 73% of the loan moves 73% of each token.
- Once the user types an amount, keep theirs. "Match the debt again" goes back.
- Morpho takes one collateral per loan. Switch the checkboxes to single choice and show the market picker.
- Tokens the destination doesn't accept stay in the list, disabled, with the reason.

### Review moves

1. A list of every loan that can get cheaper, biggest saving first, all ticked. The headline is the sum of the ticked ones.
2. One move at a time, with its own numbers and its own transaction. "Skip this one" goes to the next.
3. "Change amount, collateral or route" opens `refinance` for that loan and comes back here.
4. **When several loans land on Aave, Venus or another pooled protocol, they become one position.** The health factor in step 2 includes everything already moved, and a line says so.
5. Read the rates again before each step. If a move no longer saves money, say so and preselect Skip.

### Protocol markets

- Tables open under the protocol's name, above its positions.
- Morpho: search, collateral and loan filters (several at once, with ETH / BTC / Stables shortcuts), low liquidity, sorting, pages. The screen shows 10 rows a page; keep the app's `pageSize`. Changing a filter goes back to page 1.
- **Morpho shows two different yields.** "Collateral earns" is what the Supply button gives you. "Lenders earn" is paid to people who lend the loan token, and Kapan doesn't offer that there. Today both are mixed under "Earn". See "Fix in the code".
- The gold number is the best in the visible list.
- Aave, Spark, ZeroLend and Venus tables have no row buttons, as today. Supply and loop sit under the table.
- Euler has the same Asset and Collateral filters as Morpho. The screen only draws the search box.

### E-Mode

- Selecting a category only previews it. The transaction starts from the main button. Today one click sends it.
- Work out whether the loan fits from `borrowableBitmap` in `hooks/useAaveEMode.ts`. If it doesn't, name the token to repay and disable the button.
- The new limit counts the category's threshold only for tokens in its `collateralBitmap`. Other tokens keep their own.
- If the transaction still fails, keep the choice and show the error above the button.

### Venus collateral

| Turning a token off would leave | What happens |
|---|---|
| Health factor 1.25 or more | Straight to the wallet |
| 1.00 to 1.25 | Ask first, with both numbers |
| Below 1.00 | Not possible. Say how much to repay. |

The question appears directly under the switch that was pressed, never at the top of the page. Turning a token on never asks. LTV, limit and health factor count only tokens that are on.

### Euler sub-accounts

- One card per sub-account, main first. Name the others "Sub-account 1", "Sub-account 2" from the index in the last byte of the address, and show the short address.
- Automation, LTV and liquidation belong to a sub-account, not to Euler as a whole.
- With a loan the button is "Add collateral" and lists only what that loan accepts and doesn't hold yet. Without one it is "Add supply" and lists every vault. Tokens in the wallet come first.
- Swap debt moves the loan to a new sub-account. Say so in `swap-debt` when the protocol is Euler.

### Alchemix

- "You can repay" is debt minus `earmarked`. "Being repaid for you" is `earmarked`. Balance and net APY leave the earmarked part out, as today.
- Write "None" for interest, not 0.00%.
- Transmuter rows are read-only in Kapan. "Claim on Alchemix" links out. At 100% they say "Matured".
- Automate is switched off in the code because CoW rejects the orders, so it isn't drawn.
- In the loop, alUSD trades under a dollar, so the top of the slider can end above the 90% limit. The button then says why.

### Starknet

- The gas token sits next to the wallet and only shows on Starknet. Disable tokens with no balance.
- Pool chips change the rate table and the Deposit button. Positions always list every pool that has one.
- Refinance lists protocol and pool together, cheapest first, including ones that cost more.
- Liquidation limits aren't passed yet, so show LTV without a bar, and "Not available on Starknet yet" for health factor.
- If any pool fails to load, hide the total instead of showing a partial one.
- Vesu's collateral can't be moved alone, and Nostra has no loop or swap. Those actions are missing on purpose.

### Smaller pages

- `rates` now shows the numbers. The current page only links to them, so load `getChainRates` for the five networks on the server.
- The slider in `rates-token` uses that page's own cheapest and most expensive loan. Hide it when there is only one market.
- Blog covers are drawn from the rate line instead of the current cartoons. Posts can still have their own `coverImage`.
- `info` is one page you scroll normally. The full-screen snapping and scrambled letters are gone.
- The footer has two new links, "How it works" and "About". On phones the same links sit at the bottom of the wallet menu.

### Rates in the hero

| Situation | Headline |
|---|---|
| A cheaper loan exists | "Your debt costs $2,355 a year. It could cost $1,919." |
| Already cheapest | "You already have the best rate." |
| Supply only | "Your supply earns $735 a year. It could earn $793." (behind `move-supply`) |
| Pendle position | "PT-reUSD should earn you $679 by 20 May." |
| No wallet | "Same loan. Four different prices." with a small calculator on real rates: see `positions-no-wallet` |
| Connected, nothing there | "No positions on Linea": see `states` |

## Calculations

| Number | How |
|---|---|
| Saving a year | debt × (your APR − best APR), same token and network. **Count a destination only if it accepts the user's collateral.** |
| Health factor | Σ(collateral value × its liquidation threshold) ÷ debt |
| Liquidation price | debt ÷ (amount × threshold). Only with one collateral. With several, show the liquidation LTV instead. |
| Net APY on a loop | supply APY × leverage − borrow APR × (leverage − 1) |
| PT price | (1 + fixed APY) ^ (−days ÷ 365), in units of the underlying. Matches `calculateFixedApy` in `hooks/usePendlePTYields.ts`. |
| PT break-even rate | yield left to maturity ÷ (debt × days ÷ 365) |
| Next 30 days | yearly amount × 30 ÷ 365 |

PT positions show two rates: "Fixed APY" is today's market rate, "You locked in" is the rate at purchase. `hooks/useExternalYields.ts` currently merges them: `apy` is the entry rate when known, otherwise the market rate. To show both, pass the market rate through separately and read the entry rate from `metadata.entryApyPercent`. Pendle has no entry rate for PTs held inside a lending protocol such as Morpho, **so "You locked in" will often be missing. Hide the field then.**

## Wording

- Sentence case. Short sentences. No exclamation marks.
- Dollars to the cent. In the hero, whole dollars.
- Token amounts: 2 decimals, or 4 when below 1. Rates: 2 decimals.
- Minus sign is "−", not a hyphen.
- Say what happens in plain words first, the protocol term second.
- Names changed on purpose: "Loop" (was Multiply), "Steps" (was Chunks), "Automate" with "Deleverage" and "Leverage" (was ADL and auto-leverage).
- Long token names truncate with an ellipsis and keep the full name in the title. Amounts never truncate; reduce the type size instead.

## Accessibility

- All text is at least 4.5:1. Muted text is the floor, so don't lighten the surfaces or dim it with opacity.
- Everything tappable is at least 44 × 44px.
- Dialogs: `role="dialog"`, labelled by their title, focus moves in on open and back on close, Esc closes. Below 1600px add `aria-modal` and trap focus. In the side column the page stays usable, so do neither.
- Warnings use `role="status"`, so they're read out while typing.
- The rate line and LTV bar need a text version, for example "You pay 4.95 percent on Morpho, Venus charges 3.94 percent".
- Never rely on colour alone. "Selected", "Matured" and "Healthy" are always written.
- Icon-only buttons need a name: "Swap USDC", not "Swap".
- `app/layout.tsx` sets `maximumScale: 1`, which blocks pinch zoom on phones. Remove it.

## Motion

None was designed. Keep it quiet: 150–200ms ease-out for hover, dialogs and expanding rows, no motion on numbers, and respect `prefers-reduced-motion`. Treat this as a suggestion.

## Still without a screen

| Missing | Where it is today | Until then |
|---|---|---|
| Aerodrome and Velodrome with an active position | `components/specific/aerodrome/*`, `components/lp/*` | Use the Uniswap card from `positions` |
| Spark and ZeroLend | `components/specific/spark/*`, `common/AaveForkProtocolView.tsx` | Same as Aave, with their own name and logo |

In `markets`, the search, filters, sorting and row opening are drawn but don't respond. Keep today's behaviour from `MarketsGrouped.tsx`.

## Fix in the code

Found while designing. None of these are changed yet.

1. **Morpho's "Max Loop" is too optimistic for tokens with no yield of their own.** `MorphoMarketsSection.tsx` falls back to the market's `supplyApy`, which lenders get, not collateral. For cbBTC / USDC it should use 0%. With the screen's rates that is −28.36% instead of about +1.32%.
2. The same table's "Earn" column shows the lender rate next to a Supply button that adds collateral.
3. `app/license/page.tsx` still contains `[LEGAL ENTITY OR PROJECT TEAM]`, `[ORG/REPO NAMES]`, `[LEGAL ENTITY]` and two stray "+1" lines. They are highlighted in the screen.
4. `app/privacy/page.tsx` says the display theme (light or dark) is stored. The new app is dark only.
5. `app/info` lists six networks and six protocols. The app also supports Unichain, Plasma, Spark, Euler and Alchemix. The screen shows the longer list.
6. `public/logos/vesu.svg` has a wrong `viewBox`, so the logo is tiny and cut off. Use `icons/vesu.svg`.

## Decisions still open

1. **Is `review-moves` right?** It didn't exist before: the button had nothing behind it. It is a proposal, not something Toni has approved yet.
2. **Where "Max" stops** in Withdraw and Move supply. Drawn: right at liquidation (1.00), with a warning. Suggestion: stop at 1.10 and let people type more.
3. **One set of health factor colours.** Today `TokenActionModal` turns green at 4 and Refinance at 2. The design has no green: it only flags below 1.25.

## Suggested order

1. Run the checks above and commit the fixes on their own.
2. Tokens, fonts, new theme, page frame, header, footer, phone bar.
3. RateLine, LtvBar, AmountBox and DialogShell as shared components, each with a Storybook story.
4. Deposit, Withdraw, Borrow and Repay, to prove the shell in all three modes.
5. Positions page, in all its states.
6. Refinance, then the other dialogs.
7. Markets, Orders, wallet menu, orders panel.
8. RatesTable, then the protocol sections: Morpho, Aave family with E-Mode, Venus, Compound, Euler, Alchemix.
9. Pendle.
10. Starknet.
11. Review moves.
12. The smaller pages.

A step is done when it matches the screenshots at 390, 1280 and 1920, nothing scrolls sideways, every state in "Main button" works, and `yarn agent:postflight` passes.

## What's real in the screens

Real: contract addresses, the blog article, the license and privacy text, FAQ and About text. Also real, but read from the live app while designing, so they will have moved: the Markets page, the rates before connecting, USDC rates on Base, Arbitrum and Ethereum, and PT-reUSD's 8.29% and 6.59%.

Made up: all balances, positions, orders, bridge quotes and addresses, PT-sUSDe rates, Morpho's other market rates, Venus's 2.33% on wstETH, most collateral limits, E-Mode categories, and nearly every rate in the protocol tables, Starknet, Alchemix and `/rates`. **Never copy a number from a screen into the code.**
