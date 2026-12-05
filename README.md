# Kapan Finance

Kapan helps people compare lending markets and manage the positions they already hold. Start with an asset and network to compare supply and borrow rates. Connect the relevant wallet to see balances, review debt and collateral, and use the actions available for that position.

| Open | What you can do |
| --- | --- |
| [Markets](https://kapan.finance/markets) | Search assets, filter by network or token type, and inspect markets across protocols without connecting a wallet. |
| [Rates](https://kapan.finance/rates) | Share a public rate comparison for a supported EVM network and token. These pages cover a subset of the interactive market data. |
| [Positions](https://kapan.finance/app) | Review holdings on a selected network. Supported lending positions offer deposits, withdrawals, borrowing, repayment, collateral or debt swaps, and same-chain moves. Selected networks also show liquidity-provider positions. |
| [Orders](https://kapan.finance/orders) | Review conditional orders for a connected EVM wallet where the contracts are deployed. Inspect progress or request cancellation of an active order. |

Protocol coverage and available actions depend on the network, asset and position. The product guide links the Starknet audit and describes its scope. The contract directory lists EVM deployments. [Product guide](https://kapan.finance/info) · [Contract directory](https://kapan.finance/contracts)

## Run the web app locally

Use Node.js 22 (22.13 or later in that release line) or Node.js 24+, with the repository's Yarn 3.2.3 release. From the repository root, install the locked dependencies and start Next.js. The web app uses checked-in deployment metadata. Contract compilation and deployment are separate workflows.

```sh
corepack enable
yarn install --immutable
yarn dev
```

Open [localhost:3000](http://localhost:3000). Set up `packages/nextjs/.env.local` from the web workspace's example when configuring RPC, WalletConnect or optional integrations. EVM and Starknet reads use public RPCs when the browser Alchemy key is empty. Set the server-only `ALCHEMY_API_KEY` for ERC-20 wallet enumeration and Uniswap V4 NFT discovery. Uniswap V3 reads use RPC. Historical Alchemix yields require a provider that can serve the sample blocks. Database-backed features also use a PostgreSQL connection. [Environment template](packages/nextjs/.env.example)

## Check a frontend change

Run these commands from the repository root. The test command targets the web workspace explicitly.

```sh
yarn next:lint
yarn next:check-types
yarn workspace @se-2/nextjs test
yarn build
```

To inspect a successful production build locally, run `yarn next:serve`. Run `yarn next:size` for the compressed assets referenced by each initial page. The production browser smoke suite runs with `yarn workspace @se-2/nextjs test:browser` after installing Playwright Chromium. CI installs the browser before running the suite.

The [product capability review](docs/reviews/product-capabilities.md) traces what a user can do from each screen to the corresponding contracts. The [release review](docs/reviews/frontend-release.md) records measured performance, release checks and open integration work. The [founder launch plan](docs/marketing-strategy.md) includes the first audiences, post copy and a way to measure responses.

## Repository map

| Path | Contents |
| --- | --- |
| `packages/nextjs/app` | Next.js routes, layouts and server-side API handlers |
| `packages/nextjs/components`, `hooks`, `utils` | Market readers, position views, wallet flows and transaction preparation |
| `packages/nextjs/contracts` | Frontend contract interfaces and deployment configuration |
| `packages/nextjs/data/blog` | Public editorial content in MDX |
| `packages/hardhat` | EVM contracts, deployment scripts and tests |
| `packages/snfoundry` | Starknet contracts, deployment tooling and tests |
| `docs` | Product and engineering notes, including the [marketing strategy](docs/marketing-strategy.md) |

Project-specific working conventions live in [AGENTS.md](AGENTS.md). For application architecture, see [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).
