import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { removeWebviewProfile } from "./native-webview-profile.mjs";

const root = path.resolve(import.meta.dirname, "..");
const base = path.resolve(process.env.NABNAB_PLAYBACK_ARTIFACTS || path.join(root, "artifacts/playback"));
await mkdir(base, { recursive: true });
const runDirectory = await mkdtemp(path.join(base, "native-run-"));
const data = path.join(runDirectory, "workspace");
const output = path.join(runDirectory, "output");
const downloadFolder = path.join(data, "downloads");
const webviewProfile = path.join(data, "webview");
const desktopGesture = process.env.NABNAB_PLAYBACK_DESKTOP_GESTURE === "1";
const desktopTray = process.env.NABNAB_PLAYBACK_DESKTOP_TRAY === "1";
const desktopMiniKey = process.env.NABNAB_PLAYBACK_DESKTOP_MINI_KEY === "1";
const desktopRestore = process.env.NABNAB_PLAYBACK_DESKTOP_RESTORE === "1";
const windowsMedia = process.env.NABNAB_PLAYBACK_WINDOWS_MEDIA === "1";
const embeddedBookOnly = process.env.NABNAB_PLAYBACK_EMBEDDED_BOOK === "1";
const bookGapOnly = process.env.NABNAB_PLAYBACK_BOOK_GAP === "1";
const courseResumeOnly = process.env.NABNAB_PLAYBACK_COURSE_RESUME === "1";
const lyricsOnly = process.env.NABNAB_PLAYBACK_LYRICS === "1";
const miniWheelOnly = process.env.NABNAB_PLAYBACK_MINI_WHEEL === "1";
const albumOnly = process.env.NABNAB_PLAYBACK_ALBUM === "1";
const videoChaptersOnly = process.env.NABNAB_PLAYBACK_VIDEO_CHAPTERS === "1";
const fixtureArtist = windowsMedia ? `Laboratorio nabnab · ${path.basename(runDirectory)}` : "Laboratorio nabnab";
const fixtureTitle = desktopRestore
  ? "Señal para la cola · Grabación completa de prueba para un título largo que debe dejar visibles todos los controles del minirreproductor"
  : "Señal para la cola";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const port = process.env.NABNAB_PLAYBACK_DEBUG_PORT || 9254;
const endpoint = `http://127.0.0.1:${port}`;
const ffmpeg = path.join(root, "src-tauri/engines/ffmpeg.exe");
const ffprobe = path.join(root, "src-tauri/engines/ffprobe.exe");
const video = path.join(data, "01 · Vídeo vertical ñ.mp4");
const music = path.join(data, "02 · Canción con portada.mp3");
const webm = path.join(data, "03 · Plano ancho.webm");
const mkv = path.join(data, "04 · Plano ancho.mkv");
const broken = path.join(data, "05 · Archivo dañado.mp4");
const picture = path.join(data, "cover.png");
const captions = path.join(data, "Subtítulos ñ.vtt");
const subtitles = path.join(data, "Subtítulos de prueba.srt");
const styledAss = path.join(data, "Estilos ñ.ass");
const styledSsa = path.join(data, "Estilos clásicos.ssa");
const missing = path.join(data, "06 · Archivo desplazado.mp4");
const handout = path.join(data, "Apuntes de la lección.txt");
const audioSamples = [[".wav", "pcm_s16le"], [".m4a", "aac"], [".opus", "libopus"], [".flac", "flac"]]
  .map(([extension, codec], index) => ({ file: path.join(data, `Audio ${index + 1}${extension}`), codec }));

function encode(...args) {
  return execFileSync(ffmpeg, ["-hide_banner", "-v", "error", ...args], { windowsHide: true });
}
const videoChapterMetadata = path.join(data, "video-chapters.ffmetadata");
const videoChapterTitles = ["Apertura", "Recorrido por la estación", "Cierre"];
async function prepareFixtures() {
  await writeFile(videoChapterMetadata, ";FFMETADATA1\n" + videoChapterTitles.map((title, index) =>
    `[CHAPTER]\nTIMEBASE=1/1\nSTART=${[0, 6, 15][index]}\nEND=${[6, 15, 22][index]}\ntitle=${title}\n`).join(""));
  encode("-f", "lavfi", "-i", "testsrc2=size=360x640:rate=24:duration=22",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=22", "-f", "lavfi", "-i", "sine=frequency=660:duration=22",
    "-f", "ffmetadata", "-i", videoChapterMetadata, "-map_chapters", "3",
    "-map", "0:v:0", "-map", "1:a:0", "-map", "2:a:0", "-c:v", "libopenh264", "-c:a", "aac",
    "-metadata:s:a:0", "language=spa", "-metadata:s:a:0", "handler_name=Castellano",
    "-metadata:s:a:1", "language=eng", "-metadata:s:a:1", "handler_name=Original", "-shortest", video);
  encode("-i", video, "-t", "2", "-c", "copy", missing);
  encode("-f", "lavfi", "-i", "color=c=#354551:s=100x100", "-frames:v", "1", picture);
  encode("-f", "lavfi", "-i", "aevalsrc=if(between(t\\,4\\,10)\\,0\\,sin(2*PI*82*t)*(0.14+0.30*pow(0.5+0.5*cos(2*PI*2*t)\\,8))+0.13*sin(2*PI*540*t)+0.08*sin(2*PI*4800*t)*(0.5+0.5*sin(2*PI*1.7*t))):d=50", "-i", picture,
    "-map", "0:a", "-map", "1:v", "-c:a", "libmp3lame", "-c:v", "copy", "-disposition:v", "attached_pic",
    "-metadata", `title=${fixtureTitle}`, "-metadata", `artist=${fixtureArtist}`, music);
  encode("-f", "lavfi", "-i", "testsrc2=size=720x248:rate=20:duration=6", "-f", "lavfi",
    "-i", "sine=frequency=550:duration=6", "-c:v", "libvpx-vp9", "-deadline", "realtime", "-c:a", "libopus", "-shortest", webm);
  for (const { file, codec } of audioSamples) encode("-f", "lavfi", "-i", "aevalsrc=(0.1+0.5*pow(0.5+0.5*cos(2*PI*3.5*t)\\,6))*sin(2*PI*550*t):d=10", "-c:a", codec,
    ...(windowsMedia && file === audioSamples[1].file ? ["-metadata", `artist=${fixtureArtist}`] : []), file);
  await writeFile(broken, "Archivo de prueba sin contenedor de vídeo.");
  await writeFile(captions, "WEBVTT\n\n00:00:04.000 --> 00:00:09.000\nTexto local &lt;b&gt;seguro&lt;/b&gt;\n\n00:00:05.000 --> 00:00:06.000\nSegunda línea simultánea\n");
  await writeFile(subtitles, "1\n00:00:04,000 --> 00:00:09,000\nSecond local track\n");
  await writeFile(styledAss, [
    "[Script Info]", "ScriptType: v4.00+", "PlayResX: 360", "PlayResY: 640", "ScaledBorderAndShadow: yes", "",
    "[V4+ Styles]", "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Default,Arial,30,&H0000F5FF,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,3,0,2,10,10,10,1", "",
    "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    "Dialogue: 0,0:00:04.00,0:00:08.00,Default,,0,0,0,,{\\an7\\move(20,150,165,150,0,3500)}Texto ASS",
    "Dialogue: 1,0:00:04.00,0:00:08.00,Default,,0,0,0,,{\\an7\\pos(40,310)\\1c&HFFFF00&}Otra capa",
  ].join("\n"));
  await writeFile(styledSsa, [
    "[Script Info]", "ScriptType: v4.00", "PlayResX: 360", "PlayResY: 640", "",
    "[V4 Styles]", "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, TertiaryColour, BackColour, Bold, Italic, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, AlphaLevel, Encoding",
    "Style: Default,Arial,32,16711935,16711935,0,0,-1,0,1,3,0,2,10,10,10,0,1", "",
    "[Events]", "Format: Marked, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    "Dialogue: Marked=0,0:00:04.00,0:00:08.00,Default,,0,0,0,,Texto SSA",
  ].join("\n"));
  encode("-i", webm, "-i", styledAss, "-i", styledSsa,
    "-map", "0:v", "-map", "0:a", "-map", "1:s", "-map", "2:s", "-c", "copy",
    "-metadata:s:s:0", "title=Rótulos de prueba", "-metadata:s:s:0", "language=spa",
    "-metadata:s:s:1", "title=Diálogo clásico", "-metadata:s:s:1", "language=eng", mkv);
  await writeFile(handout, "Material de estudio de prueba.\n");
}

let child, browser, page, nativeHandle, browserPid, log = "";
async function wait(check, timeout = 30_000, reason = "playback") {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const value = await check();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 90));
  }
  throw Error(`Timed out waiting for ${reason}.`);
}

function processAlive(pid) {
  try { process.kill(pid, 0); return true; }
  catch (error) { if (error.code === "ESRCH") return false; throw error; }
}

async function debuggerReady() {
  try { return (await fetch(`${endpoint}/json/version`, { signal: AbortSignal.timeout(400) })).ok; }
  catch { return false; }
}

function rpc(command, args = {}) {
  return page.evaluate(async ({ command, args }) => {
    const { invoke } = await import("/node_modules/@tauri-apps/api/core.js");
    return invoke(command, args);
  }, { command, args });
}

