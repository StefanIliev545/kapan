import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "playwright/test";
import { installFundedMorphoWallet } from "./morpho-wallet.mjs";

const capture = process.env.COMPARE_LIVE_HOMEPAGE === "1";
const output = fileURLToPath(new URL("../../.next/homepage-comparison/", import.meta.url));

async function assertPortfolioFits(page, width) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: Math.max(document.body.scrollWidth, document.documentElement.scrollWidth),
  }));
  expect(dimensions.viewport).toBe(width);
  expect(dimensions.content, "The portfolio must fit without horizontal scrolling").toBeLessThanOrEqual(width + 1);
}

async function capturePortfolio(page, width, cards) {
  await mkdir(output, { recursive: true });
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  const prefix = join(output, "synthetic-portfolio");
  await page.screenshot({ path: `${prefix}-top-${width}.png`, animations: "disabled" });

  // Keep the real viewport width and include the normal page chrome through the second loan.
  const bottomEdges = await Promise.all(cards.map(card => card.evaluate(element =>
    window.scrollY + element.getBoundingClientRect().bottom,
  )));
  await page.screenshot({
    path: `${prefix}-two-loans-${width}.png`,
    animations: "disabled",
    fullPage: true,
    clip: { x: 0, y: 0, width, height: Math.ceil(Math.max(...bottomEdges)) + 8 },
  });
}

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`a connected Morpho borrower can preview a repayment at ${viewport.width}px`, async ({ context, page, baseURL }) => {
    await page.setViewportSize(viewport);
    await installFundedMorphoWallet(context, baseURL);
    await page.goto("/app");

    await expect(page.getByRole("heading", { name: "Portfolio", exact: true, level: 1 })).toBeVisible();
    const totals = page.getByRole("region", { name: "Base portfolio totals" });
    const netValue = totals.getByText("Net value", { exact: true });
    await expect(netValue).toBeVisible();
    await expect(netValue.locator("..").locator("dd")).toHaveText("$7,250.00", { useInnerText: true });
    const onPhone = viewport.width === 390;
    const breakdown = totals.getByRole("button", { name: "Balance breakdown", exact: true });
    if (onPhone) {
      await expect(breakdown).toHaveAttribute("aria-expanded", "false");
      await expect(totals.getByText("Assets", { exact: true })).toBeHidden();
      await expect(totals.getByText("Debt", { exact: true })).toBeHidden();
      await breakdown.click();
      await expect(breakdown).toHaveAttribute("aria-expanded", "true");
    }
    for (const [label, amount] of [["Assets", "$12,000.00"], ["Debt", "$4,750.00"]]) {
      const metric = totals.getByText(label, { exact: true });
      await expect(metric).toBeVisible();
      await expect(metric.locator("..").locator("dd")).toHaveText(amount, { useInnerText: true });
    }
    if (onPhone) {
      await breakdown.click();
      await expect(breakdown).toHaveAttribute("aria-expanded", "false");
      await expect(totals.getByText("Debt", { exact: true })).toBeHidden();
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    }

    const ethLoan = page.getByRole("group", { name: "WETH/USDC loan position", exact: true });
    const btcLoan = page.getByRole("group", { name: "cbBTC/USDC loan position", exact: true });
    await expect(btcLoan.getByTitle("0.125 cbBTC", { exact: true })).toBeVisible();
    await expect(btcLoan.getByTitle("3750 USDC", { exact: true })).toBeVisible();
    const manage = ethLoan.getByRole("button", { name: /Manage WETH\s*\/\s*USDC loan/i });
    await expect(manage).toBeVisible();
    await expect(manage).toHaveText("Manage loan", { useInnerText: true });
    const collateral = ethLoan.getByTitle("1 WETH", { exact: true });
    const debt = ethLoan.getByTitle("1000 USDC", { exact: true });
    await expect(collateral).toBeVisible();
    await expect(debt).toBeVisible();
    const [left, right] = await Promise.all([collateral.boundingBox(), debt.boundingBox()]);
    expect(Math.abs(left.y - right.y)).toBeLessThan(2);
    expect(left.x + left.width).toBeLessThanOrEqual(right.x);
    expect(right.x + right.width).toBeLessThanOrEqual(viewport.width);
    const collateralActions = ethLoan.getByRole("group", { name: "Collateral actions", exact: true });
    const debtActions = ethLoan.getByRole("group", { name: "Debt actions", exact: true });
    const directRepay = debtActions.getByRole("button", { name: "Repay debt", exact: true });
    if (onPhone) {
      await expect(collateralActions).toBeHidden();
      await expect(debtActions).toBeHidden();
      // Check the printed quantities, independently of exact values in titles and screen-reader text.
      for (const [amount, expected] of [[collateral, "1 WETH"], [debt, "1,000 USDC"]]) {
        const printed = amount.locator(":scope > span[aria-hidden=true]");
        await expect(printed).toBeVisible();
        await expect(printed).toHaveText(expected, { useInnerText: true });
        await expect(printed).toBeInViewport({ ratio: 1 });
        expect(await amount.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      }
    } else {
      await expect(collateralActions).toBeVisible();
      await expect(directRepay).toBeEnabled();
      const positions = page.getByRole("region", { name: /^your positions$/i }).filter({ has: ethLoan });
      const [list, first, second, collateralBar, debtBar] = await Promise.all([
        positions.boundingBox(), ethLoan.boundingBox(), btcLoan.boundingBox(),
        collateralActions.boundingBox(), debtActions.boundingBox(),
      ]);
      expect(first.width, "Each loan fills the positions panel").toBeGreaterThan(list.width * 0.9);
      expect(Math.abs(first.x - second.x)).toBeLessThan(2);
      expect(Math.abs(first.width - second.width)).toBeLessThan(2);
      expect(first.y + first.height, "The second loan starts below the first").toBeLessThanOrEqual(second.y + 1);
      expect(Math.abs(collateralBar.y - debtBar.y)).toBeLessThan(2);
      expect(collateralBar.y).toBeGreaterThanOrEqual(left.y + left.height);
      expect(debtBar.y).toBeGreaterThanOrEqual(right.y + right.height);
      expect(collateralBar.x + collateralBar.width).toBeLessThanOrEqual(debtBar.x + 1);
      for (const [amount, actions] of [[left, collateralBar], [right, debtBar]]) {
        const center = amount.x + amount.width / 2;
        expect(center).toBeGreaterThanOrEqual(actions.x);
        expect(center).toBeLessThanOrEqual(actions.x + actions.width);
      }
    }
    await assertPortfolioFits(page, viewport.width);
    if (capture) {
      await capturePortfolio(page, viewport.width, [ethLoan, btcLoan]);
      await ethLoan.screenshot({ path: join(output, `synthetic-morpho-loan-${viewport.width}.png`), animations: "disabled" });
    }
    await manage.focus();
    await page.keyboard.press("Enter");
    const menu = page.getByRole("dialog", { name: /Manage WETH\s*\/\s*USDC/i });
    await expect(menu.getByRole("button", { name: "Repay debt", exact: true })).toBeVisible();
    const bounds = await menu.boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
    if (capture) {
      await menu.screenshot({ path: join(output, `synthetic-morpho-manage-${viewport.width}.png`), animations: "disabled" });
    }
    await page.keyboard.press("Escape");
    await expect(manage).toBeFocused();

    if (onPhone) {
      await manage.click();
      await menu.getByRole("button", { name: "Repay debt", exact: true }).click();
    } else {
      await directRepay.click();
    }
    const preview = page.getByRole("dialog", { name: "Repay USDC", exact: true });
    await expect(preview.getByText(/^Balance:\s*600(?:\.0+)?$/)).toBeVisible();
    const before = preview.getByText("Before", { exact: true }).locator("..");
    await expect(before.getByText("Health Factor", { exact: true })).toBeVisible();
    await expect(before.getByText("1.60", { exact: true })).toBeVisible();
    const confirm = preview.getByRole("button", { name: "Repay", exact: true });
    await expect(confirm).toBeDisabled();
    await preview.getByRole("button", { name: "25%", exact: true }).click();
    await expect(preview.getByRole("spinbutton")).toHaveValue("250");
    const projected = preview.getByText("Debt", { exact: true }).locator("../..");
    await expect(projected.getByText("750", { exact: true })).toBeVisible();
    await expect(projected.getByText("Health Factor", { exact: true })).toBeVisible();
    await expect(projected.getByText("2.13", { exact: true })).toBeVisible();
    await expect(confirm).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(preview).toHaveCount(0);
    await expect(onPhone ? manage : directRepay).toBeFocused();
    expect(await page.evaluate(() => window.testWalletWrites)).toEqual([]);
  });
}
