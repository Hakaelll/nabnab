import { lstat, readdir, realpath, rm } from "node:fs/promises";
import path from "node:path";

const root = await realpath(path.resolve(import.meta.dirname, ".."));
const args = process.argv.slice(2);
const allowed = new Set(["--apply", "--build"]);
if (args.some(arg => !allowed.has(arg)) || new Set(args).size !== args.length) {
  throw Error("Use npm run cache:dev [-- [--build] [--apply]].");
}
const apply = args.includes("--apply");
const build = args.includes("--build");

async function localEntry(entry) {
  const info = await lstat(entry).catch(error => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (info && (info.isSymbolicLink() || path.relative(entry, await realpath(entry)) !== "")) {
    throw Error(`Refusing to clean a redirected path: ${entry}`);
  }
  return info;
}

async function sizeOf(directory) {
  let bytes = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const child = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw Error(`Refusing to clean a redirected path: ${child}`);
    if (entry.isDirectory()) bytes += await sizeOf(child);
    else if (entry.isFile()) bytes += (await lstat(child)).size;
  }
  return bytes;
}

const cache = path.join(root, ".cache");
const scratch = (await localEntry(cache))?.isDirectory() ? await readdir(cache) : [];
const folders = [
  "node_modules/.vite",
  "node_modules/.vite-temp",
  "src-tauri/target/debug/incremental",
  "src-tauri/target/release/incremental",
  ...scratch.filter(name => /^(?:eng|ff)-[A-Za-z0-9]{6}$/.test(name)).map(name => `.cache/${name}`),
];
if (build) {
  for (const profile of ["debug", "release"]) {
    for (const directory of ["build", "deps", ".fingerprint"]) {
      folders.push(`src-tauri/target/${profile}/${directory}`);
    }
  }
}

const present = [];
let total = 0;
for (const relative of folders) {
  const directory = path.resolve(root, relative);
  if (!(await localEntry(directory))?.isDirectory()) continue;
  const bytes = await sizeOf(directory);
  present.push({ relative, directory, bytes });
}
for (const { relative, directory, bytes } of present) {
  if (apply && (await localEntry(directory))?.isDirectory()) {
    await rm(directory, { recursive: true, maxRetries: 3, retryDelay: 100 });
  }
  total += bytes;
  console.log(`${relative}: ${bytes.toLocaleString("en-US")} bytes`);
}
console.log(`${apply ? "Removed" : "Reclaimable"}: ${total.toLocaleString("en-US")} bytes`);