async function launch() {
  assert.ok(!await debuggerReady(), `A DevTools endpoint already owns ${endpoint}`);
  child = spawn(process.env.NABNAB_PLAYBACK_TEST_EXE ?? path.join(root, "src-tauri/target/debug/nabnab.exe"), [], {
    cwd: root, windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NABNAB_TEST_DATA_DIR: data, WEBVIEW2_USER_DATA_FOLDER: webviewProfile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --mute-audio` },
  });
  for (const stream of [child.stdout, child.stderr]) stream.on("data", chunk => { log = (log + chunk).slice(-6000); });
  browser = await wait(async () => {
    if (child.exitCode !== null || child.signalCode !== null) throw Error(`Native app exited ${child.exitCode ?? child.signalCode}`);
    if (await debuggerReady()) {
      try { return await chromium.connectOverCDP(endpoint, { timeout: 2000 }); }
      catch { /* The endpoint can answer before it accepts a CDP session. */ }
    }
    return null;
  }, 30_000, "a WebView2 DevTools connection");
  const cdp = await browser.newBrowserCDPSession();
  try {
    const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");
    browserPid = processInfo.find(process => process.type === "browser")?.id;
    assert.ok(Number.isSafeInteger(browserPid) && browserPid > 0, "WebView2 did not report its browser PID.");
  } finally { await cdp.detach(); }
  page = await wait(() => browser.contexts()[0]?.pages().find(tab => /:1420\/$/.test(tab.url())), 30_000, "the nabnab WebView2 page");
  return wait(async () => { try { return await rpc("get_snapshot"); } catch { return null; } }, 30_000, "the isolated nabnab library");
}

async function shutdown() {
  try { await page?.evaluate(async () => { const { getCurrentWindow } = await import("/node_modules/@tauri-apps/api/window.js"); await getCurrentWindow().close(); }); } catch {}
  if (child?.exitCode === null && child.signalCode === null) {
    await Promise.race([new Promise(resolve => child.once("exit", resolve)), new Promise(resolve => setTimeout(resolve, 4000))]);
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await new Promise(resolve => child.once("exit", resolve));
    }
  }
  await browser?.close().catch(() => {});
  if (browserPid) await wait(() => !processAlive(browserPid), 60_000, `WebView2 process ${browserPid} to release its profile`);
  if (child) await wait(async () => !await debuggerReady(), 6000, "the WebView2 DevTools endpoint to close");
  child = browser = page = browserPid = nativeHandle = null;
}

function playing() {
  return page.locator("#audio-engine").evaluate(media => ({
    time: media.currentTime, duration: media.duration, paused: media.paused, error: media.error?.code,
    width: media.videoWidth, height: media.videoHeight, src: media.currentSrc, muted: media.muted,
    volume: media.volume, rate: media.playbackRate, id: media.dataset.localPlayer, fit: getComputedStyle(media).objectFit,
  }));
}

const stage = () => page.locator("#playback-stage");
const play = id => page.locator(`.media-play[data-id="${id}"]`).click();
const clickStage = action => stage().locator(`[data-stage-action="${action}"]`).click();
const mainMinimized = () => page.evaluate(async () => {
  const { getCurrentWindow } = await import("/node_modules/@tauri-apps/api/window.js");
  return getCurrentWindow().isMinimized();
});
const clip = file => JSON.parse(execFileSync(ffprobe, ["-v", "error", "-show_streams", "-of", "json", file], { windowsHide: true })).streams;

const seekVideo = position => stage().locator("#stage-seek").evaluate((slider, position) => {
  slider.value = String(position);
  slider.dispatchEvent(new Event("input", { bubbles: true }));
}, position);

function captionPixels(canvas) {
  return canvas.evaluate(canvas => {
    const result = { yellow: 0, cyan: 0, magenta: 0, left: canvas.width };
    if (canvas.hidden) return result;
    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
    for (let offset = 0; offset < data.length; offset += 4) {
      const [red, green, blue, alpha] = data.subarray(offset, offset + 4);
      if (alpha < 200) continue;
      if (red > 190 && green > 190 && blue < 80) {
        result.yellow++;
        result.left = Math.min(result.left, (offset / 4) % canvas.width);
      }
      if (red < 80 && green > 190 && blue > 190) result.cyan++;
      if (red > 190 && green < 80 && blue > 190) result.magenta++;
    }
    return result;
  });
}

async function verifyStyledCaptions(engine) {
  const canvas = stage().locator(".stage-styled-captions");
  const select = page.locator("#stage-caption-track");
  const load = async file => {
    await page.evaluate(file => { window.nabnabStyledFixture = file; }, file);
    await clickStage("import-styled");
    await select.locator('option[value="styled"]').filter({ hasText: path.basename(file) }).waitFor({ state: "attached" });
    assert.equal(await select.inputValue(), "styled");
  };
  const pixels = () => captionPixels(canvas);
  await clickStage("toggle");
  await wait(async () => (await playing()).paused);
  await seekVideo(5);
  await load(styledAss);
  const first = await wait(async () => {
    const painted = await pixels();
    return painted.yellow > 100 && painted.cyan > 100 && painted;
  });
  assert.equal(await stage().locator(".stage-captions").isVisible(), false);
  await seekVideo(6.5);
  await wait(async () => (await pixels()).left > first.left + 20 && (await pixels()).yellow > 100);
  const box = await canvas.boundingBox();
  assert.ok(Math.abs(box.width / box.height - 360 / 640) < 0.01);
  await page.screenshot({ path: path.join(output, "video-ass.png"), animations: "disabled" });
  const offset = page.locator("#stage-caption-offset");
  await offset.fill("3");
  await offset.press("Tab");
  await canvas.waitFor({ state: "hidden" });
  await offset.fill("0");
  await offset.press("Tab");
  await canvas.waitFor({ state: "visible" });
  await load(styledSsa);
  await wait(async () => (await pixels()).magenta > 100);
  await select.selectOption({ label: "es · Local" });
  await canvas.waitFor({ state: "hidden" });
  await seekVideo(5.25);
  assert.equal(await engine.evaluate(video => video === document.getElementById("audio-engine")), true);
  await clickStage("toggle");
  console.log("Native libass preserved overlapping colors and moving ASS text, rendered SSA and respected the subtitle offset without replacing the video engine.");
}

async function verifyEmbeddedCaptions(engine, video) {
  const before = await playing();
  assert.equal(before.error, undefined, "The WebView must play the Matroska sample");
  await clickStage("toggle");
  await wait(async () => (await playing()).paused);
  await clickStage("captions");
  const canvas = stage().locator(".stage-styled-captions");
  const select = page.locator("#stage-caption-track");
  const tracks = select.locator("#stage-embedded-options option");
  await tracks.first().waitFor({ state: "attached" });
  assert.deepEqual(await tracks.allTextContents(), ["Rótulos de prueba · spa · ASS", "Diálogo clásico · eng · ASS"]);
  await assert.rejects(rpc("styled_caption_embedded", { id: "6d9df8bf-c66b-424a-b965-1adbe40bb411", video, index: 0 }),
    /not an embedded ASS\/SSA subtitle/);
  await seekVideo(4.5);
  await select.selectOption({ label: "Rótulos de prueba · spa · ASS" });
  await stage().locator("#stage-caption-origin").getByText("Integrada").waitFor();
  const first = await wait(async () => {
    const frame = await captionPixels(canvas);
    return frame.yellow > 60 && frame.cyan > 60 && frame;
  });
  await seekVideo(5.75);
  await wait(async () => {
    const frame = await captionPixels(canvas);
    return frame.yellow > 60 && frame.cyan > 60 && frame.left > first.left + 5;
  });
  await page.screenshot({ path: path.join(output, "video-embedded.png"), animations: "disabled" });
  await select.selectOption({ label: "Diálogo clásico · eng · ASS" });
  await wait(async () => {
    const frame = await captionPixels(canvas);
    return frame.magenta > 50 && frame.yellow === 0 && frame.cyan === 0;
  });
  const after = await playing();
  assert.equal(after.src, before.src);
  assert.ok(Math.abs(after.time - 5.75) < 0.05);
  assert.equal(after.paused, true);
  assert.equal(await engine.evaluate(element => element === document.getElementById("audio-engine")), true);
  await select.selectOption("");
  await canvas.waitFor({ state: "hidden" });
  console.log("Native Matroska captions retained language, colors, layers and motion while switching styles in the same paused video.");
}

async function verifyAudioTracks(engine, videoId) {
  const source = await readFile(video);
  const before = await playing();
  await play(videoId);
  await clickStage("resume");
  await wait(async () => {
    const current = await playing();
    return current.id === videoId && !current.paused && current.time > 10;
  });
  await clickStage("toggle");
  await clickStage("options");
  const select = stage().locator("#stage-audio-track");
  await select.locator("option").filter({ hasText: "Original · inglés" }).waitFor({ state: "attached" });
  const time = (await playing()).time;
  const frequency = async expected => {
    let actual;
    try {
      await wait(async () => {
        actual = await page.evaluate(() => ({
          hz: window.playbackFrequency?.(),
          decoded: document.querySelector("video").webkitAudioDecodedByteCount,
          audio: document.querySelector("video").audioTracks?.length,
        }));
        return Math.abs(actual.hz - expected) < 12;
      }, 4500);
    } catch (cause) {
      throw Error(`Expected audio at ${expected} Hz, observed ${JSON.stringify(actual)}`, { cause });
    }
  };
  await select.focus();
  await select.selectOption({ label: "Original · inglés" });
  await wait(async () => await select.isEnabled() && /\?audio=3$/.test((await playing()).src));
  assert.ok(Math.abs((await playing()).time - time) < 0.08);
  assert.equal((await playing()).paused, true);
  assert.equal(await select.evaluate(element => element === document.activeElement), true);
  await page.screenshot({ path: path.join(output, "video-audio-tracks.png"), animations: "disabled" });
  await clickStage("toggle");
  await frequency(660);
  await select.selectOption({ label: "Predeterminada del archivo" });
  await wait(async () => await select.isEnabled() && !/\?audio=/.test((await playing()).src) && !(await playing()).paused);
  await frequency(440);
  const after = await playing();
  assert.equal(after.rate, before.rate);
  assert.equal(after.volume, before.volume);
  assert.equal(after.width, 360);
  assert.equal(await engine.evaluate(element => element === document.getElementById("audio-engine")), true);
  assert.deepEqual(await readFile(video), source);
  await clickStage("back");
  console.log("WebView2 decoded both audio tracks at their original frequencies and restored the same position and player.");
}

async function seedPlaybackFixtures(videoId, audioId, handoutId, bookIds) {
  const stateFile = path.join(data, "state-v1.json");
  const state = JSON.parse(await readFile(stateFile, "utf8"));
  const asset = id => {
    const item = state.library.find(candidate => candidate.id === id);
    return { id: `asset-${id}`, title: item.name, kind: item.kind, status: "local", libraryId: id, urlRef: null, jobIds: [] };
  };
  const prior = { id: "note-fixture", text: "Nota anterior", time: 7, bookmarkId: "course-note-fixture" };
  state.library.find(item => item.id === handoutId).details.bookmarks.push({ id: prior.bookmarkId, name: prior.text, time: prior.time });
  state.courses.push({ id: "local-fixture", title: "Taller de composición", provider: "local", url: null, createdAt: 1,
    sections: [{ id: "section-fixture", title: "01 · Fundamentos", lessons: [
      { id: "lesson-video", title: "Encuadre y proporción", learned: false, assets: [asset(handoutId), asset(videoId)], notes: [prior] },
      { id: "lesson-audio", title: "Ejercicio de escucha", learned: false, assets: [asset(audioId)], notes: [] },
    ] }],
  });
  for (const [index, id] of bookIds.entries()) {
    state.library.find(item => item.id === id).details.audiobook = {
      bookId: "fixture-audiobook", bookTitle: "Lectura de prueba", chapter: index + 1, reader: null, language: "Spanish",
    };
  }
  await writeFile(stateFile, JSON.stringify(state));
}

async function openBooks() {
  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-action="library-section"][data-section="audio"]').click();
  await page.getByRole("button", { name: "Audiolibros", exact: true }).click();
}

async function verifyLocalLyrics() {
  const nextAudio = audioSamples[0].file;
  const sidecar = file => path.join(path.dirname(file), path.parse(file).name + ".lrc");
  await writeFile(sidecar(music), "[offset:250]\n[00:01.00]Entra la primera voz\n[00:04.25]Cruzan dos voces\n[00:04.25]Responde el eco\n[00:07.00]La señal se aleja\n");
  await writeFile(sidecar(nextAudio), "[00:00.00]Comienza la segunda pista\n");
  const imported = await rpc("import_paths", { paths: [music, nextAudio] });
  const first = imported.library.find(item => path.basename(item.path) === path.basename(music));
  const next = imported.library.find(item => path.basename(item.path) === path.basename(nextAudio));
  assert.ok(first && next);
  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-action="library-section"][data-section="audio"]').click();
  const track = id => page.locator(`[data-action="audio-play"][data-id="${id}"]`);
  await track(first.id).click();
  await wait(async () => (await playing()).id === first.id && !(await playing()).paused);
  await page.getByRole("button", { name:"Letras locales", exact:true }).press("Enter");
  const lines = page.locator("#audio-lyric-lines");
  await lines.waitFor();
  assert.equal(await lines.getByRole("button").count(), 3);
  await page.locator("#audio-toggle").click();
  await lines.getByRole("button", { name:/Cruzan dos voces/ }).press("Enter");
  const active = lines.locator('[aria-current="true"]');
  await active.getByText("Cruzan dos voces Responde el eco").waitFor();
  await wait(async () => Math.abs((await playing()).time - 4.5) < .05 && (await playing()).paused);
  for (const [width,height] of [[1180,780],[900,620]]) {
    await page.setViewportSize({width,height});
    await page.locator("#audio-lyrics").scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(output, `native-lyrics-${width}.png`),animations:"disabled"});
  }
  await track(next.id).click();
  await lines.getByText("Comienza la segunda pista", { exact:true }).waitFor();
  assert.equal(await lines.getByText("Cruzan dos voces", { exact:false }).count(), 0);
  console.log("Native LRC offsets, simultaneous lines, keyboard seeking and track changes passed.");
}

async function verifyEmbeddedBook() {
  const file = path.join(data, "Viaje de prueba.m4b");
  const metadata = path.join(data, "chapters.ffmetadata");
  const titles = ["Salida", "Paso de montaña", "Llegada"];
  await writeFile(metadata, `;FFMETADATA1\ntitle=Viaje de prueba\n${titles.map((title, i) =>
    `[CHAPTER]\nTIMEBASE=1/1000\nSTART=${i * 4000}\nEND=${(i + 1) * 4000}\ntitle=${title}\n`).join("")}`);
  encode("-f", "lavfi", "-i", "sine=frequency=440:duration=12", "-f", "ffmetadata", "-i", metadata,
    "-map_metadata", "1", "-map_chapters", "1", "-c:a", "aac", file);
  const imported = await rpc("import_paths", { paths: [file] });
  const item = imported.library.find(entry => path.basename(entry.path) === path.basename(file));
  assert.ok(item);
  assert.deepEqual(item.details.chapters.map(chapter => chapter.title), titles);
  const openBook = async () => {
    await openBooks();
    await page.getByRole("button", { name: "Viaje de prueba 3 capítulos" }).press("Enter");
    await page.getByRole("heading", { name: "Capítulos del archivo" }).waitFor();
    assert.deepEqual(await page.locator(".audio-book-chapters strong").allTextContents(), titles);
  };
  const save = async position => {
    await page.locator("#audio-engine").evaluate((media, time) => { media.currentTime = time; }, position);
    await wait(async () => Math.abs((await playing()).time - position) < .3);
    await page.locator("#audio-toggle").click();
    return wait(async () => {
      const {library} = await rpc("get_snapshot");
      const book = library.find(entry => entry.id === item.id);
      return Math.abs(book.details.playbackPosition - position) < .3 && book;
    });
  };
  await openBook();
  assert.equal((await playing()).id, undefined);
  const first = page.getByRole("button", { name: "Reproducir · Salida", exact: true });
  await first.press("Enter");
  await wait(async () => (await playing()).id === item.id && !(await playing()).paused && (await playing()).duration > 11);
  assert.equal(await first.evaluate(button => document.activeElement === button), true);
  const earlier = (await save(2)).details.chapterPositions[0].position;
  await page.getByRole("button", { name: "Reproducir · Paso de montaña", exact: true }).click();
  await wait(async () => !(await playing()).paused && (await playing()).time >= 4);
  const paused = await save(6.1);
  assert.deepEqual(paused.details.chapterPositions.map(point => point.start), [0,4]);
  assert.equal(paused.details.chapterPositions[0].position, earlier);
  await shutdown();
  await launch();
  windowCommand("resize", 1180, 800);
  await openBook();
  await page.getByRole("button", { name: /Continuar · Viaje de prueba · Paso de montaña · 0:02/ }).waitFor();
  await page.getByRole("button", { name: "Retomar · Salida", exact: true }).press("Enter");
  await wait(async () => !(await playing()).paused && Math.abs((await playing()).time - earlier) < .4);
  await save(2.4);
  await page.getByRole("button", { name: /Continuar · Viaje de prueba · Salida · 0:02/ }).waitFor();
  const engine = await page.locator("#audio-engine").elementHandle();
  await page.locator("#audio-sleep").selectOption("10");
  await page.locator("#audio-mini").click();
  await stage().locator("#mini-float").click();
  await wait(async () => await mainMinimized() && await page.evaluate(() => innerWidth <= 400));
  const mini = stage().locator(".mini-player");
  await mini.screenshot({path:path.join(output, "audiobook-mini.png"), animations:"disabled"});
  const speed = mini.getByRole("combobox", { name: "Velocidad", exact: true });
  const sleep = mini.getByRole("combobox", { name: "Temporizador de descanso", exact: true });
  await speed.waitFor({ timeout: 3000 });
  assert.equal(await sleep.inputValue(), "10");
  await speed.press("ArrowDown");
  await wait(async () => (await playing()).rate === 1.25);
  await mini.locator("#mini-seek").evaluate(slider => {
    slider.value = "4.5";
    slider.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await wait(async () => Math.abs((await playing()).time - 4.5) < .1);
  await sleep.focus();
  await sleep.selectOption("chapter");
  assert.ok(await sleep.evaluate(control => control === document.activeElement));
  assert.equal(await mini.evaluate(panel => panel.scrollWidth <= panel.clientWidth && panel.scrollHeight <= panel.clientHeight), true);
  await mini.screenshot({path:path.join(output, "audiobook-mini-chapter.png"), animations:"disabled"});
  await mini.getByRole("button", { name: "Reproducir", exact: true }).press("Enter");
  await wait(async () => (await playing()).paused && (await playing()).time >= 8);
  assert.ok((await playing()).time < 8.6);
  assert.equal(await sleep.inputValue(), "off");
  await mini.getByRole("button", { name: "Retroceder 15 segundos" }).press("Enter");
  await wait(async () => (await playing()).time === 0 && (await playing()).paused);
  assert.equal(await mainMinimized(), true);
  windowCommand("restore");
  await wait(async () => !await mainMinimized() && await page.evaluate(() => innerWidth >= 900
    && !document.documentElement.classList.contains("has-detached-mini")));
  await stage().waitFor({ state: "hidden" });
  assert.ok(await engine.evaluate(element => element === document.getElementById("audio-engine")));
  assert.equal(await page.locator("#audio-rate").inputValue(), "1.25");
  assert.equal(await page.locator("#audio-sleep").inputValue(), "off");
  for (const [width,height] of [[1180,780],[900,620]]) {
    await page.setViewportSize({width,height});
    const index = page.locator(".audio-book-chapters");
    assert.ok(await index.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await index.scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(output, `embedded-book-${width}.png`),animations:"disabled"});
  }
  console.log("Native M4B chapter resume, floating controls, chapter sleep timer and desktop restore passed.");
}

async function verifyBookContinuation(ids) {
  await openBooks();
  await page.locator(`[data-action="audio-play"][data-id="${ids[0]}"]`).click();
  const chapter = await wait(async () => {
    const sample = await playing();
    return sample.id === ids[0] && !sample.paused && sample.duration > 0 && sample;
  });
  await page.locator("#audio-sleep").selectOption("chapter");
  await page.locator("#audio-engine").evaluate(media => { media.currentTime = media.duration - 0.2; });
  await wait(async () => (await playing()).paused);
  const saved = await wait(async () => {
    const { library } = await rpc("get_snapshot");
    const item = library.find(item => item.id === ids[0]);
    return item.details.playbackPosition >= chapter.duration - 0.05 && item;
  });
  assert.ok(saved.details.lastPlayedAt);
  assert.equal((await playing()).id, ids[0]);
  await shutdown();
  await launch();
  await openBooks();
  await page.getByRole("button", { name: /Continuar · Lectura de prueba · Capítulo 2/ }).click();
  await wait(async () => (await playing()).id === ids[1] && !(await playing()).paused);
  assert.equal(await page.locator(".audio-next li").count(), 1);
  console.log("Native audiobook continuation retained the completed chapter across restart and opened the next chapter.");
}

async function verifyBookGap() {
  const numbers = [1, 2, 4];
  const paths = numbers.map(number => path.join(data, `Capítulo ${number}.wav`));
  for (const file of paths) encode("-f", "lavfi", "-i", "sine=frequency=440:duration=4", "-c:a", "pcm_s16le", file);
  const imported = await rpc("import_paths", { paths });
  const ids = paths.map(file => imported.library.find(item => path.basename(item.path) === path.basename(file)).id);
  await shutdown();
  const stateFile = path.join(data, "state-v1.json");
  const state = JSON.parse(await readFile(stateFile, "utf8"));
  for (const [index, id] of ids.entries()) {
    state.library.find(item => item.id === id).details.audiobook = {
      bookId: "librivox:1", bookTitle: "Lectura de prueba", chapter: numbers[index], reader: null, language: "Spanish",
    };
  }
  await writeFile(stateFile, JSON.stringify(state));
  await launch();
  await openBooks();
  const playChapter = id => page.locator(`[data-action="audio-play"][data-id="${id}"]`).click();
  const gap = () => page.getByText("Falta el capítulo 3 en Biblioteca.", { exact: true });
  await playChapter(ids[1]);
  await wait(async () => { const sample = await playing(); return sample.id === ids[1] && !sample.paused && sample.duration > 0; });
  await page.locator("#audio-engine").evaluate(media => { media.currentTime = media.duration - 0.2; });
  await gap().waitFor();
  assert.equal((await playing()).id, ids[1]);
  assert.equal((await playing()).paused, true);
  assert.equal(await page.locator(".audio-next li").count(), 0);
  await shutdown();
  await launch();
  await openBooks();
  await gap().waitFor();
  await playChapter(ids[2]);
  await wait(async () => { const sample = await playing(); return sample.id === ids[2] && !sample.paused; });
  assert.equal((await rpc("get_snapshot")).jobs.length, 0);
  console.log("WebView2 stopped at the chapter gap, restored the notice after restart and played chapter 4 on request.");
}

async function verifyCoursePlayback(videoId, musicId, audioId, handoutId) {
  await page.locator('[data-page="library"]').click();
  await play(musicId);
  await wait(async () => (await playing()).id === musicId && !(await playing()).paused);
  const engine = await page.locator("#audio-engine").elementHandle();
  const button = name => page.getByRole("button", { name, exact: true });
  await page.locator('[data-page="platforms"]').click();
  await page.locator('.platform-shortcuts [data-action="open-courses"]').click();
  await page.getByRole("button", { name: /Taller de composición/ }).click();
  assert.equal(await page.locator("audio, video").count(), 1);
  assert.equal(await button("Añadir a la cola").count(), 0);
  assert.equal((await playing()).id, musicId);
  assert.equal(await button("Usar tiempo actual").isEnabled(), false);
  await page.screenshot({ path: path.join(output, "course-video-1180x780.png"), animations: "disabled" });
  await button("Reproducir lección").press("Enter");
  await stage().locator("#stage-resume").waitFor();
  assert.equal(await engine.evaluate(node => node === document.getElementById("audio-engine")), true);
  assert.equal((await playing()).id, videoId);
  await clickStage("resume");
  await wait(async () => (await playing()).time > 10 && !(await playing()).paused);
  await clickStage("back");
  await button("Usar tiempo actual").click();
  const timestamp = Number(await page.locator("#course-note-time").inputValue());
  assert.ok(timestamp >= 10 && timestamp < 22);
  await page.locator("#course-note-text").fill("Volver al encuadre vertical");
  await button("Guardar nota").click();
  const added = page.locator(".course-note").filter({ hasText: "Volver al encuadre vertical" });
  await added.waitFor();
  const snapshot = await rpc("get_snapshot");
  const videoBookmark = snapshot.library.find(item => item.id === videoId).details.bookmarks.find(bookmark => bookmark.name === "Volver al encuadre vertical");
  assert.equal(videoBookmark?.time, timestamp);
  assert.ok(!snapshot.library.find(item => item.id === handoutId).details.bookmarks.some(bookmark => bookmark.id === videoBookmark.id));
  await page.locator(".course-note").filter({ hasText: "Nota anterior" }).getByRole("button", { name: "Eliminar nota" }).click();
  await wait(async () => !(await rpc("get_snapshot")).library.find(item => item.id === handoutId).details.bookmarks.some(bookmark => bookmark.id === "course-note-fixture"));
  await added.getByRole("button", { name: `${timestamp.toFixed(1)} s` }).click();
  await stage().waitFor();
  await wait(async () => (await playing()).paused && Math.abs((await playing()).time - timestamp) < 0.05);
  await clickStage("back");
  await button("Ejercicio de escucha").click();
  await button("Reproducir lección").click();
  await wait(async () => (await playing()).id === audioId && !(await playing()).paused);
  assert.equal(await stage().isVisible(), false);
  await page.locator("#audio-seek").evaluate(range => {
    range.value = "5";
    range.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.locator("#audio-toggle").click();
  await wait(async () => (await rpc("get_snapshot")).library.find(item => item.id === audioId).details.playbackPosition >= 4.95);
  await shutdown();
  await launch();
  await wait(async () => (await playing()).id === audioId && (await playing()).time >= 4.95);
  assert.equal((await playing()).paused, true);
  console.log("Course lessons use the shared engine, timed notes target the video, and short audio resumes after restart.");
}

async function verifyCourseResume() {
  const audio = audioSamples[0].file;
  const nextAudio = audioSamples[1].file;
  const imported = await rpc("import_paths", { paths: [video, audio, handout, nextAudio] });
  const idFor = file => imported.library.find(item => path.basename(item.path) === path.basename(file)).id;
  const videoId = idFor(video), audioId = idFor(audio), nextAudioId = idFor(nextAudio);
  await rpc("library_playback", { id: audioId, position: 5 });
  await new Promise(resolve => setTimeout(resolve, 20));
  await rpc("library_playback", { id: videoId, position: 8 });
  const saved = (await rpc("get_snapshot")).library;
  assert.ok(saved.find(item => item.id === videoId).details.lastPlayedAt > saved.find(item => item.id === audioId).details.lastPlayedAt);
  await shutdown();
  await seedPlaybackFixtures(videoId, audioId, idFor(handout), []);
  const stateFile = path.join(data, "state-v1.json");
  const state = JSON.parse(await readFile(stateFile, "utf8"));
  const [firstUnit] = state.courses[0].sections;
  const [videoLesson, audioLesson] = firstUnit.lessons;
  const [reading] = videoLesson.assets.splice(0, 1);
  firstUnit.lessons = [{ id: "intro-fixture", title: "Introducción", learned: true, notes: [], assets: [] }, videoLesson];
  state.courses[0].sections.push({ id: "next-section", title: "02 · Práctica", lessons: [
    audioLesson,
    { id: "next-reading", title: "Lectura práctica", learned: false, assets: [reading], notes: [] },
    { id: "next-audio", title: "Segundo ejercicio", learned: false, notes: [], assets: [
      { id: "next-audio-asset", title: "Audio", kind: "audio", status: "local", libraryId: nextAudioId, jobIds: [] },
    ] },
  ] });
  await writeFile(stateFile, JSON.stringify(state));
  await launch();
  await page.getByRole("button", { name: "Plataformas", exact: true }).click();
  await page.locator('.platform-shortcuts [data-action="open-courses"]').click();
  await page.getByRole("button", { name: /Taller de composición/ }).click();
  const resume = page.getByRole("button", { name: "Retomar lección", exact: true });
  assert.match(await page.locator(".course-resume").innerText(), /Encuadre y proporción[\s\S]*Guardado en 0:08/);
  assert.equal((await playing()).id, undefined);
  await resume.press("Enter");
  await wait(async () => { const sample = await playing(); return sample.id === videoId && sample.time >= 8 && !sample.paused; });
  await clickStage("back");
  await page.getByRole("heading", { name: "Encuadre y proporción", exact: true }).waitFor();
  await page.getByText("Nota anterior", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Marcar aprendida", exact: true }).press("Enter");
  assert.match(await page.locator(".course-resume").innerText(), /Ejercicio de escucha[\s\S]*Guardado en 0:05/);
  await resume.press("Enter");
  await wait(async () => { const sample = await playing(); return sample.id === audioId && sample.time >= 5 && !sample.paused; });
  assert.equal(await stage().isVisible(), false);
  assert.equal(await page.locator("#course-study-title").evaluate(heading => heading === document.activeElement), true);
  await page.getByRole("button", { name: "Marcar aprendida", exact: true }).press("Enter");
  const next = page.getByRole("region", { name: "Siguiente lección" });
  const openNext = next.getByRole("button", { name: "Abrir siguiente" });
  await openNext.waitFor();
  assert.match(await next.innerText(), /Lectura práctica/);
  await openNext.press("Enter");
  await page.waitForFunction(() => document.activeElement?.id === "course-study-title" && document.activeElement.textContent === "Lectura práctica");
  assert.equal((await playing()).id, audioId);
  await page.getByRole("button", { name: "Marcar aprendida", exact: true }).press("Enter");
  const playNext = next.getByRole("button", { name: "Reproducir siguiente" });
  await playNext.waitFor();
  assert.match(await next.innerText(), /Segundo ejercicio/);
  await playNext.press("Enter");
  await wait(async () => { const sample = await playing(); return sample.id === nextAudioId && sample.time < 3 && !sample.paused; });
  assert.equal((await rpc("get_snapshot")).jobs.length, 0);
  console.log("Course resume restored saved playback, then opened the unread lesson and started the next recording.");
}

async function downloadDuringPlayback(itemId) {
  const { job, observations } = await page.evaluate(async () => {
    const { invoke } = await import("/node_modules/@tauri-apps/api/core.js");
    const { listen } = await import("/node_modules/@tauri-apps/api/event.js");
    const media = document.getElementById("audio-engine");
    const clientRequest = crypto.randomUUID();
    const observations = [];
    const { promise, resolve, reject } = Promise.withResolvers();
    const timer = setTimeout(() => reject(Error("Sample download did not reach a terminal state.")), 30_000);
    const unlisten = await listen("job-update", ({ payload: job }) => {
      if (job.clientRequest !== clientRequest) return;
      observations.push({ state: job.state, id: media.dataset.localPlayer, time: media.currentTime,
        paused: media.paused, bytes: job.progress?.downloaded ?? 0 });
      if (["completed", "error", "cancelled"].includes(job.state)) resolve(job);
    });
    try {
      await invoke("queue_download", {
        urls: ["https://developer.mozilla.org/shared-assets/videos/flower.mp4"], titles: ["MDN video sample"],
        format: "source", height: null, audioBitrate: null, subtitleLanguage: null, clientRequest,
      });
      return { job: await promise, observations };
    } finally {
      clearTimeout(timer);
      unlisten();
    }
  });
  assert.equal(job.state, "completed", JSON.stringify(job.error));
  const active = observations.filter(sample => sample.state === "downloading");
  assert.ok(active.some(sample => sample.bytes > 0), JSON.stringify(observations));
  assert.ok(observations.every(sample => sample.id === itemId && !sample.paused), JSON.stringify(observations));
  const elapsed = observations.at(-1).time - active[0].time;
  assert.ok(elapsed > 0, JSON.stringify(observations));
  const { size } = await stat(job.outputs[0]);
  assert.ok(size > 0 && size <= 4 * 1024 * 1024);
  assert.ok(clip(job.outputs[0]).some(stream => stream.codec_type === "video"));
  console.log(JSON.stringify({ downloadedDuringPlayback: size, elapsed }));
}

function windowCommand(operation, width = 0, height = 0) {
  const command = operation === "resize"
    ? `[Nabnab.PlaybackTestWindow]::SetWindowPos($window, [IntPtr]0, 0, 0, ${width}, ${height}, 0x4016)`
    : `[Nabnab.PlaybackTestWindow]::PostMessageW($window, 0x112, [IntPtr]${operation === "minimize" ? "0xf020" : "0xf120"}, [IntPtr]0)`;
  nativeHandle = Number(execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `
    Add-Type -Name PlaybackTestWindow -Namespace Nabnab -MemberDefinition @'
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool PostMessageW(System.IntPtr handle, uint message, System.IntPtr command, System.IntPtr unused);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetWindowPos(System.IntPtr handle, System.IntPtr after, int x, int y, int width, int height, uint flags);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr SetThreadDpiAwarenessContext(System.IntPtr awareness);
'@
    [void][Nabnab.PlaybackTestWindow]::SetThreadDpiAwarenessContext([IntPtr](-4))
    $window = ${nativeHandle ? `[IntPtr]${nativeHandle}` : `(Get-Process -Id ${child.pid} -ErrorAction Stop).MainWindowHandle`}
    if (!$window -or !(${command})) { exit 1 }
    $window.ToInt64()
  `], { windowsHide: true, encoding: "utf8" }).trim());
  assert.ok(Number.isSafeInteger(nativeHandle) && nativeHandle > 0);
}

function trayMini(select) {
  return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `
    Add-Type -AssemblyName System.Drawing
    Add-Type -Name PlaybackTrayMenu -Namespace Nabnab -MemberDefinition @'
    [System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)]
    public struct Rect { public int Left, Top, Right, Bottom; }
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr FindWindowExW(System.IntPtr parent, System.IntPtr after, [System.Runtime.InteropServices.MarshalAs(System.Runtime.InteropServices.UnmanagedType.LPWStr)] string name, System.IntPtr title);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr window, out uint process);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool PostMessageW(System.IntPtr window, uint message, System.IntPtr wParam, System.IntPtr lParam);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool IsWindowVisible(System.IntPtr window);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool GetWindowRect(System.IntPtr window, out Rect rect);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr SendMessageW(System.IntPtr window, uint message, System.IntPtr wParam, System.IntPtr lParam);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern uint GetMenuState(System.IntPtr menu, uint item, uint flags);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern int GetMenuItemCount(System.IntPtr menu);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern void mouse_event(uint flags, int x, int y, int data, System.UIntPtr extra);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr SetThreadDpiAwarenessContext(System.IntPtr awareness);
'@
    $api = [Nabnab.PlaybackTrayMenu]
    [void]$api::SetThreadDpiAwarenessContext([IntPtr](-4))
    function Find-OwnedWindow($className) {
      $window = [IntPtr]::Zero
      while (($window = $api::FindWindowExW([IntPtr]0, $window, $className, [IntPtr]0)) -ne [IntPtr]::Zero) {
        [uint32]$owner = 0
        [void]$api::GetWindowThreadProcessId($window, [ref]$owner)
        if ($owner -eq ${child.pid} -and ($className -ne '#32768' -or $api::IsWindowVisible($window))) { return $window }
      }
      return [IntPtr]::Zero
    }
    $tray = Find-OwnedWindow 'tray_icon_app'
    if ($tray -eq [IntPtr]::Zero) { throw 'The fixture tray icon was not created.' }
    # Deliver the right-click notification used by the pinned tray-icon crate.
    [void]$api::SetCursorPos(120, 220)
    if (!$api::PostMessageW($tray, 6002, [IntPtr]0, [IntPtr]0x205)) { throw 'Could not open the tray menu.' }
    $popup = [IntPtr]::Zero
    try {
      for ($attempt = 0; $attempt -lt 40 -and $popup -eq [IntPtr]::Zero; $attempt++) {
        Start-Sleep -Milliseconds 50
        $popup = Find-OwnedWindow '#32768'
      }
      if ($popup -eq [IntPtr]::Zero) { throw 'The native tray popup did not appear.' }
      Start-Sleep -Milliseconds 150
      $rect = [Nabnab.PlaybackTrayMenu+Rect]::new()
      if (!$api::GetWindowRect($popup, [ref]$rect)) { throw 'Could not locate the native tray menu.' }
      $width = $rect.Right - $rect.Left
      $height = $rect.Bottom - $rect.Top
      if ($width -lt 1 -or $width -gt 500 -or $height -lt 1 -or $height -gt 240) { throw "Unexpected native tray menu bounds $width x $height." }
      $bitmap = [System.Drawing.Bitmap]::new($width, $height)
      $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
      try {
        $graphics.CopyFromScreen($rect.Left, $rect.Top, 0, 0, $bitmap.Size)
        $bitmap.Save('${path.join(output, select ? "tray-menu-active.png" : "tray-menu-idle.png").replaceAll("'", "''")}')
      } finally {
        $graphics.Dispose()
        $bitmap.Dispose()
      }
      $menu = $api::SendMessageW($popup, 0x1e1, [IntPtr]0, [IntPtr]0)
      if ($api::GetMenuItemCount($menu) -ne 3) { throw "Expected three entries in the native tray menu. Found $($api::GetMenuItemCount($menu))." }
      $enabled = ($api::GetMenuState($menu, 1, 0x400) -band 3) -eq 0
      if (${select ? "$true" : "$false"} -and $enabled) {
        # The mini player is the middle of three equally sized native command rows.
        [void]$api::SetCursorPos(($rect.Left + $rect.Right) / 2, ($rect.Top + $rect.Bottom) / 2)
        $api::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero)
        $api::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
        $popup = [IntPtr]::Zero
      }
      if ($enabled) { 'enabled' } else { 'disabled' }
    } finally {
      if ($popup -ne [IntPtr]::Zero) { [void]$api::PostMessageW($tray, 0x1f, [IntPtr]0, [IntPtr]0) }
    }
  `], { windowsHide: true, encoding: "utf8", timeout: 8000 }).trim();
}

function desktopMiniShortcut(press) {
  return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `
    Add-Type -Name PlaybackMiniKey -Namespace Nabnab -MemberDefinition @'
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, System.UIntPtr extra);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool RegisterHotKey(System.IntPtr window, int id, uint modifiers, uint key);
    [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool UnregisterHotKey(System.IntPtr window, int id);
'@
    if ('${press}' -eq 'false') {
      $available = [Nabnab.PlaybackMiniKey]::RegisterHotKey([IntPtr]::Zero, 1, 6, 0x4d)
      if ($available) { [void][Nabnab.PlaybackMiniKey]::UnregisterHotKey([IntPtr]::Zero, 1) }
      $available
      exit
    }
    foreach ($key in @(0x11, 0x10, 0x4d)) { [Nabnab.PlaybackMiniKey]::keybd_event($key, 0, 0, [UIntPtr]::Zero) }
    foreach ($key in @(0x4d, 0x10, 0x11)) { [Nabnab.PlaybackMiniKey]::keybd_event($key, 0, 2, [UIntPtr]::Zero) }
  `], { windowsHide: true, encoding: "utf8", timeout: 8000 }).trim();
}

async function openMiniFromDesktop(kind, original, trigger) {
  const before = await playing();
  assert.equal(await stage().getAttribute("data-mini"), null);
  windowCommand("minimize");
  await wait(mainMinimized);
  if (trigger === "tray") assert.equal(trayMini(true), "enabled");
  else {
    assert.equal(desktopMiniShortcut(false), "False");
    desktopMiniShortcut(true);
  }
  await wait(async () => await mainMinimized() && await page.evaluate(() => innerWidth <= 400));
  assert.equal(await stage().getAttribute("data-mini"), kind);
  assert.equal(await original.evaluate(element => element === document.getElementById("audio-engine")), true);
  assert.equal((await playing()).id, before.id);
  assert.equal((await playing()).paused, before.paused);
  if (!before.paused) await wait(async () => (await playing()).time > before.time + 0.2);
  await page.locator("#mini-toggle").click();
  await wait(async () => (await playing()).paused !== before.paused);
  await page.locator("#mini-toggle").click();
  await wait(async () => (await playing()).paused === before.paused);
  assert.equal(await mainMinimized(), true);
  console.log(`Opened the ${kind} mini player using ${trigger} while the main window stayed minimized.`);
}

async function restoreFloatingMini(original) {
  const maximize = page.locator("#maximize");
  const wasMaximized = await maximize.getAttribute("data-maximized") === "true";
  if (!wasMaximized) await maximize.click();
  await wait(async () => (await maximize.getAttribute("data-maximized")) === "true");
  for (let attempt = 0; attempt < 2; attempt++) {
    const before = await playing();
    await page.locator("#audio-mini").click();
    await stage().locator("#mini-float").click();
    await wait(async () => await mainMinimized() && await page.evaluate(() => innerWidth <= 400));
    const dimensions = await stage().evaluate(panel => {
      const title = panel.querySelector("#mini-title");
      return { clippedTitle: title.scrollWidth > title.clientWidth, fit: ["#mini-dock", "#mini-wheel", "#mini-duration"]
        .every(id => panel.querySelector(id).getBoundingClientRect().right <= panel.getBoundingClientRect().right) };
    });
    assert.deepEqual(dimensions, { clippedTitle: true, fit: true });
    if (attempt === 0) await stage().screenshot({ path: path.join(output, "mini-long-title.png"), animations: "disabled" });
    windowCommand("restore");
    await wait(async () => !await mainMinimized() && await page.evaluate(() => innerWidth >= 900
      && !document.documentElement.classList.contains("has-detached-mini")
      && getComputedStyle(document.querySelector(".app-shell")).display !== "none"));
    await stage().waitFor({ state: "hidden" });
    assert.equal(await original.evaluate(element => element === document.getElementById("audio-engine")), true);
    assert.equal((await playing()).id, before.id);
    assert.equal((await playing()).paused, before.paused);
    assert.ok((await playing()).time >= before.time);
    assert.equal(await rpc("playback_mini_window", { action: "detach-audio", onlyWhenMinimized: true }), false);
  }
  if (!wasMaximized) await maximize.click();
  console.log("Restoring the maximized main window twice docked the mini, retained playback, and ignored a stale minimize request.");
}

async function verifyFloatingMiniWheel() {
  windowCommand("resize", 1180, 800);
  await wait(() => page.evaluate(() => innerWidth >= 900));
  const files = [video, music, ...audioSamples.map(sample => sample.file)];
  const imported = await rpc("import_paths", { paths: files });
  const track = name => imported.library.find(item => path.basename(item.path) === name);
  const playingItem = track(path.basename(audioSamples[2].file));
  assert.ok(playingItem);
  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-action="library-section"][data-section="audio"]').click();
  await page.locator(`[data-action="audio-play"][data-id="${playingItem.id}"]`).click();
  await wait(async () => (await playing()).id === playingItem.id && !(await playing()).paused);
  await page.locator("#audio-toggle").click();
  const original = await page.locator("#audio-engine").elementHandle();
  await page.locator("#audio-mini").click();
  await page.locator("#mini-float").click();
  await wait(async () => await mainMinimized() && await page.evaluate(() => innerWidth <= 400));
  await page.locator("#mini-wheel").press("Enter");
  const wheel = page.locator("#track-wheel");
  await wheel.waitFor();
  const clipped = await wheel.locator('.track-wheel-card:not([aria-hidden="true"])').evaluateAll(cards => cards
    .filter(card => {
      const bounds = card.getBoundingClientRect();
      return bounds.top < 0 || bounds.bottom > innerHeight || bounds.left < 0 || bounds.right > innerWidth;
    }).map(card => card.title));
  assert.deepEqual(clipped, [], "Visible Quick Skip cards must fit in the floating mini player");
  const central = wheel.locator('[data-offset="0"]');
  const selected = await central.getAttribute("data-position");
  await wheel.press("ArrowUp");
  assert.equal(Number(await central.getAttribute("data-position")), Number(selected) - 1);
  await page.screenshot({ path: path.join(output, "floating-mini-wheel.png"), animations: "disabled" });
  await wheel.getByRole("button", { name: "Cerrar salto rápido", exact: true }).click();
  await wheel.waitFor({ state: "hidden" });
  assert.ok(await page.locator("#mini-wheel").evaluate(button => button === document.activeElement));
  assert.equal((await playing()).id, playingItem.id);
  await page.locator("#mini-wheel").press("Enter");
  await wheel.press("ArrowDown");
  await wheel.press("Enter");
  await wheel.waitFor({ state: "hidden" });
  await wait(async () => (await playing()).id !== playingItem.id && !(await playing()).paused);
  assert.equal(await mainMinimized(), true);
  assert.ok(await original.evaluate(element => element === document.getElementById("audio-engine")));
  windowCommand("restore");
  await wait(async () => !await mainMinimized() && await page.evaluate(() => innerWidth >= 900
    && !document.documentElement.classList.contains("has-detached-mini")));
  await stage().waitFor({ state: "hidden" });
  assert.ok(await original.evaluate(element => element === document.getElementById("audio-engine")));
  console.log("Floating Quick Skip cards, keyboard selection and desktop restore passed.");

  for (const kind of ["audio", "video"]) {
    if (kind === "video") {
      await page.locator('[data-action="library-section"][data-section="files"]').click();
      await play(track(path.basename(video)).id);
      await stage().locator("#stage-mini").click();
    } else {
      await page.locator("#audio-mini").click();
    }
    await page.locator("#mini-float").click();
    await wait(async () => await mainMinimized() && await page.evaluate(() => innerWidth <= 400));
    assert.equal(await stage().getAttribute("data-mini"), kind);
    const stop = page.getByRole("button", {name: "Detener reproducción", exact: true});
    assert.ok(await stop.evaluate(button => {
      const bounds = button.getBoundingClientRect();
      return bounds.width > 0 && bounds.left >= 0 && bounds.right <= innerWidth;
    }));
    await stop.press("Enter");
    await wait(async () => !await mainMinimized() && await page.evaluate(() => innerWidth >= 900
      && !document.documentElement.classList.contains("has-detached-mini")
      && getComputedStyle(document.querySelector(".app-shell")).display !== "none"));
    await stage().waitFor({state: "hidden"});
    await page.locator("#audio-player").waitFor({state: "hidden"});
    assert.equal((await playing()).id, undefined);
    assert.equal((await playing()).paused, true);
    assert.ok(await original.evaluate(element => element === document.getElementById("audio-engine")));
  }
  console.log("Stopping playback in both floating mini players restored nabnab and cleared the session.");
}

function windowsMediaControl(title, operation = "status") {
  const output = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new()
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
    $mediaType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]
    $asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
      $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1
    } | Where-Object { $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation?1' } | Select-Object -First 1
    function Wait-Operation($operation, [type]$resultType) {
      $asTask.MakeGenericMethod($resultType).Invoke($null,@($operation)).GetAwaiter().GetResult()
    }
    $manager = Wait-Operation ($managerType::RequestAsync()) $managerType
    foreach ($session in $manager.GetSessions()) {
      if ($session.SourceAppUserModelId -ne 'msedgewebview2.exe') { continue }
      $media = Wait-Operation ($session.TryGetMediaPropertiesAsync()) $mediaType
      if ($media.Title -ne $env:NABNAB_TEST_MEDIA_TITLE -or $media.Artist -ne $env:NABNAB_TEST_MEDIA_ARTIST) { continue }
      $accepted = switch ($env:NABNAB_TEST_MEDIA_OPERATION) {
        'pause' { Wait-Operation ($session.TryPauseAsync()) ([bool]) }
        'play' { Wait-Operation ($session.TryPlayAsync()) ([bool]) }
        'next' { Wait-Operation ($session.TrySkipNextAsync()) ([bool]) }
        'previous' { Wait-Operation ($session.TrySkipPreviousAsync()) ([bool]) }
        'seek' { Wait-Operation ($session.TryChangePlaybackPositionAsync(0)) ([bool]) }
      }
      [pscustomobject]@{ artist=$media.Artist; cover=$null -ne $media.Thumbnail; accepted=$accepted } | ConvertTo-Json -Compress
      break
    }
  `], {
    encoding: "utf8", windowsHide: true, timeout: 8000,
    env: { ...process.env, NABNAB_TEST_MEDIA_TITLE: title, NABNAB_TEST_MEDIA_ARTIST: fixtureArtist, NABNAB_TEST_MEDIA_OPERATION: operation },
  }).trim();
  return output ? JSON.parse(output) : null;
}

