#!/usr/bin/env node
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { captureStories } from "./capture-story.mjs";

const directory = fileURLToPath(new URL("../.storybook-screenshots", import.meta.url));
const filter = (process.argv[2] ?? "").toLowerCase();
await captureStories(
  id => id.toLowerCase().includes(filter),
  id => join(directory, `${id.replace(/[^a-z0-9-]/gi, "-")}.png`),
);
