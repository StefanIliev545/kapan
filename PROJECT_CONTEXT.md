# Kapan Finance project context

Kapan lets people compare lending markets and manage wallet positions on a selected network. A borrower moving debt is one user of the product. A supplier comparing rates, or a wallet holder reviewing existing collateral, can start with the same market directory. Use the [screen and contract inventory](docs/reviews/product-capabilities.md) to check product claims and the [founder launch plan](docs/marketing-strategy.md) for campaign copy.

## Product surfaces

| Route | Implementation under `packages/nextjs/app` | Behavior |
| --- | --- | --- |
| `/`, `/info`, `/about`, `/blog` | `(public)` | Server-rendered discovery, product guide, project background and articles. |
| `/rates`, `/rates/[chain]/[token]` | `(public)/rates` | Public comparisons for the curated EVM network and token combinations in `utils/rates.ts`. Quote availability varies by protocol. |
| `/contracts` | `(public)/contracts` | Public directory of deployed EVM addresses. |
| `/markets` | `(wallet)/markets` | Read-only browsing without connecting. The wallet-capable layout provides the network integrations used by this route. Filters are shareable through the URL. |
| `/app` | `(wallet)/app` | Selected-network dashboard. Its protocol definitions control which positions and actions appear. |
| `/orders` | `(wallet)/orders` | Current EVM conditional orders for the connected wallet and network. |
| `/orders/[orderHash]` | `(wallet)/orders/[orderHash]` | Historical chunk details from the legacy order manager. |

The groups are Next.js filesystem conventions. Public URLs omit the group names. The app subdomain rewrites its root to the dashboard. Read the dashboard’s actual network definitions, the gateway deployments and each position’s actions before promising network or feature coverage. A network in the dashboard may have different coverage in the two market directories.

## Frontend architecture

- The root layout supplies fonts, styles and privacy-filtered analytics. The public layout supplies navigation. The wallet layout owns the TanStack Query client, Wagmi/RainbowKit and Starknet providers, connection recovery and the pending-orders drawer. Keep read-only public pages independent of these providers.
- The interactive market directory and public rate pages share the EVM reader in `utils/server/protocolRates.server.ts`. Preserve the distinction between an unavailable quote, a failed read and an observed zero. Compare like rate units and assets. Market estimates are time-dependent.
- Dashboard totals are scoped to a wallet and network. Keep the scope identity and successful-empty versus pending states intact when changing queries. See [portfolio state](.opencode/skill/portfolio-state/SKILL.md).
- EVM and Starknet transaction flows have different wallet and receipt models. Submission records a hash. Show confirmation only once the chain reports success. A confirmation timeout can leave the result unknown.
- The LI.FI widget loads when someone opens the bridge. Local history follows its event emitter through modal closure. Cross-device records use the server API.
- Database-backed API routes obtain a client at request time. Public pages and production builds can render without a database connection. The API routes, EVM RPC, Starknet RPC and third-party data services have separate availability constraints.
- The UI uses Tailwind, DaisyUI’s `kapan` theme and locally bundled Geist. Support keyboard navigation and browser zoom. Keep public headings, navigation and primary actions usable before hydration.

## Deployed interfaces

The web app consumes checked-in EVM and Starknet deployment data from `packages/nextjs/contracts`. Solidity, Cairo, generated ABIs and addresses belong to the contract workspaces and their release process. Frontend maintenance can read deployed interfaces without compiling or redeploying them. For instruction encoding and wallet batching, see [lending instructions](.opencode/skill/lending-instructions/SKILL.md). For conditional order lifecycle details, see [order diagnostics](.opencode/skill/cow-order-debugging/SKILL.md).

## Verification

Run the repository commands in the [README](README.md) with its pinned Yarn release and supported Node version. Use the production build and the generated route asset report for size checks. Offline tests can cover wallet state, protocol-unit conversions and upstream failures. Live RPC, wallet-provider and database integration checks measure different behavior and require their own environment.
