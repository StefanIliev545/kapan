import { expect } from "chai";
import { ethers } from "hardhat";
import { buildERC1271Signature, GPV2_ORDER, hashOrder } from "./helpers/cowHelpers";

const coder = ethers.AbiCoder.defaultAbiCoder();
const emptyInstructions = coder.encode(["tuple(string protocolName, bytes data)[]"], [[]]);
const salt = ethers.id("conditional order test");
const appDataHash = ethers.id("conditional order app data");
const status = { active: 1n, completed: 2n, cancelled: 3n };

async function deployFixture() {
  const [owner, user, trampoline, relayer] = await ethers.getSigners();
  const router = await ethers.deployContract("KapanRouter", [owner.address]);
  const viewRouter = await ethers.deployContract("KapanViewRouter", [owner.address]);
  const trigger = await ethers.deployContract("LimitPriceTrigger", [await viewRouter.getAddress()]);
  const registry = await ethers.deployContract("MockComposableCoW");
  const settlement = await ethers.deployContract("MockGPv2Settlement", [relayer.address]);
  const sellToken = await ethers.deployContract("MockERC20Decimals", ["Sell token", "SELL", 6]);
  const buyToken = await ethers.deployContract("MockERC20Decimals", ["Buy token", "BUY", 18]);
  const manager = await ethers.deployContract("KapanConditionalOrderManager", [
    owner.address,
    await router.getAddress(),
    await registry.getAddress(),
    await settlement.getAddress(),
    trampoline.address,
  ]);
  const managerAddress = await manager.getAddress();
  const handler = await ethers.deployContract("KapanConditionalOrderHandler", [managerAddress]);
  const handlerAddress = await handler.getAddress();
  await manager.setOrderHandler(handlerAddress);

  async function createOrder(isKindBuy = false, maxIterations = 0) {
    const sellAddress = await sellToken.getAddress();
    const buyAddress = await buyToken.getAddress();
    const triggerStaticData = await trigger.encodeTriggerParams({
      protocolId: await trigger.AAVE_V3(),
      protocolContext: "0x",
      sellToken: sellAddress,
      buyToken: buyAddress,
      sellDecimals: 6,
      buyDecimals: 18,
      limitPrice: 50_000_000n,
      triggerAbovePrice: true,
      totalSellAmount: 10_000_001n,
      totalBuyAmount: ethers.parseEther("4"),
      numChunks: 2,
      maxSlippageBps: 100,
      isKindBuy,
    });
    const params = {
      user: user.address,
      trigger: await trigger.getAddress(),
      triggerStaticData,
      preInstructions: emptyInstructions,
      sellToken: sellAddress,
      buyToken: buyAddress,
      postInstructions: emptyInstructions,
      appDataHash,
      maxIterations,
      sellTokenRefundAddress: ethers.ZeroAddress,
      isKindBuy,
    };
    const creation = await manager.connect(user).createOrder(params, salt);
    await creation.wait();
    const orderHash = await manager.userSaltToOrderHash(user.address, salt);
    const registration = { handler: handlerAddress, salt, staticData: coder.encode(["bytes32"], [orderHash]) };
    const poll = async () => {
      const [order] = await registry.getTradeableOrderWithSignature(managerAddress, registration, "0x", []);
      return order;
    };
    return { creation, params, registration, orderHash, poll };
  }

  return {
    owner,
    user,
    trampoline,
    relayer,
    router,
    trigger,
    registry,
    settlement,
    sellToken,
    buyToken,
    manager,
    managerAddress,
    handler,
    handlerAddress,
    createOrder,
  };
}

