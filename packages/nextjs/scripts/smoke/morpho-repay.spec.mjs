import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "playwright/test";
import { installFundedMorphoWallet } from "./morpho-wallet.mjs";

const capture = process.env.COMPARE_LIVE_HOMEPAGE === "1";
const output = fileURLToPath(new URL("../../.next/homepage-comparison/", import.meta.url));

for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
  test(`a connected Morpho borrower can preview a repayment at ${viewport.width}px`, async ({ context, page, baseURL }) => {
    await page.setViewportSize(viewport);
    await installFundedMorphoWallet(context, baseURL);
    await page.goto("/app");

    const manage = page.getByRole("button", { name: /Manage WETH\s*\/\s*USDC loan/i });
    await expect(manage).toBeVisible();
    const collateral = page.getByTitle("1 WETH", { exact: true });
    const debt = page.getByTitle("1000 USDC", { exact: true });
    await expect(collateral).toBeVisible();
    await expect(debt).toBeVisible();
    const [left, right] = await Promise.all([collateral.boundingBox(), debt.boundingBox()]);
    expect(Math.abs(left.y - right.y)).toBeLessThan(2);
    expect(left.x + left.width).toBeLessThanOrEqual(right.x);
    expect(right.x + right.width).toBeLessThanOrEqual(viewport.width);
    if (capture) {
      await mkdir(output, { recursive: true });
      await page.evaluate(() => document.fonts.ready);
      // Capture only the funded loan card. The wallet and both balances come from this test.
      const card = manage.locator("xpath=ancestor::div[.//dl[dt='Collateral'] and .//dl[dt='Debt']][1]");
      await card.screenshot({ path: join(output, `synthetic-morpho-loan-${viewport.width}.png`), animations: "disabled" });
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

    await manage.click();
    await menu.getByRole("button", { name: "Repay debt", exact: true }).click();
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
    await expect(manage).toBeFocused();
    expect(await page.evaluate(() => window.testWalletWrites)).toEqual([]);
  });
}
