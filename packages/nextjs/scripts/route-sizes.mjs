import { readFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

const dist = path.resolve(".next");
const manifest = JSON.parse(readFileSync(path.join(dist, "prerender-manifest.json"), "utf8"));
const gzipSize = data => gzipSync(data, { level: 9 }).length;
const kib = bytes => (bytes / 1024).toFixed(1);
const cachedSizes = new Map();
const lightweightRoutes = new Set(["/", "/rates", "/info", "/blog"]);
const jsBudgetKiB = 220;
const cssBudgetKiB = 40;
const failures = [];

function assetBytes(src) {
  if (!cachedSizes.has(src)) {
    const file = path.join(dist, decodeURIComponent(src.slice("/_next/".length)));
    cachedSizes.set(src, gzipSize(readFileSync(file)));
  }
  return cachedSizes.get(src);
}

console.log("Initial route assets (KiB, gzip level 9). JS/CSS are external files referenced by the generated HTML.");
console.log("| Route | HTML | JS | CSS |");
console.log("| --- | ---: | ---: | ---: |");
for (const route of ["/", "/markets", "/app", "/orders", "/rates", "/info", "/blog"]) {
  if (!Object.hasOwn(manifest.routes, route)) {
    console.log(`| ${route} | dynamic | — | — |`);
    if (lightweightRoutes.has(route)) failures.push(`${route} must be prerendered; no static route was found.`);
    continue;
  }

  const html = readFileSync(path.join(dist, "server/app", `${route === "/" ? "index" : route.slice(1)}.html`), "utf8");
  const scripts = new Set();
  const styles = new Set();
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    const src = tag.match(/\b(?:src|href)="(\/_next\/static\/[^"?#]+)/i)?.[1];
    if (src?.endsWith(".js")) scripts.add(src);
    if (src?.endsWith(".css")) styles.add(src);
  }
  const total = assets => Array.from(assets).reduce((sum, src) => sum + assetBytes(src), 0);
  const jsBytes = total(scripts);
  const cssBytes = total(styles);
  console.log(`| ${route} | ${kib(gzipSize(html))} | ${kib(jsBytes)} | ${kib(cssBytes)} |`);
  if (lightweightRoutes.has(route)) {
    if (jsBytes > jsBudgetKiB * 1024) failures.push(`${route} initially references ${jsBytes} bytes of gzip JS, exceeding ${jsBudgetKiB} KiB.`);
    if (cssBytes > cssBudgetKiB * 1024) failures.push(`${route} initially references ${cssBytes} bytes of gzip CSS, exceeding ${cssBudgetKiB} KiB.`);
  }
}

if (failures.length) {
  console.error(`Public route size check failed:\n${failures.join("\n")}`);
  process.exitCode = 1;
}
