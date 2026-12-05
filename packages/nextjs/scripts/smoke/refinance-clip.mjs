import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "playwright/test";

const seconds = 20;
const viewport = { width: 540, height: 675 };
const outputSize = { width: 1080, height: 1350 };

// Keep the captions outside the portion of the page we frame. The figures, controls and
// interaction below them come from the production-built landing page.
async function addCaptions(page) {
  await page.evaluate(() => {
    const top = document.createElement("aside");
    top.id = "clip-top";
    top.innerHTML = '<div><img src="/seal-logo.png" alt="">KAPAN <span></span></div><strong></strong>';
    const bottom = document.createElement("aside");
    bottom.id = "clip-bottom";
    bottom.innerHTML = '<span>Illustrative position · Example rates</span><b>kapan.finance</b>';
    document.body.append(top, bottom);
  });
  await page.addStyleTag({ content: `
    #clip-top, #clip-bottom { position:fixed; z-index:9999; inset-inline:0; color:#f5f5f5; background:#0a0a0a; font-family:Arial,sans-serif; }
    #clip-top { top:0; padding:16px 21px 14px; border-bottom:1px solid #343438; }
    #clip-top div, #clip-bottom { display:flex; align-items:center; gap:8px; }
    #clip-top div { font-size:12px; font-weight:700; letter-spacing:.12em; }
    #clip-top img { width:22px; height:22px; }
    #clip-top div span { margin-left:auto; color:#a0c6ff; font-size:11px; }
    #clip-top strong { display:block; margin-top:10px; font-size:32px; line-height:1.04; letter-spacing:-.04em; max-width:27ch; }
    #clip-bottom { bottom:0; justify-content:space-between; padding:14px 21px; border-top:1px solid #343438; font-size:15px; }
    #clip-bottom span { color:#ddd; }
  ` });
}

async function scene(target, label, title, smooth = false) {
  await target.evaluate((element, { label, title, smooth }) => {
    const top = document.querySelector("#clip-top");
    top.querySelector("span").textContent = label;
    top.querySelector("strong").textContent = title;
    const start = top.getBoundingClientRect().bottom + 12;
    const end = document.querySelector("#clip-bottom").getBoundingClientRect().top - 12;
    const rect = element.getBoundingClientRect();
    const offset = start + Math.max(0, (end - start - rect.height) / 2);
    window.scrollTo({ top: window.scrollY + rect.top - offset, behavior: smooth ? "smooth" : "instant" });
  }, { label, title, smooth });
}

export async function captureRefinanceClip(browser, baseURL, destination) {
  const temp = await mkdtemp(join(tmpdir(), "kapan-refinance-"));
  const context = await browser.newContext({ viewport, deviceScaleFactor: 2, colorScheme: "dark", serviceWorkers: "block" });
  try {
    await context.route("**/*", route => new URL(route.request().url()).origin === baseURL ? route.continue() : route.abort());
    const page = await context.newPage();
    await page.goto(baseURL, { waitUntil: "load" });
    const portfolio = page.locator("#portfolio-preview figure");
    const refinance = page.locator("#flow-refinance");
    await expect(portfolio.getByText("Example portfolio", { exact: false })).toBeVisible();
    await addCaptions(page);
    await scene(portfolio, "01 / PORTFOLIO", "Want to switch lenders while you still owe USDC?");
    await page.evaluate(async () => {
      await document.fonts.ready;
      const images = [...document.querySelectorAll("#clip-top img, #portfolio-preview img, #flow-refinance img")];
      await Promise.all(images.map(image => {
        image.loading = "eager";
        return image.decode();
      }));
    });

    // Chromium supplies the actual composited frames and their capture times. Static
    // screens need one image, while the scroll and disclosure retain their real motion.
    const session = await context.newCDPSession(page);
    const frames = [];
    const firstFrame = new Promise(resolve => session.once("Page.screencastFrame", resolve));
    session.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
      const file = `frame-${frames.length}.jpg`;
      frames.push({ file, time: metadata.timestamp ?? Date.now() / 1000, write: writeFile(join(temp, file), Buffer.from(data, "base64")) });
      void session.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    });
    await session.send("Page.startScreencast", { format: "jpeg", quality: 94, maxWidth: outputSize.width, maxHeight: outputSize.height });
    await firstFrame;
    const started = performance.now();
    const until = second => page.waitForTimeout(Math.max(0, second * 1000 - (performance.now() - started)));

    await until(4);
    const move = portfolio.locator('details[name="preview-Debt"] > summary').filter({ hasText: "Move" });
    await scene(portfolio, "01 / PORTFOLIO", "Find what you owe and what backs it.");
    await move.click();
    await expect(portfolio.getByText("Refinance the debt on another supported market.")).toBeVisible();

    await until(8);
    await page.locator("#label-refinance").evaluate(label => label.click());
    await expect(refinance.getByText("Morpho Blue")).toBeVisible();
    await scene(refinance, "02 / REFINANCE EXAMPLE", "Move collateral and debt to another market on the same network.", true);
    await until(15);
    await scene(refinance, "02 / REFINANCE EXAMPLE", "See which moves your own loan supports.");
    await until(seconds);
    await session.send("Page.stopScreencast");
    await Promise.all(frames.map(frame => frame.write));
    expect(frames.length).toBeGreaterThan(2);

    const list = frames.flatMap(({ file, time }, index) => {
      const next = frames[index + 1]?.time ?? frames[0].time + seconds;
      return [`file '${file}'`, `duration ${Math.max(0.001, next - time).toFixed(4)}`];
    });
    // The concat demuxer needs a final file to give the last still its full duration.
    list.push(`file '${frames.at(-1).file}'`);
    await writeFile(join(temp, "frames.txt"), list.join("\n") + "\n");
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "1", "-i", join(temp, "frames.txt"),
      "-t", String(seconds), "-an", "-vf", `fps=25,scale=${outputSize.width}:${outputSize.height}:flags=lanczos,setsar=1`,
      "-c:v", "libx264", "-threads", "2", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", destination]);
    const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", destination], { encoding: "utf8" }));
    expect(probe.streams).toHaveLength(1);
    expect(probe.streams[0]).toMatchObject({ codec_name: "h264", codec_type: "video", pix_fmt: "yuv420p", r_frame_rate: "25/1", ...outputSize });
    expect(Number(probe.format.duration)).toBeCloseTo(seconds, 0);
  } finally {
    await context.close();
    await rm(temp, { recursive: true, force: true });
  }
}