describe("Current CoW conditional orders", function () {
  let fixture: Awaited<ReturnType<typeof deployFixture>>;
  beforeEach(async function () {
    fixture = await deployFixture();
  });

  it("registers the order with ComposableCoW, indexes it by user and salt, and approves the vault relayer", async function () {
    const { user, manager, managerAddress, relayer, registry, sellToken, createOrder } = fixture;
    const { creation, params, registration, orderHash } = await createOrder();
    await expect(creation)
      .to.emit(manager, "ConditionalOrderCreated")
      .withArgs(orderHash, user.address, params.trigger, params.sellToken, params.buyToken);
    expect(await manager.getUserOrders(user.address)).to.deep.equal([orderHash]);
    const context = await manager.getOrder(orderHash);
    expect(context.status).to.equal(status.active);
    expect(context.iterationCount).to.equal(0n);
    expect(context.params.triggerStaticData).to.equal(params.triggerStaticData);
    expect(await registry.singleOrders(managerAddress, await registry.hash(registration))).to.equal(true);
    expect(await sellToken.allowance(managerAddress, relayer.address)).to.equal(ethers.MaxUint256);
  });

  it("keeps registered orders scoped to the creator, with one registration per salt", async function () {
    const { user, owner, manager, registry, createOrder } = fixture;
    const { params, orderHash } = await createOrder();
    await expect(manager.connect(owner).createOrder(params, ethers.id("another salt"))).to.be.revertedWithCustomError(
      manager,
      "Unauthorized",
    );
    await expect(manager.connect(owner).cancelOrder(orderHash)).to.be.revertedWithCustomError(manager, "Unauthorized");
    await expect(manager.connect(user).createOrder(params, salt)).to.be.revertedWithCustomError(
      manager,
      "SaltAlreadyUsed",
    );
    expect(await registry.getCreatedOrdersCount()).to.equal(1n);
  });

  it("applies and revokes the user's router delegation independently of the owner's manager approval", async function () {
    const { owner, user, managerAddress, router } = fixture;
    await expect(router.connect(owner).setApprovedManager(managerAddress, true))
      .to.emit(router, "ManagerApprovalChanged")
      .withArgs(managerAddress, true);
    await expect(router.connect(user).setDelegate(managerAddress, true))
      .to.emit(router, "DelegateApprovalChanged")
      .withArgs(user.address, managerAddress, true);
    expect(await router.approvedManagers(managerAddress)).to.equal(true);
    expect(await router.userDelegates(user.address, managerAddress)).to.equal(true);
    await router.connect(user).setDelegate(managerAddress, false);
    expect(await router.userDelegates(user.address, managerAddress)).to.equal(false);
    expect(await router.approvedManagers(managerAddress)).to.equal(true);
  });

  for (const [kind, isKindBuy, expectedSell, expectedBuy] of [
    ["SELL", false, 5_000_000n, ethers.parseEther("2.475")],
    ["BUY", true, 4_040_000n, ethers.parseEther("2")],
  ] as const) {
    it(`quotes the ${kind} chunk with 6/18 token decimals and 1% slippage`, async function () {
      const { manager, managerAddress, createOrder } = fixture;
      const { poll, orderHash, params } = await createOrder(isKindBuy);
      const order = await poll();
      expect(await manager.getExecutionAmounts(orderHash)).to.deep.equal([expectedSell, expectedBuy]);
      expect(order.sellAmount).to.equal(expectedSell);
      expect(order.buyAmount).to.equal(expectedBuy);
      expect(order.kind).to.equal(isKindBuy ? GPV2_ORDER.KIND_BUY : GPV2_ORDER.KIND_SELL);
      expect(order.receiver).to.equal(managerAddress);
      expect(order.sellToken).to.equal(params.sellToken);
      expect(order.buyToken).to.equal(params.buyToken);
      expect(order.appData).to.equal(appDataHash);
      expect(order.feeAmount).to.equal(0n);
      expect(order.partiallyFillable).to.equal(false);
    });
  }

  it("accepts the registered order's ERC-1271 signature against the settlement domain", async function () {
    const { manager, handlerAddress, settlement, createOrder } = fixture;
    const { poll, orderHash } = await createOrder();
    const quote = await poll();
    const order = {
      sellToken: quote.sellToken,
      buyToken: quote.buyToken,
      receiver: quote.receiver,
      sellAmount: quote.sellAmount,
      buyAmount: quote.buyAmount,
      validTo: Number(quote.validTo),
      appData: quote.appData,
      feeAmount: quote.feeAmount,
      kind: quote.kind,
      partiallyFillable: quote.partiallyFillable,
      sellTokenBalance: quote.sellTokenBalance,
      buyTokenBalance: quote.buyTokenBalance,
    };
    const digest = hashOrder(order, await settlement.domainSeparator());
    const signature = buildERC1271Signature(order, handlerAddress, salt, orderHash);
    expect(await manager.isValidSignature(digest, signature)).to.equal("0x1626ba7e");
  });

  it("keeps the quoted expiry stable within a window and rolls it forward on later polls", async function () {
    const { manager, createOrder } = fixture;
    const { poll, orderHash } = await createOrder();
    const { createdAt } = await manager.getOrder(orderHash);
    const window = await manager.chunkWindow();
    const first = await poll();
    expect(first.validTo).to.equal(createdAt + window - 1n);
    await ethers.provider.send("evm_setNextBlockTimestamp", [Number(createdAt + 60n)]);
    await ethers.provider.send("evm_mine", []);
    expect((await poll()).validTo).to.equal(first.validTo);
    await ethers.provider.send("evm_setNextBlockTimestamp", [Number(createdAt + window)]);
    await ethers.provider.send("evm_mine", []);
    const next = await poll();
    expect(next.validTo).to.equal(first.validTo + window);
    expect(next.sellAmount).to.equal(first.sellAmount);
  });

  it("accepts inclusive window limits and preserves the previous setting for invalid durations", async function () {
    const { manager } = fixture;
    const min = await manager.MIN_CHUNK_WINDOW();
    const max = await manager.MAX_CHUNK_WINDOW();
    await expect(manager.setChunkWindow(min))
      .to.emit(manager, "ChunkWindowUpdated")
      .withArgs(await manager.DEFAULT_CHUNK_WINDOW(), min);
    await manager.setChunkWindow(max);
    for (const outside of [min - 1n, max + 1n]) {
      await expect(manager.setChunkWindow(outside)).to.be.revertedWithCustomError(manager, "InvalidChunkWindow");
    }
    expect(await manager.chunkWindow()).to.equal(max);
  });

  it("removes a cancelled order from the registry and keeps its history available", async function () {
    const { user, manager, managerAddress, registry, handler, createOrder } = fixture;
    const { orderHash, registration } = await createOrder();
    await expect(manager.connect(user).cancelOrder(orderHash))
      .to.emit(manager, "ConditionalOrderCancelled")
      .withArgs(orderHash, user.address);
    expect((await manager.getOrder(orderHash)).status).to.equal(status.cancelled);
    expect(await manager.getUserOrders(user.address)).to.deep.equal([orderHash]);
    expect(await manager.getExecutionAmounts(orderHash)).to.deep.equal([0n, 0n]);
    expect(await registry.singleOrders(managerAddress, await registry.hash(registration))).to.equal(false);
    await expect(
      handler.getTradeableOrder(managerAddress, user.address, ethers.ZeroHash, registration.staticData, "0x"),
    )
      .to.be.revertedWithCustomError(handler, "PollNever")
      .withArgs("order_not_active");
  });

  for (const maxIterations of [0, 1]) {
    it(`settles whole chunks through pre/post hooks until ${maxIterations ? "the iteration limit" : "the trigger completes"}`, async function () {
      const { user, manager, managerAddress, relayer, sellToken, buyToken, router, trampoline, handler, createOrder } =
        fixture;
      const { orderHash, registration, poll } = await createOrder(false, maxIterations);
      await sellToken.mint(managerAddress, 10_000_001n);
      await buyToken.mint(user.address, ethers.parseEther("10"));
      let totalBought = 0n;
      const chunks = maxIterations || 2;
      for (let iteration = 0; iteration < chunks; iteration++) {
        const order = await poll();
        expect(order.sellAmount).to.equal(iteration === 0 ? 5_000_000n : 5_000_001n);
        await expect(manager.connect(trampoline).executePreHookBySalt(user.address, salt))
          .to.emit(manager, "PreHookExecuted")
          .withArgs(orderHash, iteration);
        await sellToken.connect(relayer).transferFrom(managerAddress, user.address, order.sellAmount);
        await buyToken.connect(user).transfer(managerAddress, order.buyAmount);
        const settlement = await manager.connect(trampoline).executePostHookBySalt(user.address, salt);
        await expect(settlement)
          .to.emit(manager, "TriggerExecuted")
          .withArgs(orderHash, iteration + 1, order.sellAmount, order.buyAmount);
        if (iteration + 1 === chunks) {
          await expect(settlement)
            .to.emit(manager, "ConditionalOrderCompleted")
            .withArgs(orderHash, user.address, chunks);
        } else {
          expect((await manager.getOrder(orderHash)).status).to.equal(status.active);
        }
        totalBought += order.buyAmount;
      }
      const context = await manager.getOrder(orderHash);
      expect(context.status).to.equal(status.completed);
      expect(context.iterationCount).to.equal(chunks);
      expect(await buyToken.balanceOf(await router.getAddress())).to.equal(totalBought);
      await expect(
        handler.getTradeableOrder(managerAddress, user.address, ethers.ZeroHash, registration.staticData, "0x"),
      )
        .to.be.revertedWithCustomError(handler, "PollNever")
        .withArgs("order_not_active");
    });
  }
});
