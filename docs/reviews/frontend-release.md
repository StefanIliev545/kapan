# Frontend release review

## Release decision

The dependency lock now resolves Next.js and its bundle analyzer to 16.5.0. GitHub Actions generated the lockfile and completed an immutable install. The original 16.1.6 release is affected by the published denial-of-service advisory. Production promotion still requires the wallet, provider and data checks below, plus rotation of the previously exposed RPC credential. [Verified dependency resolution](https://github.com/StefanIliev545/kapan/actions/runs/47527575451) · [Next.js advisory](https://github.com/vercel/next.js/security/advisories/GHSA-q4gf-8mx6-v5v3)

The changes cover the web app, its APIs and its build pipeline. Deployed interfaces, Solidity, Cairo and deployment addresses remain under their existing release process. The comparison used revision `f556ecb6`.

## Verified preview

The Linux production build for the completed frontend ran Next.js 16.5.0. All 659 frontend tests and five Chromium checks passed. Four opt-in live Pendle tests were skipped. ESLint reported 391 warnings and zero errors. Webpack compilation took 18.3 seconds on that runner. The browser checks include a no-JavaScript discovery journey, phone overflow checks at 320 and 390 pixels, a comparison with live kapan.finance and a 20-second illustrative refinance recording. [Frontend CI](https://github.com/StefanIliev545/kapan/actions/runs/47535786077) · [Browser capture archive](https://github.com/StefanIliev545/kapan/actions/runs/47535786077/artifacts/15939049704)

| Initial route assets, KiB gzip | Original JS | Preview JS | Original CSS | Preview CSS |
| --- | ---: | ---: | ---: | ---: |
| Home | 860.9 | 187.1 | 111.6 | 31.1 |
| Markets | 869.7 | 767.2 | 111.6 | 108.8 |
| Positions | 854.3 | 755.4 | 111.6 | 108.8 |
| Rates | 840.3 | 185.0 | 111.6 | 25.9 |

These figures count the external assets referenced by the generated HTML. Production field timing and conversion data remain separate measurements.

## Deeper production review

Integrated the subsequent changes on `main` through `ed5c8bee`, including external and optional Privy email wallets. The wallet flow uses the active provider configuration for transaction receipts and keeps the selected network and account attached to each quote. The workspace header exposes Positions, Markets and Orders on mobile and desktop.

| Area traced | Changes and remaining limits |
| --- | --- |
| EVM lending and wallet actions | Traced deposits, borrowing, repayments, withdrawals, swaps and the combined deposit/borrow flow. Removed guessed output minimums and stale executable quotes. Approval and execution check the router, value, wallet, network and current input. Zero-decimal tokens and partial repayments have dedicated cases. |
| Portfolio valuation | Traced Aave and its forks, Compound, Morpho, Euler, Alchemix and Venus. Isolated collateral-only and supply-only positions remain visible. Missing conversion or price data produces partial valuations. The dashboard identifies contributing sources. |
| Starknet positions and actions | Vesu enumerates the collateral windows in each pool, uses the selected pool in deposit flows, and verifies prepared call data and delegation before enabling execution. Nostra preserves the last usable totals on read errors. Its deployed reader exposes only one balance when a wallet holds both ordinary and interest-bearing variants of a collateral asset. That case needs contract-phase review. |
| Market and swap APIs | Followed 22 endpoints outside the earlier orders, referrals, bridge and webhook review. Euler vault discovery now uses the published V3 service and known vault metadata. Morpho preserves exact raw amounts. Price and swap handlers validate units and identity and preserve upstream failure status. |
| Code reachability and assets | The frontend Knip file scan identified no remaining orphan files after 36 retired files were removed. All 428 public asset paths were preserved. Re-encoding 23 images saved 1,611,001 bytes with decoded pixel equivalence. Storybook uses production components for the seven rewritten modal scenarios and retains 134 stories. |
| Tooling | Restored the missing Forge submodule mapping for CI checkout without changing its pinned commit. Fixed the pre-commit executable bit, propagated failed quality checks to callers and replaced shell-interpolated Storybook capture commands. Remaining strict static-analysis findings need individual review. |

## What the public examples demonstrate

The homepage follows an existing loan through changes the wallet can actually request. The refinance flow repays the source loan using temporary liquidity, moves the selected collateral and opens replacement debt in a compatible market on the same chain. The closing flow can sell some of the posted collateral to repay debt. EVM position rows expose these actions when the protocol and deployment support them. [Refinance flow](../../packages/nextjs/components/modals/RefinanceModalEvm.tsx) · [Position actions](../../packages/nextjs/components/ProtocolView.tsx) · [Router](../../packages/hardhat/contracts/v2/KapanRouter.sol)

Eligible EVM positions can also request orders that sell collateral to reduce debt above a chosen loan-to-value threshold or borrow to add collateral below one. Execution depends on the position, liquidity and a fill. A price-limited order specifies acceptable exchange terms. [Automation UI](../../packages/nextjs/components/modals/LTVAutomationModal.tsx) · [Deleverage condition](../../packages/hardhat/contracts/v2/triggers/LtvTrigger.sol) · [Leverage condition](../../packages/hardhat/contracts/v2/triggers/AutoLeverageTrigger.sol) · [Exchange terms](../../packages/hardhat/contracts/v2/triggers/LimitPriceTrigger.sol)

On Starknet, the router builds a flash-funded move between supported Vesu and Nostra positions. The Vesu position view also exposes collateral changes, debt changes and closing with collateral for eligible pairs. The wallet flow composes permissions and router calls. The destination pool and quote still matter. [Starknet router](../../packages/snfoundry/contracts/src/gateways/RouterGateway.cairo) · [Refinance hook](../../packages/nextjs/hooks/useStarknetMovePositionLegacy.ts) · [Vesu actions](../../packages/nextjs/hooks/useVesuSwitch.ts)

The EVM unit job now exercises the current conditional-order manager and handler for registration, mixed-decimal buy and sell amounts, cancellation, validity and settlement through completion. The previous run passed 24 cases and failed to set up three suites for the retired manager. The replacement and the original source revision are documented under the tests. The separate main-push fork job still mixes Base and Arbitrum fixtures. Six suites request retired factories during setup, and the Morpho ADL file retains a historical settlement case. The current Morpho fixtures now call the deployed trigger and handler interfaces. Live fork acceptance still requires the correct archive network and block. [Current contract tests](../../packages/hardhat/test/README.md)

The Starknet job uses Scarb 2.12.0, matching the project development image and the Cairo compiler version in the Sierra headers of three deployed gateway classes checked by hash (Avnu, Nostra and Ekubo). The manifest, lock, six test imports and production Cairo sources retain their original contents. A trial with Scarb 2.9.4 and its compatible Forge test library resolved dependencies but could not compile the gateway code. [Compiler investigation](https://github.com/StefanIliev545/kapan/actions/runs/47534017903/job/145717307435) · [Development image](../../.devcontainer/Dockerfile) · [Historical compiler change](https://github.com/StefanIliev545/kapan/commit/1c83c37918e1808c5403ec09917b09a97c546f91)

The first full archive run exposed four failing test fixtures. Two AVNU swap tests contained quotes recorded at block 2,205,419 and had drifted to a different block. Those two cases now select their recorded block and retain the original limit amounts. The two debt-move tests now register their ETH collateral with the newly deployed Vesu fixture before reading its positions. The exact-input test now requires the precise wallet debit. The exact-output test checks the wallet debit against the recorded quote cap as well as the instruction cap, and requires the precise USDC credit. The private RPC failed its version check, so CI can use a public v0.9 archive for these read-only fork tests. [First full archive run](https://github.com/StefanIliev545/kapan/actions/runs/47535150712/job/145720798245) · [Original AVNU quote fixtures](https://github.com/StefanIliev545/kapan/commit/181671b762f3b0eb04d68b28ede2aad2aeef40b1)

The repaired run passed all 35 EVM unit tests and all 30 enabled Starknet fork tests. Six Starknet cases were already marked ignored. The exact-input swap debited 0.01 ETH for 45.278677 USDC at its historical block. The exact-output swap credited 100 USDC within its recorded input cap. [Contract CI](https://github.com/StefanIliev545/kapan/actions/runs/47535786015)

## What to validate before promotion

| Area | Evidence to collect |
| --- | --- |
| Browser | Check the production Playwright run and compare the rendered desktop and phone examples. On a real mobile device, check wallet selection, connect/disconnect and a return visit. Compare field loading and interaction measurements by route with a consistent device mix. |
| Wallets | On staging, exercise EVM sequential and batched approvals, Starknet fee/payment paths, rejection, replacement, revert and confirmation timeout. Verify that only successful receipts advance dependent steps. |
| History | Use a staging PostgreSQL database for concurrent registrations and replayed fills. Check signed Alchemy delivery against finalized blocks. Verify both legs of a completed bridge through LI.FI. Provider retries should converge on the same history record. [Order reconciliation](../app-spec.md) |
| Rates | Sample one supported market per protocol on the same network and block. Compare APR/APY conventions, available liquidity and partial outages. Confirm the UI distinguishes a missing quote from a zero quote. |
| Operations and policy | Rotate and restrict the Alchemy key previously embedded in the frontend. The legacy contract tooling and Git history still contain it. Confirm webhook signing keys, controller details, retention, backups and deletion procedures against the actual deployment. |

At the pre-audit PR revision `abf7211`, integration verification included the upstream email wallet. TypeScript passed. The frontend suite passed 630 tests across 92 suites and skipped four opt-in live Pendle tests. Linux measured 187.1 KiB of initial gzip JavaScript on the homepage. [Pre-audit CI](https://github.com/StefanIliev545/kapan/actions/runs/47531456491) A local webpack build using the previously installed 16.1.6 runtime completed; it referenced 175.8 KiB gzip JavaScript on the homepage, 765.6 on Markets and 753.0 on Positions. These figures predate the final optional-SDK build guard and editorial update. The PR's Linux frontend checks and Vercel preview exercise the new 16.5.0 lockfile.

## First-pass measurements

These measurements compare the original checkout and the first pass, before integrating upstream email wallets and the second round of changes. The table shows KiB of compressed JavaScript and CSS referenced by each route's generated HTML. The homepage, rates, guide and blog load independently of the wallet providers. The interactive markets, positions and orders screens still load both wallet stacks.

| Route | Original JS | Revised JS | Original CSS | Revised CSS |
| --- | ---: | ---: | ---: | ---: |
| Home `/` | 860.9 | 173.2 | 111.6 | 28.7 |
| Rates `/rates` | 840.3 | 173.7 | 111.6 | 27.3 |
| Guide `/info` | 849.1 | 176.1 | 111.6 | 27.3 |
| Blog `/blog` | 842.8 | 174.7 | 111.6 | 27.3 |
| Markets `/markets` | 869.7 | 827.4 | 111.6 | 110.2 |
| Positions `/app` | 854.3 | 813.6 | 111.6 | 110.2 |
| Orders `/orders` | 849.2 | 811.4 | 111.6 | 110.2 |

The original accommodated webpack build took 142.64 seconds. The revised build took 125.56 seconds with an empty webpack cache. A repeat after removing six unused component and hook files took 82.60 seconds. Compilation alone took 90, 78 and 25.7 seconds respectively. The original attempted live market reads during the build. The revised build generated 31 pages with rate details fetched on demand. See the measurement conditions below.

| Verification | Result |
| --- | --- |
| Frontend tests | The original run had nine failing suites and 35 failed tests. All 68 revised suites passed with 534 tests. Four opt-in live Pendle checks were skipped. |
| TypeScript and ESLint | The frontend typecheck passed. ESLint reported zero errors and 412 warnings. CI enforces that warning ceiling. Class ordering runs separately from the main lint command. |
| Dependency structure | The alias-aware check found 32 runtime cycles at the original revision and zero across 742 revised modules. The lockfile has 43 fewer package entries. The offline immutable Yarn install passed with peer warnings. |
| Component duplication | 2.94% of component lines were duplicated under the configured detector. The CI ceiling is 5%. |
| Search and navigation | Checked one main heading and matching canonical and Open Graph URLs on 13 public pages. All 224 same-site link and image references resolved to an asset or configured route. The sitemap had 18 distinct entries. Positions and Orders both emitted `noindex`. |
| Regression checks | The size gate requires the home, rates, guide and blog pages to prerender with at most 220 KiB of initial gzip JavaScript and 40 KiB of CSS each. The browser suite defines three tests for discovery links and mobile widths. Local verification covered generated HTML and test discovery. |

The initial repository-wide Knip scan flagged 12 files and 681 exports across workspaces. The follow-up frontend reachability check cleared the orphan files. Contract-tooling findings, public module exports, the wallet bundle size and remaining lint debt are tracked in `kapan-q8t`.

## How to reproduce the measurements

Use the repository's Yarn release and supported Node version. Run the frontend typecheck, lint, test suite and production build. `yarn next:size` reads the generated HTML, deduplicates its referenced scripts and styles per route, and reports their gzip sizes. These counts include conditional script tags and exclude assets fetched later, fonts, images and API traffic. They are asset measurements. Lighthouse, real-user Core Web Vitals and conversion rates need separate observations.

The original checkout needed locally supplied Geist fonts, its existing `qs` dependency made available to AVNU, and the same MDX bundling correction to produce an offline webpack export. The benchmark used a dummy database URL for the original eager initialization. The original source and lockfile otherwise supplied the frontend. The comparison checkout disabled its persistent webpack cache to fit local storage. The runs used different cache settings and prerender workloads, which prevents a controlled speedup estimate.

The default production command uses Turbopack. The restricted executor denied the worker's local port binding, so the verified production export used webpack. CI builds the default path on Linux. No browser score or CI result has been inferred from local HTML verification.

## Product and marketing

The homepage invites visitors to lend, borrow or change an existing loan. Its portfolio example lets someone explore refinancing, changing collateral or debt, closing from collateral and placing a conditional order. The first ten days pair a Base USDC market comparison with a walkthrough for someone who already owes USDC. The campaign tracks market opens and qualified conversations before choosing the next audience. [Marketing strategy](../marketing-strategy.md) · [Product capability inventory](product-capabilities.md) · [Borrower guide](../../packages/nextjs/data/blog/optimizing-defi-borrowing-costs.mdx)