async function verifyWindowsMedia(covered, plain) {
  const title = track => track.details?.audio?.title || path.parse(track.name).name;
  for (const item of [covered, plain]) await page.locator(`[data-select-media="${item.id}"]`).check();
  await play(covered.id);
  const engine = await page.locator("#audio-engine").elementHandle();
  await wait(async () => (await playing()).id === covered.id && !(await playing()).paused);
  await wait(() => windowsMediaControl(title(covered))?.cover);
  assert.equal(windowsMediaControl(title(covered)).artist, covered.details.audio.artist);
  const cursor = await page.evaluate(() => JSON.parse(localStorage.getItem("nabnab.playback.v1")).queue.cursor);
  const forward = cursor === 0 ? "next" : "previous";
  const backward = cursor === 0 ? "previous" : "next";
  windowCommand("minimize");
  await wait(mainMinimized);
  try {
    assert.equal(windowsMediaControl(title(covered), "pause")?.accepted, true);
    await wait(async () => (await playing()).paused);
    assert.equal(windowsMediaControl(title(covered), "play")?.accepted, true);
    await wait(async () => !(await playing()).paused);
    assert.equal(windowsMediaControl(title(covered), "seek")?.accepted, true);
    await wait(async () => (await playing()).time < 1);
    assert.equal(windowsMediaControl(title(covered), forward)?.accepted, true);
    await wait(async () => (await playing()).id === plain.id && !(await playing()).paused);
    const withoutCover = await wait(() => windowsMediaControl(title(plain)));
    assert.equal(withoutCover.cover, false);
    assert.equal(windowsMediaControl(title(plain), "seek")?.accepted, true);
    await wait(async () => (await playing()).time < 1);
    assert.equal(windowsMediaControl(title(plain), backward)?.accepted, true);
    await wait(async () => (await playing()).id === covered.id && !(await playing()).paused);
    assert.equal(await engine.evaluate(element => element === document.getElementById("audio-engine")), true);
    assert.equal(await mainMinimized(), true);
    await page.locator("#audio-close").evaluate(button => button.click());
    await wait(() => windowsMediaControl(title(covered)) === null);
  } finally {
    windowCommand("restore");
    await wait(async () => !await mainMinimized());
  }
  await page.locator('[data-action="clear-library-selection"]').click();
  console.log("Windows published local artwork and controlled pause, resume, seek and both queue directions while minimized.");
}

