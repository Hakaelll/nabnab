import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.NABNAB_UI_URL || "http://127.0.0.1:1420/";
const browser = await chromium.launch({ headless: true, channel: "msedge" });
const page = await browser.newPage();
page.setDefaultTimeout(15_000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
const fixture = `
  import { mockIPC, mockWindows } from "/node_modules/@tauri-apps/api/mocks.js";
  globalThis.isTauri = true;
  mockWindows("main");
  const state = { settings: { folder: "C:/Downloads", language: "es", reducedMotion: true,
    reducedTransparency: true, trayEnabled: false }, jobs: [], library: [], collections: [] };
  globalThis.fixture = { calls: [], failure: null, pending: false, resolve: null };
  mockIPC(async (cmd, args = {}) => {
    fixture.calls.push({cmd, args});
    if (cmd === "startup") return { ...state, folder: state.settings.folder, enginesReady: true, engineError: null };
    if (cmd === "get_snapshot") return state;
    if (cmd === "inspect_media") {
      if (fixture.pending) return new Promise(resolve => { fixture.resolve = resolve; });
      if (fixture.failure) throw fixture.failure;
      return { title: "Public video", requestId: args.requestId, duration: 10, thumbnail: null,
        heights: [540, 720], hasVideo: true, hasAudio: true, entries: [], subtitleLanguages: [],
        capabilities: {video: true, audio: true, images: false, batches: false, subtitles: false} };
    }
    if (cmd === "inspect_gallery") return {id: "images", title: "Images", provider: "X / Twitter",
      assets: [], offset: 0, hasMore: false, warnings: []};
    if (["optional_components", "sessions_status", "list_courses"].includes(cmd)) return [];
    if (cmd === "engine_status") return ["yt-dlp", "FFmpeg", "ffprobe", "Deno"].map(name => ({name, status: "installed"}));
    if (cmd === "bridge_status") return {enabled: false, clients: []};
    if (cmd === "telegram_status") return {installed: false, accounts: []};
    if (cmd === "torrent_status") return {installed: false, enabled: false};
    if (cmd === "cache_status") return {bytes: 0, files: 0};
  }, { shouldMockEvents: true });
  await import("/src/main.ts");
`;

async function load() {
  await page.goto(base);
  await page.locator("#url").waitFor();
}
async function inspect(url) {
  await page.locator("#url").fill(url);
  await page.locator("#load").click();
}
try {
  await page.route(base, async route => {
    const response = await route.fetch();
    const html = await response.text();
    await route.fulfill({ response, body: html.replace(/<script type="module" src="\/src\/main\.ts[^\"]*"><\/script>/,
      '<script type="module">' + fixture + '</script>') });
  });
  await load();
  await inspect("https://x.com/author/status/123");
  await page.locator("#download").waitFor();
  assert.equal(await page.locator("#output-format").inputValue(), "mp4");
  assert.equal(await page.locator("#platform-url").count(), 0);

  await load();
  await page.locator('[data-page="platforms"]').click();
  await page.locator('[data-action="platform-open"][data-id="twitter"]').click();
  await page.locator("#platform-url").fill("https://x.com/author/status/123");
  await page.locator("#platform-form button").click();
  await page.locator("#download").waitFor();
  assert.equal(await page.locator("#output-format").inputValue(), "mp4");

  await load();
  await page.evaluate(() => { fixture.failure = { code: "no_video", message: "No video.", technical: "",
    phase: "metadata", retryable: false, retryAfter: null }; });
  await inspect("https://twitter.com/author/status/123");
  await page.locator("#platform-url").waitFor();
  assert.equal(await page.locator("#platform-url").inputValue(), "https://twitter.com/author/status/123");
  await page.locator("#platform-form button").click();
  await page.waitForFunction(() => fixture.calls.some(call => call.cmd === "inspect_gallery"));
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "inspect_media").length), 1);

  for (const code of ["authentication", "network", "rate_limited"]) {
    await load();
    await page.evaluate(code => { fixture.failure = { code, message: "Access problem", technical: "",
      phase: "metadata", retryable: false, retryAfter: null }; }, code);
    await inspect("https://x.com/author/status/123");
    await page.locator("#notification").waitFor();
    assert((await page.locator("#notification-text").textContent()).trim().length > 0);
    assert.equal(await page.locator("#platform-url").count(), 0);
  }

  for (const url of ["https://x.com/author", "https://x.com/author/status/123/photo/1", "https://www.instagram.com/p/fixture/"]) {
    await load();
    await inspect(url);
    await page.locator("#platform-url").waitFor();
    assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "inspect_media").length), 0);
  }

  await load();
  await page.evaluate(() => { fixture.pending = true; });
  await inspect("https://x.com/author/status/123");
  await page.waitForFunction(() => fixture.resolve !== null);
  await page.locator("#url").fill("https://example.org/new.mp4");
  await page.evaluate(() => { fixture.pending = false; fixture.resolve({title: "Old video", entries: [], hasAudio: true,
    hasVideo: true, capabilities: {video: true, audio: true, images: false}}); });
  await page.locator("#download").waitFor();
  assert.equal(await page.locator("#url").inputValue(), "https://example.org/new.mp4");
  assert.equal(await page.getByText("Old video", {exact: true}).count(), 0);
  assert.deepEqual(errors, []);
  console.log("X video detection, image fallback, access errors, gallery routes and stale analysis passed.");
} finally {
  await browser.close();
}
