#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { serveStorybook } from "./serve-storybook.mjs";

const workspace = fileURLToPath(new URL("..", import.meta.url));

async function loadStories(url) {
  const response = await fetch(new URL("/index.json", url), { signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error(`Unable to read the Storybook index (HTTP ${response.status})`);
  const { entries } = await response.json();
  return Object.values(entries).filter(entry => entry.type === "story");
}

async function openStorybook() {
  const url = "http://localhost:6006";
  try {
    return { url, stories: await loadStories(url) };
  } catch {
    // Capture from a local static build when a developer server is unavailable.
  }
  if (!existsSync(join(workspace, "storybook-static", "index.json"))) {
    execFileSync(process.execPath, [fileURLToPath(new URL("../../../.yarn/releases/yarn-3.2.3.cjs", import.meta.url)), "storybook:build"], {
      cwd: workspace,
      stdio: "inherit",
    });
  }
  const server = await serveStorybook(0);
  try {
    return { ...server, stories: await loadStories(server.url) };
  } catch (error) {
    server.close();
    throw error;
  }
}

export async function captureStories(select, outputPath) {
  const server = await openStorybook();
  let browser;
  try {
    const matches = server.stories.filter(story => select(story.id));
    if (!matches.length) throw new Error("No matching stories in the Storybook index");
    browser = await chromium.launch();
    for (const { id } of matches) {
      const url = new URL("/iframe.html", server.url);
      url.search = new URLSearchParams({ id, viewMode: "story" }).toString();
      const page = await browser.newPage();
      try {
        await page.goto(url.href);
        await page.locator("body.sb-show-main #storybook-root").waitFor({ state: "attached" });
        await page.evaluate(async () => { await document.fonts.ready; });
        const path = resolve(outputPath(id));
        await mkdir(dirname(path), { recursive: true });
        await page.screenshot({ path, fullPage: true, animations: "disabled" });
        console.log(path);
      } finally {
        await page.close();
      }
    }
  } finally {
    try {
      await browser?.close();
    } finally {
      server.close?.();
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [id, output] = process.argv.slice(2);
  if (!id) {
    console.error("Usage: yarn storybook:capture <story-id> [output-path]");
    process.exitCode = 1;
  } else {
    await captureStories(story => story === id, story => output ?? join(tmpdir(), "storybook-screenshots", `${story.replace(/[^\w-]/g, "-")}.png`));
  }
}
