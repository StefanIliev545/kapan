// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const publicDirectory = fileURLToPath(new URL("../public/", import.meta.url));
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

it("serves PNG data at public PNG URLs, including token logos", () => {
  const files = readdirSync(publicDirectory, { recursive: true, encoding: "utf8" });
  const pngFiles = files.filter(path => path.endsWith(".png"));
  expect(pngFiles).toContain(join("logos", "rex.png"));
  expect(pngFiles).toContain(join("logos", "avnu.png"));
  for (const path of pngFiles) {
    expect(readFileSync(join(publicDirectory, path)).subarray(0, 8), path).toEqual(pngSignature);
  }
});
