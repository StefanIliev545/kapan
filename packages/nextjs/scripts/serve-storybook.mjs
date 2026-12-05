import { once } from "node:events";
import { access } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sirv from "sirv";

const buildDir = fileURLToPath(new URL("../storybook-static", import.meta.url));

export async function serveStorybook(port, directory = buildDir) {
  try {
    await access(resolve(directory, "index.json"));
  } catch (error) {
    if (error.code === "ENOENT") throw new Error("Build Storybook first with yarn workspace @se-2/nextjs storybook:build");
    throw error;
  }
  const server = createServer(sirv(directory));
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => server.close(),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const directory = process.argv[2] ? resolve(process.argv[2]) : buildDir;
  const { url } = await serveStorybook(6006, directory);
  console.log(`Serving the Storybook build at ${url}`);
}
