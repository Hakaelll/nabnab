import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { removeWebviewProfile } from "./native-webview-profile.mjs";

const root = path.resolve(import.meta.dirname, "..");
const directory = path.resolve(process.env.NABNAB_SOCIAL_ARTIFACTS ?? path.join(root, "artifacts/social-downloads"));
await mkdir(directory, { recursive: true });
const profile = await mkdtemp(path.join(directory, "native-"));
const output = path.join(profile, "output");
await mkdir(output);
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const endpoint = "http://127.0.0.1:9463";
const url = process.env.NABNAB_TEST_TIKTOK_URL || "https://www.tiktok.com/@scout2015/video/6718335390845095173";
let child, browser, page;
const created = [];

async function wait(check, timeout = 30_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = await check();
    if (result) return result;
    assert.equal(child?.exitCode, null, "The isolated application exited.");
    await delay(200);
  }
  throw Error("Timed out waiting for the isolated social download.");
}
async function rpc(command, args = {}) {
  return page.evaluate(({ command, args }) => globalThis.__TAURI_INTERNALS__.invoke(command, args), { command, args });
}
try {
  assert.equal(await fetch(`${endpoint}/json/version`, {signal: AbortSignal.timeout(300)}).then(r => r.ok, () => false), false);
  child = spawn(process.env.NABNAB_SOCIAL_TEST_EXE ?? path.join(root, "src-tauri/target/debug/nabnab.exe"), [], {
    cwd: root, windowsHide: true, stdio: "ignore",
    env: { ...process.env, NABNAB_DATA_DIR: profile, NABNAB_TEST_DATA_DIR: profile,
      WEBVIEW2_USER_DATA_FOLDER: path.join(profile, "webview"),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=9463 --mute-audio" },
  });
  await wait(() => fetch(`${endpoint}/json/version`, {signal: AbortSignal.timeout(500)}).then(r => r.ok, () => false));
  browser = await chromium.connectOverCDP(endpoint);
  page = await wait(() => browser.contexts()[0]?.pages().find(page => /localhost:1420/.test(page.url())));
  await page.locator("#url").waitFor();
  const initial = await wait(() => rpc("get_snapshot").catch(() => null));
  assert.deepEqual(initial.jobs, []);
  assert.deepEqual(initial.library, []);
  await rpc("save_settings", {settings: {...initial.settings, folder: output, closeToTray: false, trayEnabled: false}});
  const results = [];
  for (const maximum of [false, true]) {
    await page.locator('button[data-page="home"]').click();
    await page.locator("#url").fill(url);
    await page.locator("#load").click();
    await page.locator("#download:enabled").waitFor();
    await page.locator("#output-format").selectOption("mp4");
    const quality = page.locator("#quality");
    const heights = await quality.locator("option").evaluateAll(options => options.map(option => Number(option.value)).filter(value => value > 0));
    assert(heights.length, "The Home preview must show the available video resolutions.");
    const height = maximum ? Math.max(...heights) : null;
    await quality.selectOption(height === null ? "" : String(height));
    const start = Date.now();
    await page.locator("#download").click();
    const added = await wait(async () => (await rpc("get_snapshot")).jobs.find(job => !created.includes(job.id)));
    created.push(added.id);
    await page.locator('button[data-page="downloads"]').click();
    const stages = new Set();
    const conversion = [];
    const job = await wait(async () => {
      const snapshot = await rpc("get_snapshot");
      const current = snapshot.jobs.find(job => job.id === added.id);
      if (!current) return null;
      stages.add(current.state);
      if (current.progress?.phase === "converting") {
        conversion.push(current.progress.percent);
        const bar = page.getByRole("progressbar", { name: /Conversion|Conversión/ });
        if (await bar.count() && conversion.length <= 3) {
          await page.screenshot({path: path.join(directory, "tiktok-converting.png")});
        }
      }
      assert.notEqual(current.state, "error", JSON.stringify(current.error));
      assert.notEqual(current.state, "cancelled");
      return current.state === "completed" ? current : null;
    }, 180_000);
    assert.equal(job.outputs.length, 1);
    const snapshot = await rpc("get_snapshot");
    const item = snapshot.library.find(item => item.path === job.outputs[0]);
    assert(item, "The completed download must be in Library.");
    assert.equal(item.videoCodec, "h264");
    assert.equal(item.audioCodec, "aac");
    assert(item.duration > 0);
    assert((await stat(item.path)).size > 0);
    assert.equal(item.contentHash, createHash("sha256").update(await readFile(item.path)).digest("hex"));
    assert.equal(path.dirname(item.path), path.toNamespacedPath(output));
    if (height !== null) assert.equal(item.height, height);
    results.push({height, state: job.state, seconds: (Date.now() - start) / 1000,
      stages: [...stages], conversion, bytes: item.size, videoCodec: item.videoCodec, audioCodec: item.audioCodec});
  }
  await page.screenshot({path: path.join(directory, "tiktok-completed.png")});
  await page.locator('[data-action="inspect-job"]').first().click();
  await page.locator('[data-action="inspect-media"]').first().click();
  await page.getByRole("button", {name: /Copiar SHA-256|Copy SHA-256/}).waitFor();
  await writeFile(path.join(directory, "native-verification.json"), JSON.stringify({url, results}, null, 2));
  console.log(JSON.stringify({results}));
} finally {
  if (page && created.length) {
    await rpc("job_action", {ids: created, action: "cancel"}).catch(() => {});
  }
  await browser?.close().catch(() => {});
  if (child?.exitCode === null && child.signalCode === null) {
    const exited = once(child, "exit");
    child.kill();
    await exited;
  }
  await removeWebviewProfile(profile);
  const resolved = await realpath(profile);
  if (path.relative(profile, resolved) !== "") throw Error("Refusing to remove a redirected social test workspace.");
  await rm(resolved, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
}
