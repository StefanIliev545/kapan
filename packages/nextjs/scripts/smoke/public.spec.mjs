import { expect, test } from "playwright/test";

test.beforeEach(async ({ context, baseURL }) => {
  // Public discovery must work without third-party services or wallet extensions.
  await context.route("**/*", route =>
    new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort(),
  );
});

test.describe("server-rendered discovery", () => {
  test.use({ javaScriptEnabled: false });

  test("opens the guide, rates directory and markets from ordinary links", async ({ page }) => {
    const home = await page.goto("/");
    expect(home.status()).toBe(200);
    const main = page.getByRole("main");
    const nav = page.getByRole("navigation", { name: "Main navigation" });
    await expect(main.getByRole("heading", { level: 1, name: "Your DeFi. Your move." })).toBeVisible();
    await expect(main.getByRole("link", { name: "Compare markets" })).toHaveAttribute("href", "/markets");

    await expect(main.getByRole("link", { name: "USDC on Base" })).toHaveAttribute("href", "/markets?network=base&q=USDC");
    await main.getByRole("link", { name: "How to compare USDC lending rates" }).click();
    await expect(main.getByRole("heading", { name: "How to compare USDC lending markets on Base", level: 1 })).toBeVisible();
    await expect(main.getByRole("link", { name: "Explore Base markets filtered to USDC" })).toHaveAttribute("href", "/markets?network=base&q=USDC");

    await nav.getByRole("link", { name: "Guide", exact: true }).click();
    await expect(page).toHaveURL(/\/info$/);
    await expect(main.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(main.getByRole("link", { name: "Explore markets" })).toHaveAttribute("href", "/markets");
    await main.getByRole("link", { name: "Follow a refinance from start to finish" }).click();
    await expect(main.getByRole("heading", { level: 1, name: "How to move a DeFi loan without repaying it from your wallet first" })).toBeVisible();
    await expect(main.getByRole("link", { name: "Open Positions", exact: true })).toHaveAttribute("href", "/app");

    await nav.getByRole("link", { name: "Rates", exact: true }).click();
    await expect(page).toHaveURL(/\/rates$/);
    await expect(main.getByRole("link", { name: "Base", exact: true })).toHaveAttribute("href", "/rates/base");

    // Follow the dashboard link without initiating any wallet or live rate queries.
    const [markets] = await Promise.all([
      page.waitForResponse(
        response => response.request().isNavigationRequest() && new URL(response.url()).pathname === "/markets",
      ),
      main.getByRole("link", { name: /markets dashboard/i }).click(),
    ]);
    expect(markets.status()).toBe(200);
    await expect(page).toHaveURL(/\/markets$/);
    await expect(main.getByRole("heading", { name: "Lending markets", level: 1 })).toBeVisible();
    await expect(main.getByRole("link", { name: "Browse rates by network" })).toHaveAttribute("href", "/rates");
  });
});

test.describe("mobile discovery", () => {
  test.use({ isMobile: true, hasTouch: true });

  for (const width of [320, 390]) {
    test(`public pages fit a ${width}px viewport`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      for (const path of ["/", "/info", "/rates"]) {
        const response = await page.goto(path);
        expect(response.status(), path).toBe(200);
        await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
        const layout = await page.evaluate(async () => {
          await document.fonts.ready;
          return {
            viewport: document.documentElement.clientWidth,
            content: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
          };
        });
        expect(layout.viewport, `Mobile viewport on ${path}`).toBe(width);
        expect(layout.content, `Horizontal overflow on ${path}`).toBeLessThanOrEqual(width + 1);
      }
    });
  }
});