async function verifyDesktopWheel(original, selectedTracks, fromMini = false) {
  const overlay = await wait(() => browser.contexts()[0]?.pages().find(tab => tab.url().includes("/quick-skip.html")));
  overlay.on("pageerror", error => { log += `\nQuick Skip: ${error.message}`; });
  const other = fromMini ? null : spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-STA", "-Command", `
    Add-Type -AssemblyName System.Windows.Forms
    $work = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
    $form = [Windows.Forms.Form]::new()
    $form.Text = 'Nabnab playback test window'
    $form.StartPosition = 'Manual'
    $form.SetBounds($work.Right - 450, $work.Top + 180, 420, 280)
    $form.TopMost = $true
    $form.Add_Shown({ $form.Activate(); [Console]::WriteLine("ready:$($form.Handle.ToInt64())") })
    [Windows.Forms.Application]::Run($form)
  `], { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let readyOutput = "";
  other?.stdout.on("data", bytes => { readyOutput += String(bytes); });
  other?.stderr.on("data", bytes => { log += String(bytes); });
  const owner = other?.pid ?? child.pid;
  const fixtureHandle = () => Number(/ready:(\d+)\r?\n/.exec(readyOutput)?.[1] ?? 0);
  function desktop(operation, delta = 0) {
    return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `
      Add-Type -Name DesktopWheelInput -Namespace Nabnab -MemberDefinition @'
      public struct Point { public int X, Y; }
      public struct Rect { public int Left, Top, Right, Bottom; }
      [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();
      [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint process);
      [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr WindowFromPoint(Point point);
      [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool GetWindowRect(System.IntPtr window, out Rect rect);
      [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetWindowPos(System.IntPtr window, System.IntPtr after, int x, int y, int width, int height, uint flags);
      [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
      [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, System.UIntPtr extra);
      [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern void mouse_event(uint flags, int x, int y, int data, System.UIntPtr extra);
      [System.Runtime.InteropServices.DllImport("user32.dll")] public static extern System.IntPtr SetThreadDpiAwarenessContext(System.IntPtr awareness);
'@
      $api = [Nabnab.DesktopWheelInput]
      [uint32]$owner = 0
      [void]$api::GetWindowThreadProcessId($api::GetForegroundWindow(), [ref]$owner)
      $owner
      if ('${operation}' -eq 'release') { $api::keybd_event(0xA4, 0, 2, [UIntPtr]::Zero); exit }
      if ('${operation}' -eq 'focus') {
        [void]$api::SetThreadDpiAwarenessContext([IntPtr](-4))
        $fixture = [IntPtr]${fixtureHandle()}
        if (!$api::SetWindowPos($fixture, [IntPtr](-1), 0, 0, 0, 0, 0x43)) { throw 'Could not show the fixture window.' }
        $rect = [Nabnab.DesktopWheelInput+Rect]::new()
        if (!$api::GetWindowRect($fixture, [ref]$rect)) { throw 'The fixture window has no bounds.' }
        $point = [Nabnab.DesktopWheelInput+Point]::new()
        $point.X = ($rect.Left + $rect.Right) / 2
        $point.Y = ($rect.Top + $rect.Bottom) / 2
        [void]$api::GetWindowThreadProcessId($api::WindowFromPoint($point), [ref]$owner)
        if ($owner -ne ${owner}) { throw 'The fixture window is not under the pointer.' }
        [void]$api::SetCursorPos($point.X, $point.Y)
        $api::mouse_event(2, 0, 0, 0, [UIntPtr]::Zero)
        $api::mouse_event(4, 0, 0, 0, [UIntPtr]::Zero)
        exit
      }
      if ($owner -ne ${owner}) { exit }
      if ('${operation}' -eq 'open') {
        [void]$api::SetThreadDpiAwarenessContext([IntPtr](-4))
        Add-Type -AssemblyName System.Windows.Forms
        $work = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
        [void]$api::SetCursorPos($work.Right - 90, $work.Top + 300)
        $api::keybd_event(0xA4, 0, 0, [UIntPtr]::Zero)
        Start-Sleep -Milliseconds 35
      }
      if (${delta} -ne 0) { $api::mouse_event(0x800, 0, 0, ${delta}, [UIntPtr]::Zero) }
      if ('${operation}' -eq 'cancel') {
        $api::keybd_event(0x1B, 0, 0, [UIntPtr]::Zero)
        $api::keybd_event(0x1B, 0, 2, [UIntPtr]::Zero)
      }
    `], { windowsHide: true, encoding: "utf8" }).trim();
  }

  const wheel = overlay.locator("#track-wheel");
  const central = wheel.locator('[data-offset="0"]');
  const visible = () => page.evaluate(async () => {
    const { Window } = await import("/node_modules/@tauri-apps/api/window.js");
    return new Window("quick-skip", { skip: true }).isVisible();
  });
  try {
    if (other) {
      await wait(fixtureHandle);
      desktop("focus");
    }
    await wait(() => desktop("status") === String(owner), 7000);
    const before = (await playing()).id;
    const expected = selectedTracks.find(item => item.name === path.basename(music)).id;
    const queue = await page.evaluate(() => JSON.parse(localStorage.getItem("nabnab.playback.v1")).queue);
    const coverPosition = queue.order.findIndex(index => queue.tracks[index] === expected);
    const distance = coverPosition - queue.cursor;
    assert.ok(coverPosition >= 0 && distance !== 0);
    assert.equal(desktop("open", -120 * Math.sign(distance)), String(owner));
    await central.waitFor({ timeout: 8000 });
    assert.equal(await wheel.getAttribute("data-side"), "left");
    if (Math.abs(distance) > 1) assert.equal(desktop("step", -120 * (distance - Math.sign(distance))), String(owner));
    await wait(async () => (await central.getAttribute("data-position")) === String(coverPosition));
    assert.equal((await playing()).id, before);
    assert.equal(await mainMinimized(), true);
    assert.equal(await visible(), true);
    await central.locator(".audio-cover img").waitFor();
    const screenshot = await overlay.screenshot({
      path: path.join(output, fromMini ? "quick-skip-with-mini.png" : "quick-skip-desktop.png"),
      omitBackground: true,
    });
    if (fromMini) {
      const alpha = await overlay.evaluate(async png => {
        const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), byte => byte.charCodeAt(0))], { type: "image/png" }));
        const context = new OffscreenCanvas(image.width, image.height).getContext("2d");
        context.drawImage(image, 0, 0);
        return context.getImageData(Math.floor(image.width / 2), Math.floor(image.height / 10), 1, 1).data[3];
      }, screenshot.toString("base64"));
      assert.equal(alpha, 0, "The desktop behind the wheel must remain visible outside the controls.");
      assert.equal(desktop("step", 120 * distance), String(owner));
      await wait(async () => (await central.getAttribute("data-position")) === String(queue.cursor));
      assert.equal(desktop("release"), String(owner));
      await wait(async () => !await visible());
      assert.equal(desktop("status"), String(owner));
      assert.equal(await stage().getAttribute("data-mini"), "audio");
      assert.equal((await playing()).id, before);
      console.log("The native wheel opened at the desktop pointer and preserved focus on the floating audio mini player.");
      return;
    }
    assert.equal(desktop("release"), String(owner));
    await wheel.waitFor({ state: "hidden" });
    await wait(async () => !await visible());
    assert.equal(desktop("status"), String(owner));
    await wait(async () => {
      const current = await playing();
      return current.id === expected && !current.paused && current.time > 0.15;
    });
    assert.equal(await mainMinimized(), true);
    assert.equal(await stage().getAttribute("data-mini"), null);
    assert.equal(await original.evaluate(element => element === document.getElementById("audio-engine")), true);
    assert.equal(desktop("open", 120 * Math.sign(distance)), String(owner));
    await central.waitFor();
    assert.equal(desktop("cancel"), String(owner));
    await wheel.waitFor({ state: "hidden" });
    desktop("release");
    assert.equal((await playing()).id, expected);
    await page.locator("#audio-close").evaluate(button => button.click());
    await wait(() => page.evaluate(() => JSON.parse(localStorage.getItem("nabnab.playback.v1")).queue === null));
    assert.equal(desktop("open", -120), String(owner));
    assert.equal(desktop("release"), String(owner));
    assert.equal(await visible(), false);
    assert.equal(await mainMinimized(), true);
    console.log("Desktop Alt + wheel committed and canceled while minimized and stayed closed after stopping playback.");
  } finally {
    desktop("release");
    other?.kill();
  }
}

async function av1Fixture() {
  const result = await page.evaluate(async () => {
    if (typeof VideoEncoder === "undefined") return null;
    const width = 256, height = 144, count = 36, rate = 24;
    const config = { codec: "av01.0.04M.08", width, height, bitrate: 160000, framerate: rate, hardwareAcceleration: "prefer-software" };
    if (!(await VideoEncoder.isConfigSupported(config)).supported) return null;
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    const frames = [];
    let failure = "";
    const encoder = new VideoEncoder({
      output(chunk) {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        frames.push({ timestamp: chunk.timestamp, data: Array.from(data) });
      },
      error(error) { failure = error.message; },
    });
    encoder.configure(config);
    for (let index = 0; index < count; index++) {
      context.fillStyle = "#16213a"; context.fillRect(0, 0, width, height);
      context.fillStyle = "#71d4cd"; context.fillRect(index * 5, 40, 42, 60);
      const frame = new VideoFrame(canvas, { timestamp: Math.round(index * 1e6 / rate) });
      encoder.encode(frame, { keyFrame: index === 0 }); frame.close();
    }
    await encoder.flush(); encoder.close();
    if (failure || !frames.length) throw Error(failure || "AV1 encoder returned no frames");
    return { width, height, rate, frames };
  }).catch(error => { console.log(JSON.stringify({ av1Fixture: "unavailable", detail: error.message })); return null; });
  if (!result) return null;
  const ivf = path.join(data, "fixture-av1.ivf");
  const mp4 = path.join(data, "07 · AV1.mp4");
  const header = Buffer.alloc(32);
  header.write("DKIF"); header.writeUInt16LE(32, 6); header.write("AV01", 8);
  header.writeUInt16LE(result.width, 12); header.writeUInt16LE(result.height, 14);
  header.writeUInt32LE(result.rate, 16); header.writeUInt32LE(1, 20); header.writeUInt32LE(result.frames.length, 24);
  const chunks = result.frames.map(({ timestamp, data }) => {
    const frame = Buffer.alloc(12 + data.length);
    frame.writeUInt32LE(data.length); frame.writeBigUInt64LE(BigInt(Math.round(timestamp * result.rate / 1e6)), 4);
    Buffer.from(data).copy(frame, 12);
    return frame;
  });
  await writeFile(ivf, Buffer.concat([header, ...chunks]));
  encode("-i", ivf, "-c", "copy", mp4);
  assert.equal(clip(mp4)[0].codec_name, "av1");
  return mp4;
}

async function renderPreviews() {
  const output = path.join(base, "previews");
  await mkdir(output, { recursive: true });
  const names = await page.evaluate(async () => {
    const { scenes, createMusicVisualizer } = await import("/src/music-visualizer.ts");
    const canvas = document.createElement("canvas");
    canvas.id = "native-scene-preview";
    Object.assign(canvas.style, { position: "fixed", top: "0", left: "0", width: "384px", height: "216px", zIndex: "1000" });
    document.body.append(canvas);
    const waveform = Float32Array.from({ length: 48 }, (_, i) => Math.sin(i * 0.3) * 0.48);
    const input = { bass: 0.56, mids: 0.42, highs: 0.25, level: 0.73, attack: 0.09, stereo: 0.14, waveform };
    const visualizer = createMusicVisualizer(canvas, () => input, () => false, failed => { canvas.dataset.failed = String(failed); }, () => {});
    visualizer.show();
    visualizer.playing(true);
    window.renderScenePreview = (scene, color) => {
      visualizer.playing(false);
      visualizer.update({ scene, color, intensity: 0.82, quality: "high" });
      visualizer.reset();
      visualizer.playing(true);
    };
    return scenes.map(([name]) => name);
  });
  for (const [index, name] of names.entries()) {
    for (const color of [false, true]) {
      await page.evaluate(({ index, color }) => window.renderScenePreview(index, color), { index, color });
      await page.waitForFunction(() => document.querySelector("#native-scene-preview")?.dataset.failed === "false");
      await page.waitForTimeout(400);
      const preview = await page.locator("#native-scene-preview").screenshot({ animations: "disabled", scale: "css" });
      execFileSync(ffmpeg, ["-hide_banner", "-v", "error", "-y", "-f", "image2pipe", "-i", "pipe:0", "-frames:v", "1", "-c:v", "libwebp", "-quality", "84",
        path.join(output, `${name}${color ? "-color" : ""}.webp`)], { windowsHide: true, input: preview });
    }
  }
  console.log(`Rendered ${names.length * 2} native WebGL previews to ${output}`);
}

async function verifySceneRotation() {
  await page.locator('button[data-page="downloads"]').click();
  const scenesAtCheckpoints = await page.evaluate(async () => {
    const { createSceneControls } = await import("/src/music-scene-controls.ts");
    const settingsKey = "nabnab.music-scenes.v1";
    const saved = localStorage.getItem(settingsKey);
    localStorage.setItem(settingsKey, JSON.stringify({scene: 0, automatic: true, interval: 15, quality: "low"}));
    const host = document.createElement("section");
    Object.assign(host.style, {position: "fixed", inset: "0 auto auto 0", width: "320px", height: "180px"});
    host.innerHTML = '<div id="music-scene-controls"></div>';
    document.body.append(host);
    const raf = window.requestAnimationFrame;
    const cancelRaf = window.cancelAnimationFrame;
    const frames = new Map();
    let handle = 0;
    window.requestAnimationFrame = callback => { frames.set(++handle, callback); return handle; };
    window.cancelAnimationFrame = id => frames.delete(id);
    const signal = {bass: 0, mids: 0, highs: 0, level: 0.2, attack: 0, stereo: 0, waveform: new Float32Array(48)};
    const controls = createSceneControls(host, spanish => spanish, () => signal);
    try {
      controls.show();
      controls.playing(true);
      await new Promise(resolve => raf(() => raf(resolve)));
      let time = performance.now();
      const step = (milliseconds, attack) => {
        const callbacks = [...frames.values()];
        frames.clear();
        if (!callbacks.length) throw Error("No scene frame was scheduled.");
        time += milliseconds;
        signal.attack = attack;
        for (const callback of callbacks) callback(time);
        return JSON.parse(localStorage.getItem(settingsKey)).scene;
      };
      const staleAttack = [step(33, 0.8), step(15_100, 0.8)];
      step(40, 0.1);
      host.querySelector("#scene-view-options").click();
      const interval = host.querySelector("#scene-interval");
      interval.focus();
      interval.value = "120";
      const nextAttack = step(40, 0.8);
      if (document.activeElement !== interval || interval.value !== "120") {
        throw Error("Automatic rotation replaced the focused interval field or lost its draft.");
      }
      if (host.querySelector("#scene-pick-1").getAttribute("aria-pressed") !== "true" ||
          host.querySelector("#scene-pick-0").getAttribute("aria-pressed") !== "false") {
        throw Error("Automatic rotation did not update the selected scene in the picker.");
      }
      interval.blur();
      const ambient = [step(15_100, 0), step(2_000, 0)];
      controls.playing(false);
      controls.playing(true);
      const resumed = step(20_000, 0.8);
      host.querySelector("#scene-lock").click();
      const locked = step(20_000, 0.8);
      const canvas = host.querySelector("canvas");
      const gl = canvas.getContext("webgl2");
      const pixels = () => {
        const bytes = new Uint8Array(canvas.width * canvas.height * 4);
        gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        return bytes;
      };
      const distance = (before, after) => {
        let sum = 0;
        for (let offset = 0; offset < before.length; offset += 4) {
          for (let channel = 0; channel < 3; channel++) sum += Math.abs(before[offset + channel] - after[offset + channel]);
        }
        return sum / (before.length * .75);
      };
      controls.playing(false);
      host.querySelector("#scene-pick-0").click();
      step(40, 0);
      controls.playing(true);
      Object.assign(signal, {bass: .56, mids: .42, highs: .25, level: .73});
      step(40, 0);
      host.querySelector("#scene-pick-5").click();
      for (let frame = 0; frame < 12; frame++) step(40, 0);
      const before = pixels();
      host.querySelector("#scene-pick-9").click();
      step(40, 0);
      const interrupted = distance(before, pixels());
      for (let frame = 0; frame < 36; frame++) step(100, 0);
      const completed = distance(before, pixels());
      host.querySelector("#scene-favorite-4").click();
      host.querySelector("#scene-favorite-7").click();
      host.querySelector("#scene-rotate-favorites").click();
      host.querySelector("#scene-lock").click();
      const favorites = [step(17_100, 0), step(17_100, 0)];
      host.querySelector("#scene-shuffle").click();
      favorites.push(step(17_100, 0));
      host.querySelector("#scene-favorite-4").click();
      favorites.push(step(17_100, 0));
      host.querySelector("#scene-favorite-7").click();
      favorites.push(step(17_100, 0));
      return {staleAttack, nextAttack, ambient, resumed, locked, favorites, interrupted, completed, glError: gl.getError()};
    } finally {
      controls.release();
      window.requestAnimationFrame = raf;
      window.cancelAnimationFrame = cancelRaf;
      host.remove();
      if (saved === null) localStorage.removeItem(settingsKey);
      else localStorage.setItem(settingsKey, saved);
    }
  });
  const { interrupted, completed, glError, ...rotation } = scenesAtCheckpoints;
  assert.deepEqual(rotation, {staleAttack: [0, 0], nextAttack: 1, ambient: [1, 2], resumed: 2, locked: 2, favorites: [4, 7, 4, 7, 7]});
  assert.equal(glError, 0, "Scene transitions must not leave the renderer in a WebGL error state");
  assert.ok(interrupted < 1 && completed > 2, `Frame distance immediately after interruption: ${interrupted.toFixed(2)}. After the fade: ${completed.toFixed(2)}.`);
  console.log("Native scene rotation waited for a new attack, advanced after two quiet seconds, and respected scene lock.");
  console.log(`Native fade interruption changed the next frame by ${interrupted.toFixed(2)} RGB levels on average, and finished ${completed.toFixed(2)} levels away from the starting frame.`);
}

async function verifyPlayback(initial) {
  if (process.env.NABNAB_RENDER_SCENES === "1") {
    await verifySceneRotation();
    await renderPreviews();
    return;
  }
  const errors = [];
  const unexpectedNetwork = [];
  await page.route(/^https?:\/\/(?!(?:localhost|127\.0\.0\.1|nabmedia\.localhost|ipc\.localhost|tauri\.localhost)(?=[:/]))/, route => {
    unexpectedNetwork.push(new URL(route.request().url()).origin);
    return route.abort("internetdisconnected");
  });
  await page.route(/\/src\/styled-captions\.ts(?:\?.*)?$/, async route => {
    const response = await route.fetch();
    const script = await response.text();
    assert.ok(script.includes("path: null"));
    // Provide the selected file in place of the system file picker. Rendering still runs through native IPC.
    await route.fulfill({ response, body: script.replace("path: null", "path: window.nabnabStyledFixture") });
  });
  page.on("pageerror", error => errors.push(error.message));
  const av1 = await av1Fixture();
  await page.addInitScript(() => {
    const createSource = AudioContext.prototype.createMediaElementSource;
    AudioContext.prototype.createMediaElementSource = function (element) {
      const source = createSource.call(this, element);
      const analyser = this.createAnalyser();
      analyser.fftSize = 8192;
      analyser.smoothingTimeConstant = 0;
      const silence = new GainNode(this, { gain: 0 });
      source.connect(analyser).connect(silence).connect(this.destination);
      const levels = new Float32Array(analyser.frequencyBinCount);
      window.playbackFrequency = () => {
        analyser.getFloatFrequencyData(levels);
        let peak = 1;
        for (let index = 2; index < levels.length; index++) if (levels[index] > levels[peak]) peak = index;
        return levels[peak] > -85 ? peak * analyser.context.sampleRate / analyser.fftSize : 0;
      };
      return source;
    };
    const locations = new WeakMap();
    const proto = WebGL2RenderingContext.prototype;
    const location = proto.getUniformLocation, uniform4 = proto.uniform4f, uniform1 = proto.uniform1f, uniformId = proto.uniform1i, draw = proto.drawArrays;
    window.sceneProbe = { frames: 0, signal: [], blend: 1, scene: 0, timestamps: [] };
    proto.getUniformLocation = function (program, name) {
      const value = location.call(this, program, name);
      if (value) locations.set(value, name);
      return value;
    };
    proto.uniform4f = function (uniform, ...values) {
      if (this.canvas.closest(".music-surface") && locations.get(uniform) === "signal") window.sceneProbe.signal = values;
      return uniform4.call(this, uniform, ...values);
    };
    proto.uniform1f = function (uniform, value) {
      if (this.canvas.closest(".music-surface") && locations.get(uniform) === "blend") window.sceneProbe.blend = value;
      return uniform1.call(this, uniform, value);
    };
    proto.uniform1i = function (uniform, value) {
      if (this.canvas.closest(".music-surface") && locations.get(uniform) === "scene") window.sceneProbe.scene = value;
      return uniformId.call(this, uniform, value);
    };
    proto.drawArrays = function (...args) {
      if (this.canvas.closest(".music-surface")) {
        window.sceneProbe.frames++;
        window.sceneProbe.timestamps.push(performance.now());
        if (window.sceneProbe.timestamps.length > 240) window.sceneProbe.timestamps.shift();
      }
      return draw.call(this, ...args);
    };
  });
  await rpc("save_settings", { settings: { ...initial.settings, folder: downloadFolder, language: "es", reducedMotion: false, trayEnabled: desktopTray, closeToTray: false } });
  if (desktopTray) assert.equal(trayMini(false), "disabled");
  const imported = await rpc("import_paths", { paths: [video, music, webm, mkv, broken, missing, handout, ...audioSamples.map(sample => sample.file), ...(av1 ? [av1] : [])] });
  const item = file => imported.library.find(candidate => candidate.name === path.basename(file));
  const videoId = item(video).id, musicId = item(music).id;
  assert.equal(item(music).kind, "audio");
  assert.equal(item(music).details.audio.embeddedCover, true);
  assert.equal(item(video).videoCodec, "h264");
  assert.equal(item(video).audioCodec, "aac");
  await rpc("subtitle_import", { id: videoId, language: "es", path: captions });
  await rpc("subtitle_import", { id: videoId, language: "en", path: subtitles });
  await rpc("library_playback", { id: videoId, position: 5.25 });
  await page.reload();
  if (desktopMiniKey) {
    assert.equal(desktopMiniShortcut(false), "True");
    await page.locator('[data-page="settings"]').click();
    const shortcutNote = page.getByText("Ctrl + Mayús + M", { exact: false });
    await shortcutNote.scrollIntoViewIfNeeded();
    await page.screenshot({ path: path.join(output, "desktop-mini-settings.png"), animations: "disabled" });
  }
  await page.locator('[data-page="library"]').click();
  if (process.env.NABNAB_PLAYBACK_LIBRARY_FOCUS === "1") {
    await verifyLibraryFocus(item(missing).id);
    return;
  }
  if (windowsMedia) await verifyWindowsMedia(item(music), item(audioSamples[1].file));
  await page.locator(`.media-details[data-id="${videoId}"]`).click();
  await page.locator('[data-action="close-inspector"]:visible').click();
  await page.locator(`.media-open[data-id="${videoId}"]`).dblclick();
  await stage().locator("#stage-resume").waitFor();
  const original = await page.locator("#audio-engine").elementHandle();
  assert.equal((await playing()).paused, true);
  await clickStage("resume");
  await wait(async () => { const current = await playing(); return !current.paused && current.time >= 5.25; });
  assert.deepEqual([(await playing()).width, (await playing()).height], [360, 640]);
  assert.equal(await page.locator("audio, video").count(), 1);
  if (desktopTray || desktopMiniKey) {
    await openMiniFromDesktop("video", original, desktopTray ? "tray" : "Ctrl+Shift+M");
    await page.locator("#mini-expand").click();
    await wait(async () => !await mainMinimized() && await page.evaluate(() => innerWidth >= 900));
  }
  await clickStage("mini");
  await page.locator('#playback-stage[data-mini="video"] > video').waitFor();
  assert.equal(await page.locator(".app-shell").evaluate(shell => shell.inert), false);
  const miniTime = (await playing()).time;
  await wait(async () => (await playing()).time > miniTime + 0.25);
  await stage().screenshot({ path: path.join(output, "mini-video.png"), animations: "disabled" });
  await page.locator("#mini-float").click();
  await wait(async () => await mainMinimized() && await page.evaluate(() => innerWidth <= 400));
  const floatedVideoTime = (await playing()).time;
  await wait(async () => (await playing()).time > floatedVideoTime + 0.2);
  assert.equal(await stage().locator("video").isVisible(), true);
  assert.equal(await original.evaluate(element => element === document.getElementById("audio-engine")), true);
  await stage().screenshot({ path: path.join(output, "mini-video-detached.png"), animations: "disabled" });
  await page.locator("#mini-expand").click();
  await wait(async () => !await mainMinimized() && await page.evaluate(() => innerWidth >= 900));
  assert.equal(await original.evaluate(element => element === document.getElementById("audio-engine")), true);
  await original.evaluate(video => video.pause());
  await seekVideo(0.5);
  await wait(async () => Math.abs((await playing()).time - 0.5) < 0.05);
  await stage().locator("#stage-seek").press("ArrowRight");
  await wait(async () => {
    const sample = await playing();
    return sample.paused && Math.abs(sample.time - 5.5) < 0.05;
  });
  await clickStage("captions");
  await page.locator("#stage-caption-track").selectOption({ label: "es · Local" });
  const captionText = stage().locator(".stage-captions");
  assert.match(await captionText.textContent(), /Texto local.*\nSegunda línea simultánea/);
  assert.equal(await captionText.locator("b").count(), 0);
  await clickStage("captions");
  await stage().screenshot({ path: path.join(output, "video-overlapping-captions.png"), animations: "disabled" });
  await seekVideo(6.5);
  assert.match(await captionText.textContent(), /Texto local/);
  assert.doesNotMatch(await captionText.textContent(), /Segunda línea simultánea/);
  await clickStage("captions");
  await page.locator("#stage-caption-track").selectOption({ label: "en · Local" });
  assert.match(await stage().locator(".stage-captions").textContent(), /Second local track/);
  await clickStage("toggle");
  await verifyStyledCaptions(original);
  await clickStage("captions");
  await page.mouse.move(200, 230);
  await page.screenshot({ path: path.join(output, "video-controls.png"), animations: "disabled" });
  await wait(async () => (await stage().getAttribute("data-controls")) === "hidden", 5000);
  await page.screenshot({ path: path.join(output, "video-clean.png"), animations: "disabled" });
  await page.mouse.move(250, 270);
  assert.equal(await stage().getAttribute("data-controls"), "visible");
  await clickStage("toggle");
  await wait(async () => (await playing()).paused);
  await stage().focus();
  await page.keyboard.press("ArrowLeft");
  const seek = stage().locator("#stage-seek");
  await wait(async () => (await playing()).time < 6);
  await seek.evaluate(range => {
    for (const position of ["2", "18", "4", "17", "10"]) {
      range.value = position;
      range.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
  await wait(() => seek.evaluate(() => {
    const media = document.getElementById("audio-engine");
    return !media.seeking && Math.abs(media.currentTime - 10) < 0.05;
  }));
  assert.equal((await playing()).paused, true);
  await seek.hover({ position: { x: 200, y: 12 } });
  const hoverFrame = stage().locator("#stage-hover img");
  await wait(async () => hoverFrame.evaluate(image => !image.hidden && image.naturalHeight > 0));
  const previewUrl = await hoverFrame.getAttribute("src");
  assert.match(previewUrl, /^data:image\/jpeg;base64,/);
  const recovery = await page.evaluate(async url => {
    const { createPlaybackPreview } = await import("/src/playback-preview.ts");
    const image = document.createElement("img");
    image.hidden = true;
    document.body.append(image);
    const frame = Array.from(atob(url.split(",")[1]), character => character.charCodeAt(0));
    let attempts = 0;
    const preview = createPlaybackPreview(async name => {
      if (name !== "playback_preview_frame") return;
      if (++attempts === 1 || attempts === 3) throw "Frame preview timed out.";
      return frame;
    });
    try {
      const loaded = new Promise(resolve => image.addEventListener("load", resolve, { once: true }));
      preview.hover(image, "retry", 0);
      await Promise.race([loaded, new Promise(resolve => setTimeout(resolve, 2200))]);
      const recovered = !image.hidden && image.naturalWidth > 0;
      preview.hover(image, "cancel-retry", 0);
      const deadline = performance.now() + 2200;
      while (attempts === 2 && performance.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10));
      preview.leave();
      await new Promise(resolve => setTimeout(resolve, 330));
      return { recovered, attempts, stillHidden: image.hidden };
    } finally {
      preview.clear();
      image.remove();
    }
  }, previewUrl);
  assert.deepEqual(recovery, { recovered: true, attempts: 3, stillHidden: true });
  await page.screenshot({ path: path.join(output, "video-seek.png"), animations: "disabled" });
  console.log(JSON.stringify({ audioTracksInMp4: clip(video).filter(stream => stream.codec_type === "audio").map(stream => stream.tags.language),
    audioTracksExposedByWebView: await page.locator("#audio-engine").evaluate(media => media.audioTracks?.length ?? 0) }));

  await clickStage("options");
  await page.locator("#stage-rate").selectOption("1.25");
  await page.locator("#stage-fit").selectOption("cover");
  assert.equal((await playing()).rate, 1.25);
  assert.equal((await playing()).fit, "cover");
  await page.locator("#stage-fit").selectOption("contain");
  await clickStage("options");
  await stage().locator("#stage-volume").evaluate(range => {
    range.value = "0.36";
    range.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await clickStage("mute");
  assert.equal((await playing()).muted, true);
  assert.equal(await stage().locator("#stage-volume").getAttribute("aria-valuetext"), "0%");
  await clickStage("mute");
  assert.equal((await playing()).volume, 0.36);
  await stage().focus();
  await page.keyboard.press("ArrowUp");
  assert.equal((await playing()).volume, 0.41);
  assert.equal(await stage().locator(".stage-feedback").innerText(), "41%");
  await page.keyboard.press("ArrowDown");
  assert.equal((await playing()).volume, 0.36);
  const volume = stage().locator("#stage-volume");
  await volume.press("ArrowUp");
  assert.equal((await playing()).volume, 0.37);
  assert.equal(await volume.getAttribute("aria-valuetext"), "37%");
  await volume.press("ArrowDown");
  assert.equal((await playing()).volume, 0.36);
  const geometry = await page.evaluate(() => [innerWidth, innerHeight]);
  const fullscreen = () => page.evaluate(async () => {
    const { getCurrentWindow } = await import("/node_modules/@tauri-apps/api/window.js");
    return getCurrentWindow().isFullscreen();
  });
  await clickStage("fullscreen");
  await wait(fullscreen);
  await clickStage("fullscreen");
  await wait(async () => !(await fullscreen()));
  await wait(async () => JSON.stringify(await page.evaluate(() => [innerWidth, innerHeight])) === JSON.stringify(geometry));

  const before = await playing();
  await clickStage("back");
  await stage().waitFor({ state: "hidden" });
  await page.locator("#audio-toggle").press("ArrowDown");
  assert.equal((await playing()).volume, 0.31);
  await page.locator("#audio-toggle").press("ArrowUp");
  assert.equal((await playing()).volume, 0.36);
  assert.equal(await page.locator("#audio-volume").getAttribute("aria-valuetext"), "36%");
  await page.locator("#audio-open").click();
  await stage().waitFor();
  assert.equal(await original.evaluate(element => element === document.getElementById("audio-engine")), true);
  const reopened = await playing();
  assert.equal(reopened.src, before.src);
  assert.equal(reopened.time, before.time);
  assert.equal(reopened.paused, true);
  const scale = await page.evaluate(() => devicePixelRatio);
  const originalWidth = await page.evaluate(() => innerWidth);
  const target = [900, 620];
  const requested = target.map(size => Math.round(size * scale));
  windowCommand("resize", ...requested);
  const actual = await wait(() => page.evaluate(initial => innerWidth !== initial ? [innerWidth, innerHeight] : null, originalWidth), 8000);
  if (actual.some((size, index) => Math.abs(size - target[index]) > 2)) {
    windowCommand("resize", ...requested.map((size, index) => size + Math.round((target[index] - actual[index]) * scale)));
  }
  await wait(() => page.evaluate(() => Math.abs(innerWidth - 900) <= 3 && Math.abs(innerHeight - 620) <= 3), 8000)
    .catch(async error => { throw Error(`Native resize returned ${await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio])}`, { cause: error }); });
  assert.ok(await stage().locator(".stage-toolbar").evaluate(bar => bar.scrollWidth <= bar.clientWidth + 1));
  await page.screenshot({ path: path.join(output, "video-900.png"), animations: "disabled" });
  await clickStage("captions");
  assert.equal(await stage().locator('#stage-caption-track option[value="styled"]').count(), 0);
  assert.ok(await stage().locator("#stage-panel-captions").evaluate(panel => {
    const bounds = panel.getBoundingClientRect();
    const contrast = panel.querySelector(".stage-caption-contrast");
    return bounds.left >= 0 && bounds.top >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight
      && panel.scrollWidth <= panel.clientWidth + 1 && getComputedStyle(contrast).flexDirection === "row";
  }));
  await clickStage("captions");
  await clickStage("back");
  await page.locator("#audio-close").click();
  await page.locator('[data-action="library-layout"][data-layout="list"]').click();
  const musicRow = page.locator(`.media-list .media-open[data-id="${musicId}"]`);
  await musicRow.click();
  assert.equal(await page.locator("#audio-player").isVisible(), false);
  await musicRow.dblclick();
  await wait(async () => { const current = await playing(); return current.id === musicId && current.time > 0; });
  await page.locator("#audio-player").waitFor();
  assert.ok(await page.locator("#audio-player").evaluate(bar => bar.scrollWidth <= bar.clientWidth + 1));
  await page.screenshot({ path: path.join(output, "compact-900.png"), animations: "disabled" });
  await page.locator('[data-page="home"]').click();
  await page.locator("#url").waitFor();
  assert.ok(await page.locator(".work-area").evaluate(area => {
    const main = area.querySelector("#main"), bar = area.querySelector("#audio-player");
    const frame = area.getBoundingClientRect(), controls = bar.getBoundingClientRect();
    return main.getBoundingClientRect().bottom === controls.top && controls.bottom === frame.bottom
      && controls.left === frame.left && getComputedStyle(bar).borderTopWidth === "0px";
  }));
  await page.screenshot({ path: path.join(output, "compact-home-900.png"), animations: "disabled" });
  await page.locator('[data-page="library"]').click();
  await page.locator('[data-action="library-layout"][data-layout="grid"]').click();
  assert.equal(await original.evaluate(element => element === document.getElementById("audio-engine")), true);

  await page.locator(".audio-visualize").click();
  await stage().waitFor();
  assert.equal(await stage().getAttribute("data-kind"), "music");
  assert.equal(await page.locator("audio, video").count(), 1);
  const graphics = () => page.evaluate(() => window.sceneProbe);
  await wait(async () => (await graphics()).signal[3] > 0.25);
  await wait(async () => page.locator(".music-identity .audio-cover img").count());
  assert.deepEqual(await page.locator(".music-identity p").allTextContents(), [fixtureArtist]);
  await page.mouse.move(220, 150);
  assert.ok(await stage().locator(".stage-toolbar").evaluate(bar => {
    const toggle = bar.querySelector("#stage-toggle").getBoundingClientRect();
    return bar.scrollWidth <= bar.clientWidth + 1 && Math.abs(toggle.x + toggle.width / 2 - innerWidth / 2) < 2;
  }));
  await page.screenshot({ path: path.join(output, "music-900.png"), animations: "disabled" });
  await clickStage("scenes");
  assert.ok(await stage().locator("#stage-panel-scenes").evaluate(panel => {
    const bounds = panel.getBoundingClientRect();
    const timeline = document.querySelector(".stage-timeline").getBoundingClientRect();
    return bounds.top >= 0 && bounds.right <= innerWidth && bounds.bottom < timeline.top
      && panel.scrollWidth <= panel.clientWidth + 1 && getComputedStyle(panel).overflowY === "auto";
  }));
  assert.equal(await page.locator(".music-scene-pick").count(), 13);
  await page.locator("#stage-panel-scenes").evaluate(panel => { panel.scrollTop = panel.scrollHeight; });
  const sceneOptions = page.locator("#scene-view-options");
  assert.ok(await sceneOptions.evaluate(button => {
    const drawer = button.closest(".music-scenes").getBoundingClientRect();
    const bounds = button.getBoundingClientRect();
    return bounds.top >= drawer.top && bounds.bottom <= drawer.bottom;
  }), "Scene settings should stay visible at the end of the gallery.");
  await sceneOptions.press("Enter");
  assert.equal(await page.locator("#scene-gallery").isVisible(), false);
  assert.equal(await sceneOptions.getAttribute("aria-pressed"), "true");
  await sceneOptions.press("Tab");
  assert.equal(await page.locator("#scene-color").evaluate(select => select === document.activeElement), true);
  assert.ok(await page.locator("#stage-panel-scenes").evaluate(panel => panel.scrollHeight <= panel.clientHeight + 1));
  await page.screenshot({ path: path.join(output, "music-scene-settings-900.png"), animations: "disabled" });
  await page.locator("#scene-view-gallery").click();
  await wait(async () => page.locator(".music-scene-pick img").evaluateAll(images => images.every(image => image.complete && image.naturalWidth > 0)));
  const favorites = page.locator("#scene-filter");
  const sceneNext = page.locator("#scene-next");
  const scenePrevious = page.locator("#scene-previous");
  await favorites.click();
  assert.equal(await sceneNext.isDisabled(), true);
  await favorites.click();
  await page.locator("#scene-favorite-4").click();
  assert.equal(await page.locator("#scene-favorite-4").getAttribute("aria-pressed"), "true");
  await page.locator("#scene-favorite-7").click();
  await favorites.click();
  await scenePrevious.press("Enter");
  assert.equal(await page.locator("#scene-pick-7").getAttribute("aria-pressed"), "true");
  await sceneNext.press("Enter");
  assert.equal(await page.locator("#scene-pick-4").getAttribute("aria-pressed"), "true");
  await scenePrevious.press("Enter");
  assert.equal(await page.locator("#scene-pick-7").getAttribute("aria-pressed"), "true");
  await favorites.click();
  await page.locator("#scene-pick-4").click();
  await wait(async () => { const state = await graphics(); return state.blend > 0 && state.blend < 0.98; });
  await sceneOptions.click();
  await page.locator("#scene-color").selectOption("color");
  await wait(async () => (await graphics()).blend === 1);
  await page.locator("#scene-view-gallery").click();
  await page.screenshot({ path: path.join(output, "music-scenes-900.png"), animations: "disabled" });
  const pixels = () => page.locator(".music-surface canvas").evaluate(canvas => {
    const gl = canvas.getContext("webgl2");
    const data = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    let hash = 2166136261, peak = 0;
    for (let offset = 0; offset < data.length; offset += 68) {
      const value = data[offset] + data[offset + 1] + data[offset + 2];
      peak = Math.max(peak, value);
      hash = Math.imul(hash ^ value, 16777619);
    }
    return { hash, peak };
  });
  const signatures = new Set();
  for (const [index, name] of [[8, "moire"], [9, "phosphor"], [10, "cassette"], [11, "nacre"], [12, "vector"]]) {
    await stage().locator("#stage-seek").evaluate(range => { range.value = "12"; range.dispatchEvent(new Event("input", { bubbles: true })); });
    await page.locator(`#scene-pick-${index}`).click();
    await wait(async () => { const state = await graphics(); return state.scene === index && state.blend === 1 && state.signal[3] > .25; });
    const first = await pixels();
    assert.ok(first.peak > 120);
    await wait(async () => (await pixels()).hash !== first.hash);
    signatures.add(first.hash);
    await page.keyboard.press("Escape");
    await page.screenshot({ path: path.join(output, `music-${name}-900.png`), animations: "disabled" });
    await clickStage("scenes");
  }
  assert.equal(signatures.size, 5);
  await page.locator("#scene-pick-4").click();
  await sceneOptions.click();
  async function measure(quality) {
    await page.locator("#scene-quality").selectOption(quality);
    await wait(async () => (await graphics()).blend === 1);
    const from = await page.evaluate(() => performance.now());
    await page.waitForTimeout(2300);
    const samples = (await graphics()).timestamps.filter(time => time >= from);
    return Math.round(1000 * (samples.length - 1) / (samples.at(-1) - samples[0]));
  }
  const autoFps = await measure("auto");
  const lowFps = await measure("low");
  await page.locator("#scene-quality").selectOption("off");
  const stillFrames = (await graphics()).frames;
  await page.waitForTimeout(250);
  assert.equal((await graphics()).frames, stillFrames);
  await page.locator("#scene-quality").selectOption("low");
  await page.keyboard.press("Escape");
  await stage().locator("#stage-seek").evaluate(range => { range.value = "5"; range.dispatchEvent(new Event("input", { bubbles: true })); });
  await wait(async () => { const { time, paused } = await playing(); return !paused && time > 5 && time < 10 && (await graphics()).signal[3] < 0.1; }, 8000);
  await stage().locator("#stage-volume").evaluate(range => { range.value = "0"; range.dispatchEvent(new Event("input", { bubbles: true })); });
  await stage().locator("#stage-seek").evaluate(range => { range.value = "12"; range.dispatchEvent(new Event("input", { bubbles: true })); });
  await wait(async () => (await graphics()).signal[3] > 0.25);
  assert.equal((await playing()).volume, 1);
  assert.equal(await stage().locator("#stage-volume").inputValue(), "0");
  await stage().locator("#stage-volume").evaluate(range => { range.value = "0.36"; range.dispatchEvent(new Event("input", { bubbles: true })); });
  await clickStage("queue");
  assert.equal(await stage().locator("#stage-panel-queue [aria-current]").textContent(), fixtureTitle);
  await page.keyboard.press("Escape");
  await clickStage("immerse");
  assert.equal(await stage().getAttribute("data-controls"), "hidden");
  await page.keyboard.press("Tab");
  assert.equal(await stage().getAttribute("data-controls"), "visible");
  const beforeCompact = await playing();
  await clickStage("back");
  await stage().waitFor({ state: "hidden" });
  const rendered = (await graphics()).frames;
  await wait(async () => (await playing()).time > beforeCompact.time + 0.4);
  assert.equal((await graphics()).frames, rendered);
  assert.equal((await playing()).src, beforeCompact.src);
  await page.locator(".audio-visualize").click();
  await wait(async () => (await graphics()).frames > rendered + 3);
  await clickStage("scenes");
  assert.equal(await page.locator("#scene-pick-4").getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Escape");
  const isMinimized = () => page.evaluate(async () => {
    const { getCurrentWindow } = await import("/node_modules/@tauri-apps/api/window.js");
    return getCurrentWindow().isMinimized();
  });
  windowCommand("minimize");
  try {
    await wait(isMinimized, 8000);
    await page.waitForTimeout(650);
    const minimizedFrames = (await graphics()).frames;
    const minimizedTime = (await playing()).time;
    await wait(async () => (await playing()).time > minimizedTime + 0.5);
    assert.equal((await graphics()).frames, minimizedFrames);
  } finally { windowCommand("restore"); }
  await wait(async () => !(await isMinimized()), 8000);
  const restoredFrames = (await graphics()).frames;
  await wait(async () => (await graphics()).frames > restoredFrames + 2);
  const result = await page.locator(".music-surface canvas").evaluate(canvas => {
    const gl = canvas.getContext("webgl2");
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    return { width: canvas.width, height: canvas.height, renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      glError: gl.getError() };
  });
  assert.equal(result.glError, 0);
  const lossTime = (await playing()).time;
  await page.locator(".music-surface canvas").evaluate(canvas => {
    const gl = canvas.getContext("webgl2");
    const extension = gl.getExtension("WEBGL_lose_context");
    const events = [];
    for (const name of ["webglcontextlost", "webglcontextrestored", "webglcontextcreationerror"]) {
      canvas.addEventListener(name, event => {
        events.push({ name, status: event.statusMessage, prevented: event.defaultPrevented, hidden: document.hidden });
      });
    }
    window.sceneLoss = { canvas, gl, extension, events };
    extension.loseContext();
  });
  await page.locator('.music-surface[data-fallback="true"]').waitFor();
  await wait(async () => (await playing()).time > lossTime + 0.4);
  await page.evaluate(() => window.sceneLoss.extension.restoreContext());
  try {
    await page.locator('.music-surface[data-fallback="false"]').waitFor();
  } catch (error) {
    const recovery = await page.evaluate(() => {
      const { canvas, gl, events } = window.sceneLoss;
      return { events, lost: gl.isContextLost(), hidden: document.hidden, sameCanvas: canvas.isConnected,
        fallback: canvas.parentElement?.dataset.fallback };
    });
    throw new Error(`WebGL recovery timed out: ${JSON.stringify(recovery)}`, { cause: error });
  }
  await page.locator(".music-surface canvas").evaluate(canvas => {
    const gl = canvas.getContext("webgl2");
    const draw = gl.drawArrays;
    gl.drawArrays = function () {
      gl.drawArrays = draw;
      throw new Error("Simulated transient draw error");
    };
  });
  await page.locator('.music-surface[data-fallback="true"]').waitFor();
  const fallbackTime = (await playing()).time;
  await wait(async () => (await playing()).time > fallbackTime + 0.4);
  await clickStage("back");
  await page.locator(".audio-visualize").click();
  await page.locator('.music-surface[data-fallback="false"]').waitFor();
  await clickStage("back");
  console.log(JSON.stringify({ music: true, mutedSignal: true, silence: true, pausedGraphicsInCompact: true,
    pausedGraphicsWhileMinimized: true, contextLossKeepsAudio: true, reopensAfterDrawError: true, autoFps, lowFps, graphics: result }));

  for (const { file } of audioSamples) {
    await play(item(file).id);
    await wait(async () => { const current = await playing(); return current.id === item(file).id && current.time > 0.15; });
    if (path.extname(file) === ".wav") {
      await page.locator(".audio-visualize").click();
      assert.equal(await stage().locator(".music-identity h1").textContent(), "Audio 1");
      assert.equal(await stage().locator(".music-identity :is(img, p)").count(), 0);
      await wait(async () => { const { signal } = await graphics(); return signal[1] > 0.09 && signal[0] < 0.045 && signal[3] > 0.23; });
      await clickStage("back");
    }
    console.log(JSON.stringify({ container: path.extname(file), codecs: clip(file).map(stream => stream.codec_name), outcome: "audio" }));
  }

  const selectedTracks = [item(music), ...audioSamples.map(({ file }) => item(file))];
  for (const track of selectedTracks) await page.locator(`[data-select-media="${track.id}"]`).check();
  await page.locator('[data-action="play-selection"]').click();
  const first = (await playing()).id;
  const wheel = page.locator("#track-wheel");
  const selection = wheel.locator('.track-wheel-card[data-offset="0"]');
  const compactWheel = page.locator("#audio-wheel");
  await stage().waitFor({ state: "hidden" });
  await page.locator("#audio-player").screenshot({ path: path.join(output, "quick-skip-compact-bar.png"), animations: "disabled" });
  assert.equal(await compactWheel.count(), 1, "Quick Skip must be available in the playback bar with the mini player closed.");
  assert.ok(await page.locator("#audio-player").evaluate(bar => bar.scrollWidth <= bar.clientWidth + 1));
  await compactWheel.press("Enter");
  assert.equal(await compactWheel.getAttribute("aria-expanded"), "true");
  assert.equal(await selection.getAttribute("data-position"), "0");
  await page.keyboard.press("ArrowDown");
  assert.equal(await selection.getAttribute("data-position"), "1");
  assert.equal(await stage().isVisible(), false);
  await page.screenshot({ path: path.join(output, "quick-skip-compact-open.png"), animations: "disabled" });
  await page.keyboard.press("Escape");
  await wheel.waitFor({ state: "hidden" });
  assert.equal(await compactWheel.getAttribute("aria-expanded"), "false");
  assert.equal(await compactWheel.evaluate(button => button === document.activeElement), true);
  assert.equal((await playing()).id, first);
  await compactWheel.press("Enter");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await wheel.waitFor({ state: "hidden" });
  await wait(async () => (await playing()).id !== first && !(await playing()).paused);
  assert.equal(await compactWheel.evaluate(button => button === document.activeElement), true);
  await page.locator('[data-action="play-selection"]').click();
  await wait(async () => (await playing()).id === first);
  await page.locator("#audio-mini").click();
  await page.locator('#playback-stage[data-mini="audio"]').waitFor();
  await page.locator("#mini-wheel").click();
  assert.equal(await selection.getAttribute("aria-current"), "true");
  await page.keyboard.press("ArrowDown");
  assert.equal(await selection.getAttribute("data-position"), "1");
  await page.keyboard.press("Escape");
  assert.equal((await playing()).id, first);
  assert.equal(await page.locator("#mini-wheel").evaluate(button => button === document.activeElement), true);
  await page.mouse.move(440, 240);
  await page.keyboard.down("Alt");
  await page.mouse.wheel(0, 120);
  await selection.waitFor();
  assert.equal(await selection.getAttribute("data-position"), "1");
  await page.mouse.wheel(0, 120);
  await wait(async () => (await selection.getAttribute("data-position")) === "2");
  assert.equal((await playing()).id, first);
  const title = await selection.locator("strong").textContent();
  const chosen = selectedTracks.find(track => (track.details?.audio?.title || path.parse(track.name).name) === title);
  assert.ok(chosen);
  const bounds = await wheel.boundingBox();
  assert.ok(bounds.x > 400 && bounds.y >= 0 && bounds.height > 420);
  await wait(async () => {
    const artwork = await selection.locator(".audio-cover").boundingBox();
    return artwork && artwork.width > 128 && artwork.height > 128;
  });
  assert.equal(await wheel.evaluate(node => getComputedStyle(node).backgroundColor), "rgba(0, 0, 0, 0)");
  await wheel.screenshot({ path: path.join(output, "quick-skip.png"), animations: "disabled" });
  await page.keyboard.up("Alt");
  await wheel.waitFor({ state: "hidden" });
  await wait(async () => { const current = await playing(); return current.id === chosen.id && !current.paused; });
  assert.equal(await original.evaluate(element => element === document.getElementById("audio-engine")), true);
  await wait(() => page.locator(".mini-monitor canvas").evaluate(canvas => {
    const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height / 2 - 3);
    return data.some((value, index) => index % 4 === 3 && value > 0);
  }));
  await stage().screenshot({ path: path.join(output, "mini-audio.png"), animations: "disabled" });
  if (desktopGesture) windowCommand("minimize");
  else await page.locator("#minimize").click();
  await wait(async () => await mainMinimized() && await page.evaluate(() => innerWidth <= 400));
  await page.locator("#mini-wheel").click();
  await selection.waitFor();
  await page.keyboard.press("ArrowUp");
  const detachedTitle = await selection.locator("strong").textContent();
  await page.keyboard.press("Enter");
  await wait(async () => (await page.locator("#mini-title").textContent()) === detachedTitle && !(await playing()).paused);
  await page.mouse.move(72, 87);
  await page.keyboard.down("Alt");
  await page.mouse.wheel(0, 120);
  await selection.waitFor();
  assert.equal(await selection.locator("strong").textContent(), title);
  await page.keyboard.up("Alt");
  await wait(async () => (await playing()).id === chosen.id && !(await playing()).paused);
  const miniVolume = page.locator("#mini-volume");
  await miniVolume.fill("0.65");
  await wait(() => page.evaluate(() => JSON.parse(localStorage.getItem("nabnab.playback.v1")).preferences.volume === .65));
  await miniVolume.press("ArrowUp");
  assert.equal(await miniVolume.inputValue(), "0.66");
  assert.equal(await miniVolume.getAttribute("aria-valuetext"), "66%");
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("nabnab.playback.v1")).preferences.volume), .66);
  await miniVolume.press("ArrowDown");
  await stage().screenshot({ path: path.join(output, "mini-audio-detached.png"), animations: "disabled" });
  if (desktopGesture) {
    if (!(await playing()).paused) await page.locator("#mini-toggle").click();
    await wait(async () => (await playing()).paused);
    await verifyDesktopWheel(original, selectedTracks, true);
  }
  await page.locator("#mini-dock").click();
  await wait(async () => !await mainMinimized());
  await stage().waitFor({ state: "hidden" });
  assert.equal(await page.locator("#audio-mini").evaluate(button => button === document.activeElement), true);
  await page.locator('[data-action="clear-library-selection"]').click();
  console.log("Both floating mini players preserved the media element with the main window minimized. Alt + wheel worked in the main and detached windows.");

  if (desktopGesture) {
    if (!(await playing()).paused) await page.locator("#audio-toggle").click();
    windowCommand("minimize");
    await wait(mainMinimized);
    try { await verifyDesktopWheel(original, selectedTracks); }
    finally { windowCommand("restore"); }
  }

  await play(musicId);
  await wait(async () => { const current = await playing(); return current.id === musicId && !current.paused && current.time > 0.15; });
  if (desktopRestore) await restoreFloatingMini(original);
  if (desktopTray || desktopMiniKey) {
    await openMiniFromDesktop("audio", original, desktopTray ? "tray" : "Ctrl+Shift+M");
    await page.locator("#mini-dock").click();
    await wait(async () => !await mainMinimized());
    await stage().waitFor({ state: "hidden" });
    await page.locator("#audio-close").click();
    if (desktopTray) assert.equal(trayMini(false), "disabled");
    if (desktopMiniKey) await wait(() => desktopMiniShortcut(false) === "True", 8000);
    await play(musicId);
    await wait(async () => !(await playing()).paused && (await playing()).time > 0.15);
  }
  const continuous = await playing();
  for (let iteration = 0; iteration < 3; iteration++) {
    await page.locator(".audio-visualize").click();
    assert.equal(await page.locator("audio, video").count(), 1);
    await clickStage("back");
    await stage().waitFor({ state: "hidden" });
    const current = await playing();
    assert.equal(current.src, continuous.src);
    assert.equal(current.paused, false);
    assert.ok(current.time >= continuous.time);
  }
  if (process.env.NABNAB_PLAYBACK_LIVE_DOWNLOAD === "1") await downloadDuringPlayback(musicId);
  await verifyAudioTracks(original, videoId);

  for (const file of [webm, mkv, ...(av1 ? [av1] : [])]) {
    await play(item(file).id);
    await wait(async () => { const current = await playing(); return current.error || current.width > 0; });
    const current = await playing();
    if (file === webm) assert.deepEqual([current.width, current.height], [720, 248]);
    if (file === mkv) await verifyEmbeddedCaptions(original, item(mkv).id);
    if (current.error) await stage().locator(".stage-error").waitFor();
    console.log(JSON.stringify({ container: path.extname(file), codecs: clip(file).map(stream => stream.codec_name),
      outcome: current.error ? `media-error-${current.error}` : `${current.width}x${current.height}` }));
    await clickStage("back");
  }
  await play(item(broken).id);
  await stage().locator(".stage-error").waitFor();
  await stage().getByRole("button", { name: "Convertir una copia" }).waitFor();
  await clickStage("back");
  await page.locator("#library-sort").selectOption("name");
  const webmId = item(webm).id, brokenId = item(broken).id;
  for (const id of [webmId, brokenId]) await page.locator(`[data-select-media="${id}"]`).check();
  await original.evaluate((media, id) => {
    const observer = new MutationObserver(() => {
      if (media.dataset.localPlayer !== id) return;
      observer.disconnect();
      window.loadingReplacement = media.readyState;
      document.getElementById("playback-stage").dispatchEvent(new KeyboardEvent("keydown", {
        key: "ArrowLeft", ctrlKey: true, bubbles: true,
      }));
    });
    observer.observe(media, { attributes: true, attributeFilter: ["data-local-player"] });
  }, brokenId);
  await play(brokenId);
  await wait(async () => { const current = await playing(); return current.id === webmId && current.width === 720 && current.time > 0.2; });
  assert.equal(await page.evaluate(() => window.loadingReplacement), 0);
  assert.equal(await stage().locator(".stage-error").isVisible(), false);
  await clickStage("back");
  for (const id of [webmId, brokenId]) await page.locator(`[data-select-media="${id}"]`).uncheck();
  await rename(missing, `${missing}.moved`);
  await play(item(missing).id);
  await stage().getByText("El archivo no está disponible.", { exact: false }).waitFor();
  await clickStage("back");
  await play(videoId);
  await stage().locator("#stage-resume").waitFor();
  await clickStage("resume");
  await wait(async () => (await playing()).time > 10 && !(await playing()).paused);
  await clickStage("back");
  await wait(async () => (await rpc("get_snapshot")).library.find(candidate => candidate.id === videoId).details.playbackPosition >= 10);
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpectedNetwork, []);
  await shutdown();
  const audioLessonId = item(audioSamples[0].file).id;
  const handoutId = item(handout).id;
  const bookIds = audioSamples.slice(1).map(sample => item(sample.file).id);
  await seedPlaybackFixtures(videoId, audioLessonId, handoutId, bookIds);
  await launch();
  await page.locator("#audio-player").waitFor();
  await wait(async () => (await playing()).time >= 10);
  assert.equal((await playing()).paused, true);
  assert.equal((await playing()).id, videoId);
  assert.equal((await playing()).volume, 0.65);
  console.log(JSON.stringify({ sharedElement: true, compact: true, video: true, hidControlsAfterMouseClick: true, captions: true,
    fullscreen: true, restoredOnRestart: true, playlistAudioCover: true, viewports: [1180, 900], rapidSeek: true,
    replacedLoadingSource: true, compactRoundTrips: 3, externalWebViewRequests: unexpectedNetwork.length }));
  await verifyCoursePlayback(videoId, musicId, audioLessonId, handoutId);
  await verifyBookContinuation(bookIds);
}

