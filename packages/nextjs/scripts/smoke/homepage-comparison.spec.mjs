import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "playwright/test";
import { captureRefinanceClip } from "./refinance-clip.mjs";

// Headless CI has no hardware GPU. Use Chromium's software WebGL backend for both sites.
test.use({ launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--enable-webgl"] } });

const out = fileURLToPath(new URL("../../.next/homepage-comparison/", import.meta.url));
const production = ["https://kapan.finance/", "https://www.kapan.finance/"];
const viewports = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };

async function openHomepage(page, urls) {
  let failure;
  for (const url of urls) {
    try {
      const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
      expect(response?.ok(), `Homepage HTTP status for ${url}`).toBe(true);
      expect(urls.map(url => new URL(url).origin)).toContain(new URL(page.url()).origin);
      await expect(page).toHaveTitle(/kapan/i, { timeout: 15_000 });
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      return;
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

async function settle(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from(document.images)
        .filter(image => {
          const box = image.getBoundingClientRect();
          return box.height > 0 && box.bottom >= 0 && box.top < innerHeight;
        })
        .map(image => Promise.race([image.decode().catch(() => undefined), new Promise(resolve => setTimeout(resolve, 3000))])),
    );
  });
  // Wait for intersection-triggered headings, including the deployed site's entrance animation.
  await page.waitForTimeout(1200);
}

async function capture(browser, source, urls, device, viewport) {
  const page = await browser.newPage({
    viewport, deviceScaleFactor: 1, isMobile: device === "phone", hasTouch: device === "phone",
    reducedMotion: "no-preference", colorScheme: "dark", serviceWorkers: "block",
  });
  try {
    await openHomepage(page, urls);
    await settle(page);
    const record = {
      source, device, viewport, capturedAt: new Date().toISOString(), url: page.url(), title: await page.title(),
      heading: await page.getByRole("heading", { level: 1 }).first().innerText(),
      hero: `${source}-${device}-hero.png`,
    };
    await page.screenshot({ path: join(out, record.hero), animations: "allow" });

    const heading = page.getByRole("heading", { name: /stop counting tabs|portfolio overview|your portfolio/i }).first();
    const target = page.locator("#portfolio-preview").first();
    const portfolio = await target.count() ? target : heading;
    if (await portfolio.count()) {
      await portfolio.evaluate(el => (el.closest("section") ?? el).scrollIntoView({ block: "start", behavior: "instant" }));
      await settle(page);
      record.portfolio = `${source}-${device}-portfolio.png`;
      await page.screenshot({ path: join(out, record.portfolio), animations: "allow" });
    }
    return record;
  } finally {
    await page.close();
  }
}

async function contactSheet(records) {
  const work = await mkdtemp(join(tmpdir(), "kapan-comparison-"));
  const rows = [];
  try {
    for (const device of Object.keys(viewports)) {
      for (const section of ["hero", "portfolio"]) {
        const pair = records.filter(record => record.device === device);
        if (pair.length !== 2 || !pair.every(record => record[section])) continue;
        const row = join(work, `${device}-${section}.png`);
        const labeled = pair.flatMap(record => [
          "-label", `${record.source === "deployed" ? "Deployed" : "PR"} | ${device} ${section} | ${record.viewport.width} x ${record.viewport.height}`,
          join(out, record[section]),
        ]);
        execFileSync("montage", [
          "-background", "#0c1015", "-fill", "white", "-font", "DejaVu-Sans", "-pointsize", "20",
          ...labeled, "-tile", "2x1", "-geometry", device === "desktop" ? "1000x700>+8+8" : "390x844+8+8", row,
        ]);
        rows.push(row);
      }
    }
    if (rows.length) execFileSync("convert", [...rows, "-gravity", "center", "-background", "#0c1015", "-append", join(out, "comparison.png")]);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

test("captures the deployed and proposed homepages in the same browser", async ({ browser, baseURL }) => {
  test.setTimeout(300_000);
  await mkdir(out, { recursive: true });
  const records = [];
  const failures = [];
  for (const [device, viewport] of Object.entries(viewports)) {
    for (const [source, urls] of [["deployed", production], ["pr", [baseURL]]]) {
      try {
        records.push(await capture(browser, source, urls, device, viewport));
      } catch (error) {
        failures.push(`${source} ${device}: ${error.message}`);
      }
    }
  }
  await writeFile(join(out, "captures.json"), JSON.stringify({ records, failures }, null, 2));
  await contactSheet(records);
  expect(failures).toEqual([]);
  for (const source of ["deployed", "pr"]) {
    expect(records.filter(record => record.source === source && record.portfolio), source).toHaveLength(2);
  }
});

test("records an illustrative refinance walkthrough for the launch", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  await mkdir(out, { recursive: true });
  await captureRefinanceClip(browser, baseURL, join(out, "kapan-refinance-walkthrough.mp4"));
});
