# Conditional order tests

`v2/ConditionalOrders.test.ts` exercises the trigger-based `KapanConditionalOrderManager`, its handler and `LimitPriceTrigger` against local tokens and a local CoW registry. It covers registration, amounts, signature verification, expiry, settlement hooks, completion and cancellation without a fork.

The previous `CowIntegration.test.ts`, `CowSimulation.test.ts` and `CowSecurity.test.ts` target the retired `KapanOrderManager` and `KapanOrderHandler`. They cover the earlier fixed-chunk order format, the legacy adapter funding handshake and its security assumptions. The three original files and their Solidity sources remain together in [revision 613a7873](https://github.com/StefanIliev545/kapan/tree/613a787308d97a8fdcbddca2814d82655b7d7779/packages/hardhat). The trigger-based suite exercises the current ABI. Results from it apply to that implementation.