async function verifyAlbumPlayback(initial) {
  const titles = ["Apertura", "Interludio", "Cierre", "Toma ausente"];
  const albumFiles = titles.map((title, index) => path.join(data, `Álbum ${index + 1} ${title}.mp3`));
  for (const [index, file] of albumFiles.entries()) {
    encode("-f", "lavfi", "-i", `sine=frequency=${330 + index * 40}:duration=18`, "-c:a", "libmp3lame",
      "-metadata", `title=${titles[index]}`, "-metadata", "artist=Solista de prueba", "-metadata", "album_artist=Conjunto de prueba",
      "-metadata", "album=Sesión en dos discos", "-metadata", `disc=${index < 2 ? 1 : 2}`, "-metadata", `track=${index % 2 + 1}`, file);
  }
  await rpc("save_settings", { settings: { ...initial.settings, folder: downloadFolder, language: "es", reducedMotion: true, trayEnabled: false, closeToTray: false } });
  const snapshot = await rpc("import_paths", { paths: [music, albumFiles[2], albumFiles[0], albumFiles[1], albumFiles[3]] });
  const first = snapshot.library.find(item => item.name === path.basename(albumFiles[0]));
  const unrelated = snapshot.library.find(item => item.name === path.basename(music));
  assert.equal(first.details.audio.albumArtist, "Conjunto de prueba");
  await rename(albumFiles[3], `${albumFiles[3]}.moved`);
  const openAudio = async () => {
    await page.locator('[data-page="library"]').click();
    await page.locator('[data-action="library-section"][data-section="audio"]').click();
  };
  const openAlbum = () => page.locator(".audio-shelf-item").filter({ hasText: "Sesión en dos discos" }).press("Enter");
  const next = () => page.locator(".audio-next li strong").allTextContents();
  const engine = page.locator("#audio-engine");
  const active = id => page.waitForFunction(id => { const media = document.querySelector("#audio-engine"); return media.dataset.localPlayer === id && !media.paused; }, id);
  await page.reload();
  await openAudio();
  await openAlbum();
  const album = page.getByRole("region", { name: "Sesión en dos discos" });
  await page.locator("#audio-query").fill("Interludio");
  assert.deepEqual(await page.locator(".audio-track strong").allTextContents(), ["Interludio"]);
  assert.match(await album.innerText(), /3 pistas.*1 ausente/);
  await album.getByRole("button", { name: "Reproducir álbum" }).press("Enter");
  await active(first.id);
  assert.deepEqual(await next(), titles.slice(1, 3));
  for (const [width, height] of [[900, 620], [1180, 780]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await album.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
    await album.screenshot({ path: path.join(base, `album-${width}.png`), animations: "disabled" });
  }
  await page.getByRole("button", { name: "Todos los álbumes" }).click();
  await page.locator("#audio-query").clear();
  await page.locator(`[data-action="audio-play"][data-id="${unrelated.id}"]`).click();
  await active(unrelated.id);
  const current = await engine.elementHandle();
  await openAlbum();
  await album.getByRole("button", { name: "Álbum a continuación" }).press("Enter");
  assert.deepEqual(await next(), titles.slice(0, 3));
  assert.equal(await current.evaluate((node, id) => node === document.querySelector("#audio-engine") && node.dataset.localPlayer === id && !node.paused, unrelated.id), true);
  await page.reload();
  await openAudio();
  await page.waitForFunction(id => document.querySelector("#audio-engine").dataset.localPlayer === id, unrelated.id);
  assert.deepEqual(await next(), titles.slice(0, 3));
  assert.equal((await rpc("get_snapshot")).jobs.length, 0);
  console.log("Verified album order, unavailable tracks, playback continuity and the persisted queue in WebView2.");
}

async function verifyVideoChapters(initial) {
  await rpc("save_settings", { settings: { ...initial.settings, language: "es", folder: downloadFolder, trayEnabled: false, closeToTray: false, reducedMotion: true } });
  const imported = await rpc("import_paths", { paths: [video, webm] });
  const source = imported.library.find(item => item.name === path.basename(video));
  const plain = imported.library.find(item => item.name === path.basename(webm));
  assert.deepEqual(source.details.chapters.map(chapter => [chapter.start, chapter.title]),
    [[0, videoChapterTitles[0]], [6, videoChapterTitles[1]], [15, videoChapterTitles[2]]]);
  await page.locator('[data-page="library"]').click();
  await play(source.id);
  await wait(async () => { const media = await playing(); return !media.paused && media.time > 0; });
  await clickStage("toggle");
  await seekVideo(10);
  await wait(async () => (await playing()).paused && Math.abs((await playing()).time - 10) < 0.05);
  const seek = stage().getByRole("slider", { name: "Posición de reproducción" });
  // A paused local file usually fills one range. Model a skipped section deterministically.
  const engine = page.locator("#audio-engine");
  const captureRail = async ranges => {
    await engine.evaluate((media, ranges) => {
      Object.defineProperty(media, "buffered", { configurable: true, value: {
        length: ranges.length, start: index => ranges[index][0], end: index => ranges[index][1],
      }});
      media.dispatchEvent(new Event("progress"));
    }, ranges);
    const encodedRail = (await seek.screenshot({ animations: "disabled" })).toString("base64");
    return seek.evaluate(async (_, png) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(png), char => char.charCodeAt(0))], {type: "image/png"}));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d");
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
      return [2, 11, 14, 18.5, 21].map(time => {
        const pixel = context.getImageData(Math.floor(canvas.width * time / 22), Math.floor(canvas.height / 2), 1, 1).data;
        return pixel[0] + pixel[1] + pixel[2];
      });
    }, encodedRail);
  };
  const empty = await captureRail([]);
  const separated = await captureRail([[0, 5], [9, 12], [17, 20]]);
  const [played, bufferedNext, gap, bufferedLater, unbuffered] = separated.map((brightness, index) => brightness - empty[index]);
  assert.ok(bufferedNext > 50 && bufferedLater > 50, `Expected two brighter buffered segments, got ${bufferedNext}/${bufferedLater}`);
  for (const difference of [played, gap, unbuffered]) assert.ok(Math.abs(difference) < 8);
  await engine.evaluate(media => {
    delete media.buffered;
    media.dispatchEvent(new Event("progress"));
  });
  await seek.hover();
  await page.screenshot({ path: path.join(output, "video-chapters-before.png"), animations: "disabled" });
  assert.match(await seek.getAttribute("aria-valuetext"), /Recorrido por la estación/);
  await seek.press("Home");
  await wait(async () => (await playing()).time < 0.1);
  assert.match(await seek.getAttribute("aria-valuetext"), /Apertura/);
  assert.equal((await playing()).paused, true);

  for (const [width, height] of [[900, 620], [1180, 780]]) {
    await page.setViewportSize({ width, height });
    const rail = await seek.boundingBox();
    const marks = stage().locator(".stage-chapter-mark");
    assert.equal(await marks.count(), 2);
    for (const [index, time] of [6, 15].entries()) {
      const mark = await marks.nth(index).boundingBox();
      assert.ok(Math.abs(mark.x + mark.width / 2 - (rail.x + 5 + (rail.width - 10) * time / 22)) < 1);
    }
    await seek.hover({ position: { x: 10, y: rail.height / 2 } });
    const hover = stage().locator("#stage-hover");
    assert.match(await hover.innerText(), /Apertura/);
    await seek.hover({ position: { x: rail.width * 10 / 22, y: rail.height / 2 } });
    assert.match(await hover.innerText(), /Recorrido por la estación/);
    const frame = hover.locator("img");
    await wait(() => frame.evaluate(image => !image.hidden && image.naturalHeight > 0));
    await page.screenshot({ path: path.join(output, `video-chapters-${width}.png`), animations: "disabled" });
    await page.mouse.down();
    try {
      assert.equal(await frame.isVisible(), false);
      await page.mouse.move(rail.x + rail.width * 17 / 22, rail.y + rail.height / 2);
      assert.match(await hover.innerText(), /Cierre/);
      assert.equal(await frame.isVisible(), false);
    } finally { await page.mouse.up(); }
    await wait(() => frame.evaluate(image => !image.hidden && image.naturalHeight > 0));
    assert.equal((await playing()).paused, true);
    await seek.hover({ position: { x: rail.width - 1, y: rail.height / 2 } });
    assert.match(await hover.innerText(), /Cierre/);
    const box = await hover.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width);
  }

  await clickStage("options");
  const chapters = stage().getByLabel("Capítulos", { exact: true });
  await chapters.selectOption("15");
  await wait(async () => (await playing()).paused && Math.abs((await playing()).time - 15) < 0.05);
  assert.equal(await stage().locator("#stage-options").evaluate(button => button === document.activeElement), true);
  await clickStage("options");
  assert.equal(await chapters.inputValue(), "");
  await chapters.selectOption("15");
  await clickStage("back");
  const compactToggle = page.locator("#audio-toggle");
  const compactSeek = page.locator("#audio-seek");
  await compactToggle.press("j");
  await wait(async () => Math.abs((await playing()).time - 5) < 0.05);
  await compactSeek.press("ArrowRight");
  await wait(async () => Math.abs((await playing()).time - 5.1) < 0.05);
  await compactToggle.press("l");
  await wait(async () => Math.abs((await playing()).time - 15.1) < 0.05);
  await compactToggle.press("m");
  assert.equal((await playing()).muted, true);
  await page.locator("#audio-mute").press("Space");
  assert.equal((await playing()).muted, false);
  assert.equal((await playing()).paused, true);
  await compactToggle.press("k");
  await wait(async () => !(await playing()).paused);
  await compactToggle.press("k");
  await wait(async () => (await playing()).paused);

  await page.locator("#audio-mini").click();
  const miniToggle = page.locator("#mini-toggle");
  const pausedAt = (await playing()).time;
  await miniToggle.press("ArrowLeft");
  await wait(async () => Math.abs((await playing()).time - (pausedAt - 5)) < 0.05);
  assert.equal((await playing()).paused, true);
  await miniToggle.press("m");
  assert.equal((await playing()).muted, true);
  await miniToggle.press("m");
  await miniToggle.press("k");
  await wait(async () => !(await playing()).paused);
  await miniToggle.press("k");
  await wait(async () => (await playing()).paused);
  await page.locator("#mini-dock").press("Space");
  await compactToggle.waitFor();
  assert.equal((await playing()).paused, true);

  await play(plain.id);
  await wait(async () => (await playing()).id === plain.id && !(await playing()).paused);
  assert.equal(await stage().locator(".stage-chapter-mark").count(), 0);
  assert.doesNotMatch(await seek.getAttribute("aria-valuetext"), /Apertura|Recorrido|Cierre/);
  console.log("Native chapter previews, shortcuts in the compact and mini players, and source changes passed at 900 and 1180 px.");
}

async function verifyLibraryFocus(id) {
  const open = page.locator(`.media-open[data-id="${id}"]`);
  await open.waitFor();
  const missingLabel = open.locator(".missing-label");
  assert.equal(await missingLabel.count(), 0);
  async function changePathWhileMinimized(from, to) {
    windowCommand("minimize");
    await wait(mainMinimized);
    await rename(from, to);
    windowCommand("restore");
    await wait(async () => !await mainMinimized());
  }
  const moved = `${missing}.moved`;
  await changePathWhileMinimized(missing, moved);
  await missingLabel.waitFor();
  await open.click();
  await page.locator('.inspector-body [data-action="locate-media"]:visible').first().waitFor();
  await changePathWhileMinimized(moved, missing);
  await missingLabel.waitFor({ state: "detached" });
  await page.locator('.inspector-body [data-action="play-media"]:visible').waitFor();
  console.log("Windows restore refreshed a moved and returned file in both the library and its details.");
}

try {
  await mkdir(output);
  await mkdir(downloadFolder, { recursive: true });
  await prepareFixtures();
  const initial = await launch();
  if (miniWheelOnly) await verifyFloatingMiniWheel();
  else if (lyricsOnly) await verifyLocalLyrics();
  else if (embeddedBookOnly) await verifyEmbeddedBook();
  else if (bookGapOnly) await verifyBookGap();
  else if (courseResumeOnly) await verifyCourseResume();
  else if (albumOnly) await verifyAlbumPlayback(initial);
  else if (videoChaptersOnly) await verifyVideoChapters(initial);
  else await verifyPlayback(initial);
} catch (error) {
  console.error(log);
  console.error(await page?.locator("#playback-stage").innerText().catch(() => ""));
  console.error(await page?.locator("#notification").textContent().catch(() => ""));
  throw error;
} finally {
  await shutdown();
  if (process.env.NABNAB_PLAYBACK_KEEP_FIXTURES === "1") {
    await removeWebviewProfile(data);
  } else {
    const resolved = await realpath(data).catch(error => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    if (resolved) {
      if (path.relative(data, resolved) !== "") throw Error("Refusing to remove a redirected playback workspace.");
      await rm(resolved, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
    }
  }
}
