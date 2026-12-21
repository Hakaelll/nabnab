import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.NABNAB_UI_URL || "http://127.0.0.1:1420/";
const browser = await chromium.launch({ headless: true, channel: "msedge" });
const page = await browser.newPage();
page.setDefaultTimeout(15_000);
const errors = [];
page.on("pageerror", error => errors.push(error.message));
await page.addInitScript(() => {
  if (location.search === "?stems-listening") {
    window.stemFades = [];
    const setTargetAtTime = AudioParam.prototype.setTargetAtTime;
    AudioParam.prototype.setTargetAtTime = function (target, time, constant) {
      window.stemFades.push({target, time, constant});
      return setTargetAtTime.call(this, target, time, constant);
    };
  }
  if (location.search !== "?home-motion") return;
  window.homeFrames = 0;
  window.fieldFrames = 0;
  const drawPoints = WebGL2RenderingContext.prototype.drawArrays;
  WebGL2RenderingContext.prototype.drawArrays = function (...args) {
    if (this.canvas.id === "field" && args[0] === this.POINTS) window.fieldFrames++;
    return drawPoints.apply(this, args);
  };
  window.homeRendererStarts = 0;
  const originalContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (...args) {
    if (this.id === "field") window.homeRendererStarts++;
    return originalContext.apply(this, args);
  };
  const originalUpload = CanvasRenderingContext2D.prototype.putImageData;
  CanvasRenderingContext2D.prototype.putImageData = function (...args) {
    if (this.canvas.id === "emblem") window.homeFrames++;
    if (this.canvas.id === "field") window.fieldFrames++;
    return originalUpload.apply(this, args);
  };
});
const fixture = `
  import { mockIPC, mockWindows } from "/node_modules/@tauri-apps/api/mocks.js";
  globalThis.isTauri = true;
  mockWindows("main");
  const state = { settings: { folder: "C:/Downloads", language: "es", reducedMotion: true,
    reducedTransparency: true, trayEnabled: false }, jobs: [], library: [], collections: [] };
  globalThis.fixture = { calls: [], failure: null, pending: false, resolve: null, state };
  if (location.search === "?quick-presets") {
    state.presets = [{id: "speech", name: "MP3 a 320"}, {id: "compact", name: "Opus"},
      {id: "separate", name: "Vídeo con subtítulos separados"}, {id: "transcript", name: "Solo subtítulos"}];
  }
  if (location.search === "?palette-ranking") {
    const title = "Observación de corrientes oceánicas y variaciones de temperatura en el Atlántico durante las campañas de invierno.csv";
    for (let index = 0; index < 90; index++) {
      state.library.push({id: "metadata-" + index, name: "Dataset " + index + ".csv",
        path: "C:/Downloads/Dataset " + index + ".csv", kind: "file", duration: null, size: 64, collections: [], tags: [title]});
    }
    state.library.push({id: "exact", name: title, path: "C:/Downloads/Final archive/" + title,
      kind: "file", duration: null, size: 64, collections: [], tags: []});
    state.library.push({id: "late-subtitle", name: "Atlantic briefing.mp4", path: "C:/Downloads/Atlantic briefing.mp4",
      kind: "video", duration: 30, size: 4096, collections: [], tags: [], details: {
        bookmarks: [], chapters: [], sourceIds: [],
        tracks: [{id: "captions", language: "es", segments: [{text: title, start: 5, end: 9}]}],
      }});
    state.settings.reducedTransparency = false;
    fixture.paletteTitle = title;
  }
  if (location.search === "?home-motion") {
    state.settings.reducedMotion = false;
    state.settings.reducedTransparency = false;
    fixture.homeWindowPolls = 0;
    fixture.homeMinimized = false;
  }
  if (location.search === "?zenodo-copy") {
    state.library.push({id: "zenodo-local", path: "C:/Downloads/large.csv", kind: "file", name: "large.csv",
      duration: null, size: 1610612736, collections: [], tags: [], contentHash: "a".repeat(64),
      details: {contentId: "zenodo:123:large.csv", sourceVersion: "v1", sourceChecksum: "md5:d41d8cd98f00b204e9800998ecf8427e"}});
    fixture.copyChecks = [];
    fixture.libraryChecks = [];
  }
  if (location.search === "?arxiv") {
    const paper = "2506.08399";
    const sourceUrl = "https://arxiv.org/abs/" + paper;
    const assets = ["v2", "v1"].map(version => ({id: "arxiv:" + paper + version, sourceUrl: sourceUrl + version,
      title: "Revision fixture", filename: paper + version + ".pdf", mime: "application/pdf", size: null, version, original: true}));
    fixture.arxiv = {provider: "arxiv", sourceUrl, title: "Revision fixture", entries: [], assets, warnings: [], nextCursor: null};
    state.library.push({id: "arxiv-local", path: "C:/Downloads/" + assets[1].filename, kind: "document", name: assets[1].filename,
      duration: null, size: 4096, collections: [], tags: [], details: {contentId: assets[1].id, playbackPosition: 2}});
    state.sources = [{id: "arxiv-follow", name: "Followed paper", kind: "publicSearch", status: "ready", url: sourceUrl,
      items: assets.map(asset => ({contentId: asset.id, title: asset.title, creator: "Fixture", url: asset.sourceUrl, state: "review", jobIds: []})),
      settings: {automatic: false, intervalHours: null}, baseline: {complete: true, inspected: 2, total: 2}}];
  }
  if (location.search === "?archive-playlist") {
    fixture.archives = [{id: "spotify", provider: "spotify", account: "Fixture", destination: "Archive",
      source: "spotify.zip", categories: {playlists: 1, listening: 4}, formats: {playlists: ["json"], listening: ["json"]}, mediaBytes: 0},
      {id: "private-fixture", provider: "linkedin", account: "Cuenta de prueba", destination: "Archive",
        source: "linkedin.zip", fingerprint: "linkedin-fingerprint", categories: {messages: 1},
        coverage: {posts: "available"}, formats: {messages: ["csv"]}, mediaBytes: 8192}];
    const candidates = ["studio", "live"].map(id => ({
      id, title: "Song (" + id + ")", artist: "Fixture Artist", album: null, duration: 180, versionMatches: false,
    }));
    state.library.push(...candidates.map(item => ({id: item.id, path: "C:/Downloads/" + item.id + ".mp3",
      name: item.title + ".mp3", kind: "audio", size: 4096, duration: 180, collections: [], tags: []})));
    fixture.archivePlaylist = {kind: "list", name: "Evening songs", rows: [{
      entry: {kind: "remote", url: "https://open.spotify.com/track/fixture", title: "Song"},
      artist: "Fixture Artist", duration: 180, version: null, candidates,
    }, ...Array.from({length: 40}, (_, index) => ({
      entry: {kind: "local", id: "studio", title: "Known recording " + index},
      artist: "Fixture Artist", duration: 180, version: null, candidates: [],
    })), {
      entry: {kind: "missing", title: "Última grabación", locator: "ultima-grabacion.mp3"},
      artist: "Otro artista", duration: null, version: "En directo", pathConflict: true,
      candidates: candidates.map(item => ({...item, matchedBy: item.id === "studio" ? "identifier" : "path"})),
    }]};
  }
  if (["?course-notes", "?course-refresh"].includes(location.search)) {
    const remote = (id, title, jobIds = []) => ({id, title, kind: "attachment", status: "downloadable", libraryId: null, urlRef: null, jobIds});
    for (const [id, status, date] of [["failed-guidelines", "error", 2], ["failed-layout", "error", 2],
      ["failed-paused", "error", 1], ["paused-layout", "paused", 2]]) {
      state.jobs.push({id, title: id, state: status, createdAt: date, updatedAt: date, outputs: [],
        folder: state.settings.folder, source: {kind: "advancedFile", url: "https://example.org/material.pdf"}});
    }
    const lesson = (id, title) => ({id, title, learned: false, assets: [], notes: []});
    const material = (id, title, libraryId = null) => ({id, title, kind: "attachment", status: "local", libraryId, urlRef: null, jobIds: []});
    state.library.push({id: "course-handout", name: "Guía geodésica.pdf", path: "C:/Downloads/guia.pdf",
      kind: "document", duration: null, size: 1024, collections: [], tags: [],
      details: {bookmarks: [], chapters: [], sourceIds: [], tracks: [], playbackPosition: 2}});
    const course = (id, title, lessons) => ({
      id, title, provider: "local", url: null, createdAt: 1,
      sections: [{id: "unit", title: "Unit", lessons}],
    });
    fixture.courses = [
      course("course-a", "Álgebra de campo", [
        {...lesson("first", "First lesson"), learned: true},
        {...lesson("second", "Second lesson"), assets: [material("map-a", "Mapa geodésico.pdf"), material("map-b", "Guía geodésica.pdf", "course-handout")]},
        {...lesson("unit-resources-unit", "Attachments"), learned: true},
      ]),
      {...course("course-b", "Edición de sonido", [
        {...lesson("first", "Other course lesson"), assets: [
          remote("brief", "Guía de mezcla.pdf"), remote("layout", "Diseño de pistas.pdf", ["failed-layout"])]},
        {...lesson("mix", "Mezcla final"), assets: [
          remote("review", "Lista de revisión.pdf", ["failed-guidelines"]),
          remote("paused", "Plantilla pausada.pdf", ["failed-paused", "paused-layout"])]},
      ]),
        ...(location.search === "?course-refresh" ? {provider: "udemy", url: "https://www.udemy.com/course/editing/"}
          : {provider: "skillshare", url: "https://www.skillshare.com/en/classes/Editing/123"})},
    ];
    fixture.courses[1].sections.push({id: "bulk", title: "Lote de materiales", lessons: [
      {...lesson("bulk-materials", "Materiales de práctica"),
        assets: Array.from({length: 202}, (_, index) => remote("bulk-" + index, "Material " + (index + 1)))},
    ]});
    state.courses = fixture.courses;
  }
  if (location.search === "?followed") {
    const items = Array.from({length: 101}, (_, index) => ({contentId: "catalog-item-" + index,
      title: "Dataset " + index, creator: "Catalog fixture", url: "https://zenodo.org/records/123",
      publishedAt: null, state: "review", jobIds: []}));
    state.sources = [{id: "followed", name: "Saved catalog", kind: "publicSearch", status: "ready",
      url: "https://zenodo.org/communities/example", items, settings: {automatic: false, intervalHours: null},
      baseline: {complete: true, inspected: items.length, total: items.length, hasMore: false}}];
  }
  if (location.search === "?references") {
    const selection = {serverId: "webdav-fixture", path: ["Folder", "example.pdf"],
      stamp: {size: 4096, modified: null, etag: '"first"'}};
    fixture.server = {servers: [{id: selection.serverId, name: "WebDAV fixture", kind: "webdav", location: "https://example.org/dav/"}],
      references: [
        {id: "reference", serverName: "WebDAV fixture", contentId: "personal:proof", selection},
        {id: "older-reference", serverName: "WebDAV fixture", contentId: "personal:older",
          selection: {...selection, stamp: {...selection.stamp, etag: '"older"'}}},
        {id: "archive-reference", serverName: "WebDAV fixture", contentId: "personal:archive",
          selection: {...selection, path: ["Folder", "notes.zip"]}}
      ]};
    state.jobs.push({id: "changed-personal-copy", runId: 1, title: "example.pdf", provider: "WebDAV", state: "error", updatedAt: 1,
      source: {kind: "personalFile", selection}, outputs: [], folder: state.settings.folder,
      error: {code: "webdav_changed", message: "The remote file changed.", technical: ""}});
    state.library.push({id: "local", path: "C:/Downloads/example.pdf", kind: "document", name: "example.pdf",
      duration: null, size: 4096, collections: [], tags: [], details: {contentId: "personal:proof"}});
    state.library.push({...state.library.at(-1), id: "missing-local", missing: true, details: {contentId: "personal:older"}});
    state.library.push({id: "local-archive", path: "C:/Downloads/notes.zip", kind: "file", name: "notes.zip",
      duration: null, size: 4096, collections: [], tags: [], details: {contentId: "personal:archive"}});
  }
  if (location.search === "?audiobook" || location.search === "?audiobook-gap") {
    const gap = location.search === "?audiobook-gap";
    for (const [chapter, playbackPosition, missing] of [[1, gap ? 100 : 20, false], [2, 45, true]]) {
      state.library.push({id: "book-" + chapter, path: "C:/Downloads/chapter-" + chapter + ".mp3",
        name: "Chapter " + chapter + ".mp3", kind: "audio", size: 4096, duration: 100, missing, collections: [],
        details: {audiobook: {bookId: "librivox:123", bookTitle: "Relocated book", chapter, editionFiles: 2},
          playbackPosition, lastPlayedAt: gap && chapter === 1 ? 3 : chapter, chapters: [], bookmarks: []}});
    }
  }
  if (location.search === "?audio-tags") {
    for (let index = 1; index <= 5; index++) {
      state.library.push({id: "tag-" + index, path: "C:/Downloads/Track " + index + ".mp3",
        name: "Track " + index + ".mp3", kind: "audio", size: 4096, duration: 30, collections: [], tags: [],
        details: {sourceIds: [], audio: {artist: "Artist " + index, genre: "Jazz"}}});
    }
  }
  if (location.search === "?librivox-shelf") {
    const sourceUrl = "https://librivox.org/api/feed/audiobooks/id/123";
    const bookTitle = "Edición de prueba";
    const chapterDetails = chapter => ({bookId: "librivox:123", bookTitle, chapter, editionFiles: 62, reader: "Fixture", language: "Spanish"});
    for (let chapter = 1; chapter <= 61; chapter++) {
      state.library.push({id: "saved-chapter-" + chapter, path: "C:/Downloads/chapter-" + chapter + ".mp3",
        kind: "audio", name: "Capítulo " + chapter, size: 4096, duration: 100, collections: [],
        details: {audiobook: chapterDetails(chapter), contentId: "librivox-fixture-" + chapter, chapters: [], bookmarks: [], sourceIds: []}});
    }
    fixture.librivox = {provider: "librivox", title: bookTitle, sourceUrl, entries: [], warnings: [], nextCursor: null,
      assets: [61, 62].map(chapter => ({id: "librivox-fixture-" + chapter, size: 4096, filename: "chapter-" + chapter + ".mp3",
        title: "Capítulo " + chapter, mime: "audio/mpeg", sourceUrl, original: true, audiobook: chapterDetails(chapter)}))};
  }
  if (location.search === "?volume" || location.search === "?long-queue") {
    state.library.push({id: "volume-track", path: "C:/Downloads/fixture.wav", name: "Volume fixture.wav",
      kind: "audio", size: 320044, duration: 20, collections: []});
    if (location.search === "?long-queue") {
      state.library.push(...Array.from({length: 33}, (_, index) => ({...state.library[0],
        id: "queue-track-" + index, name: "Queue track " + index + ".wav"})));
      const tracks = state.library.map(item => item.id);
      localStorage.setItem("nabnab.playback.v1", JSON.stringify({queue: {tracks, order: tracks.map((_, index) => index), cursor: 0}}));
    } else if (!sessionStorage.getItem("volume-fixture-ready")) {
      sessionStorage.setItem("volume-fixture-ready", "yes");
      localStorage.setItem("nabnab.playback.v1", JSON.stringify({preferences: {volume: 0.36},
        queue: {tracks: ["volume-track"], order: [0], cursor: 0}}));
    }
  }
  if (location.search === "?chapter-timer") {
    state.library.push({id: "timer-book", path: "C:/Downloads/timer-book.m4b", name: "Timer fixture.m4b",
      kind: "audio", size: 320044, duration: 20, collections: [], details: {chapters: [
        {title: "One", start: 0, end: 4}, {title: "Two", start: 4, end: 8}, {title: "Three", start: 8, end: 20},
      ]}});
    localStorage.setItem("nabnab.playback.v1", JSON.stringify({preferences: {rate: 2},
      queue: {tracks: ["timer-book"], order: [0], cursor: 0}}));
  }
  if (location.search === "?remove-playing") {
    const ids = ["playing", "queued", "following"];
    state.library.push(...ids.map(id => ({id, path: "C:/Downloads/" + id + ".wav", name: id + ".wav",
      kind: "audio", size: 320044, duration: 20, collections: [], tags: []})));
    state.audioPlaylists = [
      {id: "evening", name: "Selección nocturna", entries: [{kind: "local", id: "queued", title: "Queued"}]},
      {id: "morning", name: "Música de mañana", entries: [{kind: "local", id: "following", title: "Following"}]},
    ];
    localStorage.setItem("nabnab.playback.v1", JSON.stringify({
      preferences: {volume: 0.36, shuffled: true},
      queue: {tracks: ["following", "queued", "playing", "queued"], order: [2, 1, 3, 0], cursor: 0},
    }));
  }
  if (location.search === "?stickers") {
    fixture.stickerPreviews = [];
    const image = {kind: "image", width: 320, height: 240, size: 2048, collections: []};
    state.library.push({...image, id: "photo", path: "C:/Downloads/photo.png", name: "photo.png"},
      {...image, id: "cutout", path: "C:/Downloads/cutout.png", name: "cutout.png", parentId: "photo"},
      {...image, id: "sticker-clip", path: "C:/Downloads/clip.mp4", name: "clip.mp4", kind: "video", duration: 12});
    state.jobs.push({id: "cutout-job", title: "Cutout", state: "completed", outputs: ["C:/Downloads/cutout.png"],
      source: {kind: "background", selection: {libraryId: "photo", options: {format: "png", fill: {kind: "transparent"}}}}});
  }
  if (location.search === "?components") {
    fixture.translationComponents = ["es-en", "en-es"].map((id, index) => ({id: "translate-" + id,
      name: index === 0 ? "Bergamot · ES → EN" : "Bergamot · EN → ES", version: "fixture", license: "MPL-2.0",
      source: "https://example.org/models", size: 15000000, installedSize: index === 0 ? 21001643 : 20487859,
      sharedTranslationSize: 6097422, installed: true, enabled: true, available: true}));
    fixture.otherComponents = [
      {id: "documents", name: "Documentos · MuPDF", version: "fixture", license: "AGPL-3.0", source: "https://example.org/mupdf",
        size: 94371840, installedSize: 46137344, installed: true, enabled: true, available: true},
      {id: "ocr", name: "OCR local · Tesseract", version: "fixture", license: "Apache-2.0", source: "https://example.org/ocr",
        size: 12582912, installed: true, enabled: true, available: true},
      {id: "upscale", name: "Real-ESRGAN · ncnn Vulkan", version: "fixture", license: "MIT", source: "https://example.org/upscale",
        size: 45000000, installed: false, enabled: false, available: true},
    ];
  }
  if (location.search === "?thumbnail") {
    const output = "C:/Downloads/clip.mp4";
    state.jobs.push({id: "saved", runId: 1, title: "Saved clip", state: "completed", updatedAt: 1,
      source: {kind: "download", format: "mp4", url: "https://www.tiktok.com/@test/video/123"},
      provider: "TikTok", outputs: [output], folder: state.settings.folder});
    state.library.push({id: "clip", path: output, kind: "video", name: "clip.mp4", duration: 4, size: 4096, collections: [], tags: []});
  }
  if (location.search === "?upscale") {
    state.library.push({id: "image", path: "C:/Downloads/fixture.png", kind: "image", name: "fixture.png", width: 320, height: 240});
    state.library.push({id: "audio", path: "C:/Downloads/fixture.wav", kind: "audio", name: "fixture.wav", duration: 8});
    fixture.pendingSamples = [];
  }
  if (location.search === "?stems-listening") {
    state.library.push({id: "stems-library", path: "C:/Downloads/playing.wav", kind: "audio", name: "playing.wav", duration: 20},
      {id: "stems-input", path: "C:/Downloads/source.wav", kind: "audio", name: "source.wav", duration: 8});
    for (const [run, createdAt] of [["older", 100000], ["newer", 200000]]) {
      const setId = "stems-" + run;
      const folder = "C:/Downloads/" + run;
      const path = folder + "/Vocals.flac";
      if (run === "newer") state.jobs.push({id: setId, title: run, state: "completed", createdAt, folder, outputs: [path],
        source: {kind: "stems", selection: {libraryId: "stems-input"}}});
      const localPath = run === "newer" ? "C:/Music/Moved/Vocals.flac" : path;
      state.library.push({id: "vocals-" + run, path: localPath, addedAt: createdAt, kind: "audio", name: "Vocals.flac", size: 320044, duration: 20,
        parentId: "stems-input", collections: [], tags: [], details: {stems: {setId, role: "Vocals"}}});
    }
    localStorage.setItem("nabnab.playback.v1", JSON.stringify({preferences: {volume: 0.36},
      queue: {tracks: ["stems-library"], order: [0], cursor: 0}}));
  }
  if (location.search === "?translation" || location.search === "?dubbing") {
    const selection = {input: {libraryId: "subtitles", trackId: "source"}, pair: "en-es", sourceHash: "fixture"};
    state.library.push({id: "subtitles", path: "C:/Downloads/example.srt", kind: "subtitle", name: "example.srt",
      duration: null, size: 80, collections: [], tags: [], missing: false, parentId: null,
      details: {contentId: null, creator: null, platform: null, sourceIds: [], chapters: [], bookmarks: [],
        playbackPosition: 0, favorite: false, clip: null,
        tracks: [{id: "source", language: "en", origin: "imported", path: "C:/Downloads/example.srt",
          segments: [{start: 12.25, end: 15.75, text: "Original cue"}], formattingLost: false}]}});
    state.jobs.push({id: "draft", title: "Draft fixture", state: "completed", outputs: [], folder: state.settings.folder,
      createdAt: 1, updatedAt: 2, groupId: null,
      source: {kind: "captionTranslation", selection}});
    fixture.translation = {id: "draft", revision: 1, name: "Draft fixture", selection, contextualBlocks: 0, edited: [],
      original: [{identifier: "second", start: 12.25, end: 15.75, text: "Original cue"}], translated: ["Texto previo"]};
  }
  if (location.search === "?dubbing") {
    state.library.find(item => item.id === "subtitles").parentId = "dub-video";
    fixture.translation.original.push({identifier: "third", start: 17, end: 18.5, text: "Another cue"});
    fixture.translation.translated.push("Segunda frase");
    const wav = "C:/Downloads/draft.wav";
    state.library.push({id: "dub-audio", path: wav, kind: "audio", name: "draft.wav", duration: 16, size: 4096, collections: [], tags: []},
      {id: "dub-video", path: "C:/Downloads/fixture.mp4", kind: "video", name: "fixture.mp4", duration: 20, size: 8192, collections: [], tags: []});
    state.jobs.push({id: "dub-result", title: "WAV fixture", state: "completed", outputs: [wav], createdAt: 1,
      source: {kind: "dubVoice", selection: {draftId: "draft", revision: 1, settings: {voiceId: "es-fixture", rate: 0, volume: 100}}}});
  }
  if (location.search === "?translation") {
    const source = state.library.find(item => item.id === "subtitles");
    source.details.tracks.push({...source.details.tracks[0], id: "alternate", language: "es"});
    const alternateSelection = {input: {libraryId: "subtitles", trackId: "alternate"}, pair: "es-en", sourceHash: "alternate-fixture"};
    fixture.alternateTranslation = {...fixture.translation, id: "alternate-draft", name: "Alternate draft", selection: alternateSelection};
    state.jobs.unshift({...state.jobs[0], id: "alternate-draft", title: "Alternate draft",
      source: {kind: "captionTranslation", selection: alternateSelection}});
    const video = {id: "translation-video", kind: "video", name: "Original.mp4", path: "C:/Downloads/Original.mp4",
      size: 320044, duration: 20, parentId: null, collections: [], tags: [], addedAt: 1};
    source.parentId = video.id;
    const captions = {id: "bilingual", kind: "subtitle", name: "Original.translated.en-es.vtt",
      path: "C:/Downloads/Original.translated.en-es.vtt", size: 90, duration: null, parentId: video.id,
      collections: [], tags: [], addedAt: 2, details: {translation: {draftId: "draft", revision: 2, pair: "en-es", bilingual: true},
        tracks: [{id: "linked-track", origin: "machineTranslation", language: "es",
          segments: [{start: 0, end: 15, text: "Original cue\\nPista traducida"}]}]}};
    state.library.push(video, captions, {...captions, id: "missing-translated", missing: true},
      {...captions, id: "foreign-translated", parentId: "other-video"});
  }
  mockIPC(async (cmd, args = {}) => {
    fixture.calls.push({cmd, args});
    if (cmd === "startup") return { ...state, folder: state.settings.folder, enginesReady: true, engineError: null };
    if (cmd === "get_snapshot") return state;
    if (cmd === "source_item_action" && location.search === "?followed") {
      const source = state.sources.find(source => source.id === args.id);
      for (const item of source.items) if (args.contentIds.includes(item.contentId)) item.state = args.action === "ignore" ? "ignored" : "review";
      return source;
    }
    if (cmd === "choose_job_folder" && location.search === "?thumbnail") {
      if (!fixture.jobFolderSelection) return null;
      state.jobs = state.jobs.map(job => job.id === args.id
        ? {...job, folder: fixture.jobFolderSelection, updatedAt: job.updatedAt + 1} : job);
      return state;
    }
    if (cmd === "job_action" && args.action === "discard-partial" && location.search === "?thumbnail") {
      state.jobs = state.jobs.map(job => args.ids.includes(job.id) ? {...job, progress: null} : job);
      return state;
    }
    if (cmd === "library_search" && location.search === "?palette-ranking") return args.query.startsWith("observacion de corrientes") ? [
      {kind: "ocr", fileId: "exact", title: "Texto del escaneo", excerpt: fixture.paletteTitle},
    ] : [];
    if (cmd === "library_search" && ["?course-notes", "?remove-playing"].includes(location.search)) return [];
    if (cmd === "remove_library") {
      state.library = state.library.filter(item => item.id !== args.id);
      return state;
    }
    if (cmd === "plugin:window|is_minimized" && typeof fixture.homeWindowPolls === "number") {
      fixture.homeWindowPolls++;
      return fixture.homeMinimized;
    }
    if (cmd === "plugin:window|is_minimized" && fixture.visibilityPolls &&
        document.documentElement.classList.contains("has-playback-stage")) {
      return new Promise(resolve => fixture.visibilityPolls.push(resolve));
    }
    if (cmd === "locate_media") {
      if (fixture.cancelLocate) return state;
      const item = state.library.find(item => item.id === args.id);
      item.path = "C:/Moved/chapter-2.mp3";
      item.missing = false;
      return state;
    }
    if (cmd === "personal_servers_status") return fixture.server ?? {servers: [], references: []};
    if (cmd === "personal_server_browse") {
      if (fixture.serverMode === "tree" || fixture.serverMode === "tree-updated") {
        const folder = name => ({path: [...args.path, name], directory: true, stamp: {size: null, modified: null, etag: null}});
        if (!args.path.length) return [folder("Research & audio")];
        if (args.path.length === 1) return [folder("Capítulos-" + "extensos".repeat(24))];
        const file = (name, etag) => ({path: [...args.path, name], directory: false, stamp: {size: 4096, modified: null, etag}});
        return [file("Ensayo.pdf", fixture.serverMode === "tree-updated" ? '"two"' : '"one"'), file("Muestra.wav", '"original"')];
      }
      if (fixture.serverMode === "offline") throw "Folder unavailable in fixture";
      if (fixture.serverMode === "missing") return [];
      const {path, stamp} = fixture.server.references[0].selection;
      const etag = fixture.serverMode === "changed-again" ? '"third"' : fixture.serverMode === "changed" ? '"second"' : stamp.etag;
      return [{path, directory: false, stamp: {...stamp, etag}}];
    }
    if (cmd === "personal_server_copy") {
      if (fixture.staleServerSelection) throw "The server listing changed. Refresh the folder and review your selection.";
      if (args.referenceId || fixture.serverMode === "changed-again") {
        const job = {id: args.referenceId ? "queued-reference-copy" : "queued-recovery-copy", state: "pending", updatedAt: 2, runId: 1,
          title: "example.pdf", provider: "WebDAV", folder: "C:/Reviewed copies", outputs: [],
          source: {kind: "personalFile", selection: args.selections[0]}};
        state.jobs.push(job);
        return [job];
      }
      return [];
    }
    if (cmd === "translation_drafts") return [fixture.translation?.id, fixture.alternateTranslation?.id].filter(Boolean);
    if (cmd === "sticker_preview") return new Promise(resolve => fixture.stickerPreviews.push({resolve, args}));
    if (cmd === "queue_sticker") return [];
    if (cmd === "translation_read") return args.draftId === "alternate-draft" ? fixture.alternateTranslation : fixture.translation;
    if (cmd === "voice_status" && fixture.translation) return {enabled: true, available: true,
      voices: [{id: "es-fixture", name: "Spanish fixture", language: "es-ES", enabled: true}]};
    if (cmd === "dub_sample") return new Promise((resolve, reject) => {
      fixture.dubSample = {resolve, reject, requestId: args.requestId};
    });
    if (cmd === "inspect_dub_video_audio") return new Promise((resolve, reject) => {
      fixture.dubTracks = {resolve, reject, requestId: args.requestId};
    });
    if (cmd === "translation_edit") {
      for (const {index, text} of args.edits) fixture.translation.translated[index] = text;
      fixture.translation.revision++;
      return fixture.translation;
    }
    if (cmd === "queue_translation_export") {
      const job = {id: "caption-export", title: "Export fixture", state: "pending", outputs: [], folder: state.settings.folder,
        createdAt: 3, updatedAt: 3, runId: 1, groupId: null, source: {kind: "captionTranslationExport", options: args.options}};
      state.jobs.push(job);
      return [job];
    }
    if (cmd === "job_action" && args.action === "retry" && args.ids[0] === "caption-export") {
      const job = state.jobs.find(job => job.id === "caption-export");
      Object.assign(job, {state: "pending", error: null, updatedAt: job.updatedAt + 1});
      return state;
    }
    if (cmd === "device_share_status") {
      if (fixture.deviceQueryFailed) throw "Device query unavailable";
      return {state: "ready", share: true, shareText: true,
        devices: fixture.phoneOffline ? [] : [{id: fixture.otherPhone ? "other-phone" : "paired-phone", name: "Test phone"}]};
    }
    if (cmd === "device_share_prepare") {
      const { selection } = args;
      const value = selection.kind === "link" ? selection.url : selection.kind === "text" ? selection.text : "";
      const total = value ? new TextEncoder().encode(value).length : 4096;
      return {token: "reviewed-" + fixture.calls.filter(call => call.cmd === cmd).length, device: {id: "paired-phone", name: "Test phone"},
        entries: [{name: value || "clip.mp4", bytes: total}], total};
    }
    if (cmd === "device_share_send") return new Promise((resolve, reject) => {
      fixture.finishShare = resolve;
      fixture.failShare = reject;
    });
    if (cmd === "optional_components" && ["?upscale", "?stems-listening"].includes(location.search)) {
      return ["upscale", "background", "stems"].map(id => ({id, installed: true, enabled: true, available: true}));
    }
    if (cmd === "optional_components" && fixture.translationComponents) return [...fixture.translationComponents, ...fixture.otherComponents];
    if (cmd === "enable_component" && fixture.translationComponents) {
      const component = fixture.translationComponents.find(item => item.id === args.id);
      if (component) component.enabled = args.enabled;
      return;
    }
    if (cmd === "remove_component" && fixture.translationComponents) {
      fixture.translationComponents = fixture.translationComponents.map(item => item.id === args.id ? {...item, installed: false, enabled: false} : item);
      if (!fixture.translationComponents.some(item => item.installed)) {
        for (const item of fixture.translationComponents) delete item.sharedTranslationSize;
      }
      return true;
    }
    if (cmd === "stems_preview") return {previewId: args.requestId, seconds: 8, channels: 2, originalChannels: 2};
    if (cmd === "stems_sample") {
      if (location.search === "?stems-listening") return fetch("http://nabmedia.localhost/stems-sample").then(reply => reply.arrayBuffer());
      return new Promise((_, reject) => fixture.pendingSamples.push(reject));
    }
    if (cmd === "queue_stems" && location.search === "?stems-listening") {
      const time = state.jobs.filter(job => job.source.kind === "stems").length + 1;
      const job = {id: "stems-export-fixture-" + time, runId: 1, title: "Separación de prueba", state: "pending", createdAt: time, updatedAt: time,
        folder: state.settings.folder, outputs: [], source: {kind: "stems", selection: {libraryId: "stems-input", inputHash: "fixture"}}};
      state.jobs.push(job);
      return [job];
    }
    if (cmd === "job_action" && args.action === "cancel" && location.search === "?stems-listening") {
      state.jobs = state.jobs.map(job => args.ids.includes(job.id) ? {...job, state: "cancelled", updatedAt: job.updatedAt + 1} : job);
      return state;
    }
    if (cmd === "image_assets_inspect") return {images: [{width: 320, height: 240}]};
    if (cmd === "upscale_preview" || cmd === "background_preview") {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 160;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#385475";
      ctx.fillRect(0, 0, 160, 160);
      ctx.fillStyle = "#efc779";
      ctx.fillRect(80, 0, 80, 80);
      const pixels = Array.from(atob(canvas.toDataURL().split(",")[1]), char => char.charCodeAt(0));
      const preview = cmd === "background_preview" ? { previewId: args.requestId, result: pixels, mask: pixels, original: pixels,
        dimensions: { width: 160, height: 160 } } : {previewId: args.requestId, before: pixels, after: pixels, cropWidth: 160, cropHeight: 160, cropX: 80, cropY: 40,
        batch: [{id: "image", width: 320, height: 240, outputWidth: 1280, outputHeight: 960, rgbaBytes: 4915200}]};
      if (fixture.imagePreviews) return new Promise(resolve => fixture.imagePreviews.push({args, finish: () => resolve(preview)}));
      return preview;
    }
    if (cmd === "queue_upscale" || cmd === "queue_background") {
      if (fixture.imageQueueExpired) { fixture.imageQueueExpired = false; throw "IMAGE_PREVIEW_STALE"; }
      if (cmd === "queue_upscale" && location.search === "?upscale") {
        const path = "C:/Downloads/fixture.upscaled.png";
        const job = {id: "saved-upscale", runId: 1, title: "Upscale fixture", state: "completed", createdAt: 1, updatedAt: 1,
          folder: state.settings.folder, outputs: [path], source: {kind: "upscale", selection: {libraryId: args.ids[0], options: args.options}}};
        fixture.upscaleResult = job;
        state.jobs.push(fixture.upscalePending ? {...job, state: "pending", outputs: []} : job);
        state.library.push({id: "upscale-output", path, kind: "image", name: "fixture.upscaled.png", width: 1280, height: 960,
          size: 4096, parentId: args.ids[0], collections: [], tags: []});
        return [job];
      }
      return [];
    }
    if (cmd === "document_info" && (fixture.arxiv || args.id === "course-handout")) return {pages: 3, copy: true, assemble: true, print: true};
    if (cmd === "document_page" && (fixture.arxiv || args.id === "course-handout")) return {page: args.page, pages: 3,
      png: Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/44AAAAASUVORK5CYII="), byte => byte.charCodeAt(0)),
      text: "Saved version one", textAvailable: true};
    if (cmd === "public_source_inspect") {
      if (fixture.arxiv) return fixture.arxiv;
      if (fixture.librivox) {
        if (!args.url.startsWith("https://librivox.org/search/?")) {
          return {...fixture.librivox, assets: fixture.librivox.assets.slice(args.cursor ? 1 : 0, args.cursor ? 2 : 1),
            nextCursor: args.cursor ? null : "2"};
        }
        const entry = args.cursor
          ? {id: "123", title: "Edición recuperada", url: fixture.librivox.sourceUrl}
          : {id: "124", title: "Otra lectura", url: "https://librivox.org/api/feed/audiobooks/id/124"};
        return {...fixture.librivox, sourceUrl: args.url, title: "Catálogo de prueba", assets: [],
          entries: [entry], nextCursor: args.cursor ? null : "2"};
      }
      if (fixture.zenodoNavigation) {
        const community = "https://zenodo.org/communities/example";
        const versions = "https://zenodo.org/api/records?q=conceptrecid%3A100&all_versions=true";
        const entry = (id, title) => ({id: "zenodo:" + id, title, url: "https://zenodo.org/records/" + id});
        const basePage = {provider: "zenodo", sourceUrl: args.url, assets: [], entries: [], warnings: [], nextCursor: null};
        if (args.url === community) return {...basePage, title: "Climate catalog",
          entries: args.cursor ? [entry(123, "Rainfall observations")] : [entry(222, "Temperature observations")],
          nextCursor: args.cursor ? null : "2"};
        if (args.url === versions) return {...basePage, title: "Rainfall versions",
          entries: [entry(123, "Rainfall · v2"), entry(122, "Rainfall · v1")]};
        const recordId = args.url.split("/").at(-1);
        const version = recordId === "122" ? "v1" : "v2";
        return {...basePage, title: "Rainfall observations · " + version,
          zenodo: {recordId, familyId: "100", version, versionsUrl: versions},
          assets: [{id: recordId + ":csv", sourceUrl: args.url, filename: "rainfall.csv",
            title: "Rainfall", mime: "text/csv", size: 300, version, original: true}]};
      }
      if (fixture.zenodoRefreshFails) throw "Zenodo is temporarily unavailable.";
      const sourceUrl = "https://zenodo.org/records/123";
      const assets = [["large", 1610612736], ["unknown", null], ["small", 100]];
      const visible = !fixture.paginateZenodo ? assets
        : args.cursor ? assets.slice(0, 1)
        : assets.filter(([id]) => id !== "large" || args.reviewedIds?.includes(id));
      return {provider: "zenodo", title: "Dataset fixture", sourceUrl, entries: [], warnings: [],
        nextCursor: fixture.paginateZenodo && !args.cursor ? "2" : null,
        assets: visible.map(([id, size]) => ({
          id: location.search === "?zenodo-copy" ? "zenodo:123:" + id + ".csv" : id,
          size, filename: id + ".csv", title: id, mime: "text/csv", sourceUrl, original: true,
          version: "v1", checksum: id === "large" ? "md5:d41d8cd98f00b204e9800998ecf8427e"
            : id === "small" ? "md5:" + (fixture.changedZenodoChecksum ? "2" : "1").repeat(32) : null,
        }))};
    }
    if (cmd === "verify_zenodo_copy") return new Promise(resolve => fixture.copyChecks.push({resolve, requestId: args.requestId}));
    if (cmd === "verify_library_copy") return new Promise(resolve => fixture.libraryChecks.push({resolve, ...args}));
    if (cmd === "queue_public_files") {
      if (fixture.staleZenodo) throw "ZENODO_REVIEW_CHANGED";
      if (fixture.acceptDataset) {
        const job = {id: "queued-dataset", title: "large.csv", state: "pending", runId: 1, createdAt: 1,
          updatedAt: 1, outputs: [], folder: state.settings.folder,
          source: {kind: "publicFile", selection: {sourceUrl: args.sourceUrl, assetId: "large", filename: "large.csv"}}};
        state.jobs.push(job);
        return [job];
      }
      return [];
    }
    if (cmd === "thumbnail") {
      const url = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
      if (fixture.pendingThumbnails && args.id === "clip") {
        return new Promise(resolve => fixture.pendingThumbnails.push(() => resolve(url)));
      }
      return url;
    }
    if (cmd === "prepare_download" && location.search === "?quick-presets") {
      const {url, title, presetId} = args;
      const subtitleMode = presetId === "separate" ? "sidecar" : presetId === "transcript" ? "only" : "none";
      return {url, title, contentId: "preset-fixture", sourceId: null, groupId: null, options: {
        values: {format: presetId === "speech" ? "mp3" : presetId === "compact" ? "opus" : "mp4",
          height: presetId === "separate" ? 1440 : null, subtitleMode,
          subtitleLanguages: subtitleMode === "none" ? [] : ["es", "en"], automaticSubtitles: false,
          audioBitrate: presetId === "speech" ? 320 : null, relativeFolder: "", additionalAudio: null},
        origins: {},
      }};
    }
    if (cmd === "inspect_media") {
      if (fixture.pending) return new Promise(resolve => { fixture.resolve = resolve; });
      if (fixture.failure) throw fixture.failure;
      return { title: "Public video", requestId: args.requestId, duration: 10, thumbnail: null,
        heights: [540, 720], hasVideo: true, hasAudio: true, entries: [], subtitleLanguages: [],
        capabilities: {video: true, audio: true, images: false, batches: false, subtitles: false} };
    }
    if (cmd === "inspect_gallery") return {id: "images", title: "Images", provider: "X / Twitter",
      assets: [], offset: 0, hasMore: false, warnings: []};
    if (cmd === "list_courses") return fixture.courses ?? [];
    if (cmd === "inspect_course" && location.search === "?course-refresh") {
      const course = fixture.courses.find(course => course.id === "course-b");
      const [first, mix] = course.sections[0].lessons;
      const layout = first.assets.find(material => material.id === "layout");
      const brief = first.assets.findIndex(material => material.id === "brief");
      if (brief >= 0) {
        mix.assets.unshift(...first.assets.splice(brief, 1));
        layout.title = "Plantilla nueva.pdf";
      } else layout.title = "Diseño de pistas.pdf";
      return course;
    }
    if (cmd === "queue_course_assets" && ["?course-notes", "?course-refresh"].includes(location.search)) {
      const course = fixture.courses.find(course => course.id === args.courseId);
      const materials = course.sections.flatMap(section => section.lessons.flatMap(lesson => lesson.assets));
      return materials.filter(asset => args.assetIds.includes(asset.id)).map(asset => {
        const job = {id: "course-queued-" + asset.id, title: asset.title, state: "pending", createdAt: 4, updatedAt: 4, runId: 1,
          clientRequest: asset.id === "layout" ? "older-request" : args.clientRequest, provider: "HTTP", attempt: 1,
          outputs: [], folder: state.settings.folder, source: {kind: "advancedFile", url: "https://example.org/material.pdf"}};
        state.jobs.push(job);
        asset.jobIds.push(job.id);
        return job;
      });
    }
    if (cmd === "save_course_note") return new Promise(resolve => {
      fixture.finishNote = () => {
        const course = fixture.courses.find(course => course.id === args.courseId);
        const lesson = course.sections.flatMap(section => section.lessons).find(lesson => lesson.id === args.lessonId);
        lesson.notes.push({id: "saved-note", text: args.text, time: args.time, bookmarkId: null});
        resolve();
      };
    });
    if (["optional_components", "sessions_status"].includes(cmd)) return [];
    if (cmd === "engine_status") return ["yt-dlp", "FFmpeg", "ffprobe", "Deno"].map(name => ({name, status: "installed"}));
    if (cmd === "bridge_status") return {enabled: false, clients: []};
    if (cmd === "telegram_status") return {installed: false, accounts: []};
    if (cmd === "torrent_status") return {installed: false, enabled: false};
    if (cmd === "cache_status") {
      if (fixture.cacheUsageFailure) throw "Cache directory temporarily unavailable.";
      return fixture.thumbnailCache ?? {bytes: 0, files: 0};
    }
    if (cmd === "voice_cache_status") return fixture.voiceCache ?? {bytes: 0, files: 0};
    if (cmd === "clear_cache") return new Promise((resolve, reject) => { fixture.finishClear = {resolve, reject}; });
    if (cmd === "clear_voice_cache") {
      if (fixture.voiceCacheBusy) throw "Voice is busy.";
      fixture.voiceCache = {bytes: 0, files: 0};
      return fixture.voiceCache;
    }
    if (cmd === "personal_archive_list") return fixture.archives ?? [];
    if (cmd === "personal_archive_remove" && fixture.archives) {
      fixture.archives = fixture.archives.filter(archive => archive.id !== args.id);
      return;
    }
    if (cmd === "personal_archive_records" && args.id === "private-fixture" && args.category === "messages") {
      if (args.consent !== true) throw "Private records require consent";
      const message = args.query === "otro" ? {id: "other", title: "Otro mensaje"}
        : {id: "message", title: "Mensaje privado sintético"};
      const records = {rows: [{...message, source: "messages.csv", time: null, playedMs: null}],
        total: 1, start: null, end: null, playedMs: null};
      if (fixture.deferPrivateRecords) return new Promise(resolve => { fixture.finishPrivateRecords = () => resolve(records); });
      return records;
    }
    if (cmd === "personal_archive_records" && args.id === "spotify" && args.category === "listening") {
      const events = [
        ["Full track", 125000, true, true],
        ["Late start", 20000, false, true],
        ["End marker", 200000, null, true],
        ["Unknown end", 105000, null, null],
      ];
      return {
        rows: events.map(([title, playedMs, completed, reachedEnd], index) => ({
          id: "listening-" + index, title, source: "Streaming_History_Audio.json", time: null, playedMs, completed, reachedEnd,
        })),
        total: 4, start: null, end: null, playedMs: 450000, completions: 1, completionKnown: 2, ended: 3,
      };
    }
    if (cmd === "personal_archive_records" && fixture.archives) return {
      rows: [{id: "evening", title: "Evening songs", source: "Playlist1.json", time: null, playedMs: null, trackCount: 1}],
      total: 1, start: null, end: null, playedMs: null,
    };
    if (cmd === "personal_archive_match" && fixture.archivePlaylist) return fixture.archivePlaylist;
    if (cmd === "personal_archive_choose" && args.provider === "linkedin" && fixture.archives) {
      return {source: "linkedin.zip", bytes: 120, fingerprint: fixture.correctArchive ? "linkedin-fingerprint" : "other-fingerprint",
        categories: ["posts", "messages", "contacts"].map(category => ({category, sensitive: category !== "posts",
          availability: "available", files: 1, bytes: 40, records: 1, start: null, end: null, formats: ["csv"]}))};
    }
    if (cmd === "personal_archive_import" && fixture.correctArchive) {
      const archive = fixture.archives.find(item => item.id === "private-fixture");
      archive.categories.posts = 1;
      archive.formats.posts = ["csv"];
      return {archive, skippedFiles: 0};
    }
    if (cmd === "personal_archive_choose") return {source: "facebook-export.zip", fingerprint: "fixture", bytes: 100,
      categories: [
        {category: "posts", availability: "empty", files: 1, records: 0, formats: ["json"]},
        {category: "saved", availability: "unsupported", files: 2, records: null, incompatibleFiles: 1, formats: ["json"]},
        {category: "media", availability: "absent", files: 0, records: null, formats: []},
      ].map(row => ({sensitive: false, start: null, end: null, bytes: row.files * 10, ...row}))};
  }, { shouldMockEvents: true });
  await import("/src/main.ts");
`;

async function load() {
  await page.goto(base);
  await page.waitForFunction(() => window.fixture?.calls.some(call => call.cmd === "local_timezone"));
  await page.locator("#url").waitFor();
}
async function inspect(url) {
  await page.locator("#url").fill(url);
  await page.locator("#load").click();
}
try {
  await page.route(/^http:\/\/nabmedia\.localhost\/(volume-track|timer-book|playing|queued|following|stems-library|stems-sample|vocals-older|vocals-newer|translation-video|dub-video)$/, async route => {
    const url = route.request().url();
    const wave = Buffer.alloc(url.endsWith("stems-sample") ? 128044 : 320044);
    wave.write("RIFF", 0);
    wave.writeUInt32LE(wave.length - 8, 4);
    wave.write("WAVEfmt ", 8);
    wave.writeUInt32LE(16, 16);
    wave.writeUInt16LE(1, 20);
    wave.writeUInt16LE(1, 22);
    wave.writeUInt32LE(8000, 24);
    wave.writeUInt32LE(16000, 28);
    wave.writeUInt16LE(2, 32);
    wave.writeUInt16LE(16, 34);
    wave.write("data", 36);
    wave.writeUInt32LE(wave.length - 44, 40);
    if (/\/(?:volume-track|timer-book|vocals-older|vocals-newer|translation-video|dub-video)$/.test(url)) {
      const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range ?? "");
      const headers = {"Access-Control-Allow-Origin": "*", "Accept-Ranges": "bytes"};
      if (range) {
        const start = Number(range[1]);
        const end = range[2] ? Math.min(Number(range[2]), wave.length - 1) : wave.length - 1;
        await route.fulfill({status: 206, contentType: "audio/wav",
          headers: {...headers, "Content-Range": `bytes ${start}-${end}/${wave.length}`}, body: wave.subarray(start, end + 1)});
      } else await route.fulfill({contentType: "audio/wav", headers, body: wave});
      return;
    }
    await route.fulfill({contentType: "audio/wav", headers: {"Access-Control-Allow-Origin": "*"}, body: wave});
  });
  await page.route(url => url.href === base || ["?thumbnail", "?home-motion", "?palette-ranking", "?quick-presets", "?arxiv", "?zenodo-copy", "?upscale", "?stems-listening", "?translation", "?dubbing", "?followed", "?references", "?audiobook", "?audiobook-gap", "?audio-tags", "?librivox-shelf", "?chapter-timer", "?volume", "?long-queue", "?remove-playing", "?stickers", "?components", "?course-notes", "?course-refresh", "?archive-playlist"].some(query => url.href === base + query), async route => {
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

  await page.goto(base + "?quick-presets");
  await inspect("https://example.org/media");
  const homePreset = page.locator("#quick-preset");
  const homeFormat = page.locator("#output-format");
  await homePreset.selectOption("separate");
  await page.waitForFunction(() => document.getElementById("quality")?.value === "1440");
  assert.match(await page.locator("#quality option:checked").innerText(), /1440p · No detectada/);
  assert.match(await page.locator("#subtitles option:checked").innerText(), /Archivos junto al vídeo · es, en/);
  await homePreset.selectOption("transcript");
  await page.getByRole("button", {name: "Descargar subtítulos", exact: true}).waitFor();
  assert.equal(await page.locator("#quality").count(), 0);
  assert.match(await page.locator("#subtitles option:checked").innerText(), /Solo subtítulos · es, en/);
  await homePreset.focus();
  await homePreset.selectOption("speech");
  await page.locator("#audio-bitrate").waitFor();
  assert.equal(await page.locator("#audio-bitrate").inputValue(), "320");
  assert.equal(await homePreset.evaluate(select => select === document.activeElement), true);
  await homePreset.selectOption("compact");
  await page.waitForFunction(() => document.getElementById("output-format")?.value === "opus");
  await homeFormat.selectOption("mp3");
  assert.equal(await page.locator("#audio-bitrate").inputValue(), "320");
  await page.locator("#download").press("Enter");
  await page.waitForFunction(() => fixture.calls.some(call => call.cmd === "queue_prepared"));
  const preparedOutput = await page.evaluate(() => fixture.calls.find(call => call.cmd === "queue_prepared").args.items[0].options.values);
  assert.equal(preparedOutput.format, "mp3");
  assert.equal(preparedOutput.audioBitrate, 320);

  for (const [fixtureName, input, hint, url] of [
    ["arxiv", "arXiv:2506.08399v1", "arXiv · 2506.08399v1", "https://arxiv.org/abs/2506.08399v1"],
    ["zenodo-copy", "DOI:10.5281/ZENODO.123", "Zenodo · 10.5281/zenodo.123", "https://doi.org/10.5281/zenodo.123"],
  ]) {
    await page.goto(base + "?" + fixtureName);
    await page.locator("#url").fill(input);
    assert.equal(await page.locator("#source-origin-value").innerText(), hint);
    assert.equal(await page.locator("#source-input-error").count(), 0);
    await page.getByRole("button", {name: "Abrir ficha", exact: true}).waitFor();
    assert.equal(await page.locator("#url").evaluate(field => field === document.activeElement), true);
    await page.locator("#url").press("Enter");
    await page.locator(".file-source-result-heading h2").waitFor();
    assert.equal(await page.evaluate(() => fixture.calls.find(call => call.cmd === "public_source_inspect").args.url), url);
    assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "inspect_media" || call.cmd === "queue_public_files")), false);
  }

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
  await page.locator('[data-action="source-clear"]').click();
  assert.equal(await page.locator("#url").inputValue(), "");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "url");
  assert.equal(await page.locator("#source-form").getAttribute("aria-busy"), "false");
  await page.locator("#url").fill("https://example.org/new.mp4");
  await page.evaluate(() => { fixture.pending = false; fixture.resolve({title: "Old video", entries: [], hasAudio: true,
    hasVideo: true, capabilities: {video: true, audio: true, images: false}}); });
  await page.locator("#download").waitFor();
  assert.equal(await page.locator("#url").inputValue(), "https://example.org/new.mp4");
  assert.equal(await page.getByText("Old video", {exact: true}).count(), 0);

  await page.goto(base + "?thumbnail");
  await page.waitForFunction(() => fixture.calls.some(call => call.cmd === "startup"));
  await page.locator('button[data-page="downloads"]').click();
  const thumb = page.locator('[data-job-thumbnail="saved"] img');
  await thumb.waitFor();
  await thumb.evaluate(image => {
    window.savedThumbnail = image;
    window.thumbnailReloads = 0;
    image.addEventListener("load", () => { window.thumbnailReloads++; });
  });
  const row = page.locator('.job-row');
  await row.locator('[data-select-job]').check();
  assert.equal(await thumb.evaluate(image => image === window.savedThumbnail), true);
  await page.locator("#job-search").fill("clip");
  assert.equal(await thumb.evaluate(image => image === window.savedThumbnail), true);
  await page.evaluate(async () => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    await emit("job-update", { ...fixture.state.jobs[0], title: "Updated clip", updatedAt: 2 });
  });
  await row.getByText("Updated clip", {exact: true}).waitFor();
  assert.equal(await thumb.evaluate(image => image === window.savedThumbnail), true);
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "thumbnail").length), 1);
  assert.equal(await page.evaluate(() => window.thumbnailReloads), 0);

  await page.evaluate(async () => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    await emit("job-update", {...fixture.state.jobs[0], updatedAt: 2, state: "processing",
      progress: {phase: "waiting-for-processing", percent: null}});
  });
  await row.getByText("En espera de procesamiento", {exact: true}).waitFor();
  assert.equal(await row.getByRole("progressbar").count(), 0);
  assert.equal(await row.getByRole("button", {name: "Cancelar", exact: true}).isEnabled(), true);
  await row.locator('[data-action="inspect-job"]').press("Enter");
  const jobDetails = page.locator(".inspector-body");
  await jobDetails.getByText("En espera de procesamiento", {exact: true}).waitFor();
  for (const [phase, label] of [["merging", "Uniendo pistas"], ["extracting-audio", "Extrayendo audio"], ["remuxing", "Cambiando contenedor"]]) {
    await page.evaluate(async phase => {
      const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
      await emit("job-update", {...fixture.state.jobs[0], updatedAt: 2, state: "processing", progress: {phase, percent: null}});
    }, phase);
    await row.getByText(label, {exact: true}).waitFor();
    await jobDetails.getByText(label, {exact: true}).waitFor();
    for (const container of [row, jobDetails]) {
      assert.equal(await container.getByRole("progressbar", {name: new RegExp(label)}).getAttribute("aria-valuenow"), null);
    }
  }
  const conversionBar = row.getByRole("progressbar", {name: /Conversión/});
  for (const percent of [null, 42]) {
    await page.evaluate(async percent => {
      const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
      await emit("job-update", {...fixture.state.jobs[0], updatedAt: 2, state: "processing",
        progress: {phase: "converting", percent}});
    }, percent);
    await jobDetails.getByText("Convirtiendo", {exact: true}).waitFor();
    await page.waitForFunction(value => document.querySelector(".job-row [role=progressbar]")?.getAttribute("aria-valuenow") === value,
      percent === null ? null : "42.0");
    assert.equal(await conversionBar.count(), 1);
    const inspectorBar = jobDetails.getByRole("progressbar", {name: /Conversión/});
    await inspectorBar.waitFor();
    await inspectorBar.evaluate((bar, value) => {
      if (bar.getAttribute("aria-valuenow") !== value) throw new Error("Inspector conversion progress differs from the row.");
    }, percent === null ? null : "42.0");
  }
  await jobDetails.getByRole("button", {name: "Cerrar detalles", exact: true}).press("Enter");
  for (const percent of [60, null]) {
    await page.evaluate(async percent => {
      const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
      await emit("job-update", {...fixture.state.jobs[0], updatedAt: 2, state: "processing",
        progress: {phase: "processing", percent}});
    }, percent);
    await row.getByText("Procesando", {exact: true}).waitFor();
    const processingBar = row.getByRole("progressbar", {name: /Procesamiento/});
    if (percent === null) await processingBar.waitFor({state: "detached"});
    else {
      assert.equal(await processingBar.getAttribute("aria-valuenow"), "60.0");
      assert.match(await row.locator(".job-metrics strong").innerText(), /^60\.0%$/);
    }
  }

  const wideViewport = page.viewportSize();
  await row.locator("[data-select-job]").uncheck();
  await page.locator("#job-search").fill("");
  await page.setViewportSize({width: 900, height: 620});
  await row.locator('[data-action="inspect-job"]').press("Enter");
  const compactDetails = page.locator("#detail-dialog[open]");
  await compactDetails.waitFor();
  for (const percent of [25, 65]) {
    await page.evaluate(async percent => {
      const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
      await emit("job-update", {...fixture.state.jobs[0], updatedAt: 2, state: "processing",
        title: "Colección de audio", source: {kind: "portableImport", planId: "fixture"}, provider: "nabnab",
        outputs: [], attempt: 1, createdAt: Date.UTC(2026, 10, 30, 8, 0),
        progress: {phase: "processing", percent}});
    }, percent);
    await compactDetails.locator(`[role="progressbar"][aria-valuenow="${percent.toFixed(1)}"]`).waitFor();
    assert.equal(await compactDetails.locator(".job-inspector-status strong").innerText(), `${percent.toFixed(1)}%`);
  }
  if (process.env.NABNAB_DOWNLOAD_INSPECTOR_CAPTURE) {
    await page.screenshot({path: process.env.NABNAB_DOWNLOAD_INSPECTOR_CAPTURE, animations: "disabled"});
  }
  await compactDetails.getByRole("button", {name: "Cerrar detalles", exact: true}).press("Enter");
  await page.setViewportSize(wideViewport);
  await row.locator("[data-select-job]").check();

  await page.locator("#job-search").fill("");
  for (const downloaded of [4096, null]) {
    await page.evaluate(async downloaded => {
      const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
      await emit("job-update", {
        ...fixture.state.jobs[0], title: "Interrupted copy", provider: "Personal server", runId: 1,
        updatedAt: downloaded ? 3 : 4, state: "error", error: { code: "webdav_interrupted" },
        source: { kind: "personalFile", selection: { path: ["fixture.csv"], stamp: { size: 8192, etag: '"stable"' } } },
        progress: downloaded ? { downloaded, total: 8192, phase: "downloading" } : null,
      });
    }, downloaded);
    await row.getByRole("button", { name: downloaded ? "Reanudar" : "Reintentar", exact: true }).waitFor();
    assert.equal(await row.getByRole("button", { name: "Descartar parcial", exact: true }).count(), downloaded ? 1 : 0);
    assert.match(await row.locator(".row-error").innerText(), downloaded ? /guardados/ : /No hay un parcial reanudable/);
  }
  const record = "https://zenodo.org/records/123";
  await page.evaluate(async record => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    const job = {
      ...fixture.state.jobs[0], title: "Large dataset", provider: "Zenodo", updatedAt: 5,
      source: {kind: "publicFile", selection: {sourceUrl: record, assetId: "large", filename: "large.csv"}},
      state: "error", error: {code: "disk_full", technical: "8000 bytes needed, 2000 bytes available."},
      progress: {phase: "direct-partial", downloaded: 4096},
    };
    fixture.state.jobs[0] = job;
    await emit("job-update", job);
  }, record);
  await row.getByText(/Falta espacio en la carpeta de descargas/).waitFor();
  await row.getByText(/4 KB en el parcial/).waitFor();
  assert.equal(await row.getByRole("button", {name: "Reintentar", exact: true}).isEnabled(), true);
  await row.locator('[data-action="inspect-job"]').press("Enter");
  await jobDetails.getByText("Diagnóstico técnico", {exact: true}).press("Enter");
  await jobDetails.getByText("8000 bytes needed, 2000 bytes available.", {exact: true}).waitFor();
  await jobDetails.getByText("Parcial en disco", {exact: true}).waitFor();
  const discard = jobDetails.getByRole("button", {name: "Descartar parcial", exact: true});
  await discard.press("Enter");
  await discard.waitFor({state: "hidden"});
  const retry = jobDetails.getByRole("button", {name: "Reintentar", exact: true});
  assert.equal(await retry.evaluate(button => button === document.activeElement), true);
  assert.equal(await row.getByText(/4 KB en el parcial/).count(), 0);
  await jobDetails.getByRole("button", {name: "Cerrar detalles", exact: true}).press("Enter");
  const pause = row.getByRole("button", {name: "Pausar", exact: true});
  for (const source of [
    {kind: "advancedFile", url: "https://example.org/sample.zip"},
    {kind: "download", format: "mp4", url: "https://example.org/sample.mp4"},
    {kind: "publicFile", selection: {sourceUrl: record, assetId: "large", filename: "large.csv"}},
  ]) {
    for (const phase of ["downloading", "downloading-resumable"]) {
      const title = `${source.kind} ${phase}`;
      await page.evaluate(async update => {
        const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
        await emit("job-update", {
          ...fixture.state.jobs[0], ...update, state: "downloading", updatedAt: 5, error: null,
        });
      }, {source, title, progress: {phase, downloaded: 1024}});
      await row.getByText(title, {exact: true}).waitFor();
      assert.equal(await pause.count(), phase === "downloading-resumable" ? 1 : 0);
    }
  }
  await page.evaluate(async record => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    await emit("job-update", {
      ...fixture.state.jobs[0], title: "Changed dataset", provider: "Zenodo", updatedAt: 6,
      source: { kind: "publicFile", selection: { sourceUrl: record, assetId: "large", filename: "large.csv" } },
      state: "error", error: { code: "public_file_changed", retryable: false },
    });
  }, record);
  const reviewSource = row.getByRole("button", { name: "Revisar origen" });
  await reviewSource.waitFor();
  assert.equal(await row.locator('[data-action="retry-job"]').count(), 0);
  assert.equal(await page.getByRole("button", { name: "Reintentar errores" }).isEnabled(), false);
  await reviewSource.press("Enter");
  const recordHeading = page.getByRole("heading", { name: "Dataset fixture" });
  await recordHeading.waitFor();
  await page.waitForFunction(() => document.activeElement?.textContent === "Dataset fixture");
  const reviewed = await page.evaluate(() => fixture.calls.filter(call => call.cmd === "public_source_inspect"));
  assert.equal(reviewed.at(-1).args.url, record);
  assert.equal(await page.locator("[data-file-source-select]:checked").count(), 0);

  await page.goto(base + "?thumbnail");
  await page.locator('button[data-page="downloads"]').click();
  const transferRate = page.locator(".queue-download-speed");
  const updateTransfer = (id, state, speed, phase = "downloading", updatedAt = 1, bytes = {}) => page.evaluate(async update => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    await emit("job-update", {...fixture.state.jobs[0], ...update,
      source: {kind: "download", format: "mp4", url: "https://example.org/sample.mp4"}});
  }, {id, title: id, state, updatedAt, progress: {speed, phase, ...bytes}});
  const oldViewport = page.viewportSize();
  await page.setViewportSize({width: 900, height: 620});
  await updateTransfer("Primary transfer", "downloading", 8 * 1024 ** 2, "downloading", 1,
    {downloaded: 12 * 1024 ** 2, total: 32 * 1024 ** 2, percent: 37.5});
  await updateTransfer("Secondary transfer", "downloading", null, "downloading", 1, {downloaded: 3 * 1024 ** 2});
  await updateTransfer("Upload only", "downloading", 100 * 1024 ** 2, "seeding");
  await updateTransfer("Paused transfer", "paused", 100 * 1024 ** 2);
  await transferRate.getByText("8.0 MB/s", {exact: true}).waitFor();
  assert.match(await transferRate.innerText(), /Velocidad medida/);
  const primaryMetrics = page.locator(".job-row").filter({hasText: "Primary transfer"}).locator(".job-metrics");
  await primaryMetrics.getByText("12.0 MB / 32.0 MB", {exact: true}).waitFor();
  await primaryMetrics.getByText("8.0 MB/s", {exact: true}).waitFor();
  const secondaryMetrics = page.locator(".job-row").filter({hasText: "Secondary transfer"}).locator(".job-metrics");
  await secondaryMetrics.getByText("3.0 MB recibidos", {exact: true}).waitFor();
  assert.equal(await page.locator("#main").evaluate(main => main.scrollWidth <= main.clientWidth + 1), true);
  await updateTransfer("Secondary transfer", "downloading", 4 * 1024 ** 2, "downloading", 2);
  await transferRate.getByText("12.0 MB/s", {exact: true}).waitFor();
  assert.match(await transferRate.innerText(), /Velocidad total/);
  await page.locator('#job-search').fill("Primary");
  await transferRate.getByText("8.0 MB/s", {exact: true}).waitFor();
  await page.locator('[data-action="job-filter"][data-filter="activity"]').click();
  await transferRate.getByText("8.0 MB/s", {exact: true}).waitFor();
  await updateTransfer("Primary transfer", "paused", 8 * 1024 ** 2, "downloading", 3);
  await transferRate.waitFor({state: "hidden"});
  await page.setViewportSize(oldViewport);

  await page.goto(base + "?thumbnail");
  await page.locator('button[data-page="downloads"]').click();
  await page.evaluate(async () => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    const job = {...fixture.state.jobs[0], title: "Scheduled download", provider: "HTTP", state: "pending",
      runId: 0, attempt: 0, createdAt: Date.UTC(2026, 10, 29), updatedAt: 2};
    fixture.state.jobs[0] = job;
    await emit("job-update", job);
  });
  await page.locator('[data-action="inspect-job"][data-id="saved"]').press("Enter");
  const chooseJobFolder = page.getByRole("button", {name: "Cambiar carpeta", exact: true});
  const startFolder = await page.evaluate(() => fixture.state.settings.folder);
  await chooseJobFolder.press("Enter");
  await page.waitForFunction(() => fixture.calls.some(call => call.cmd === "choose_job_folder" && call.args.id === "saved"));
  await jobDetails.getByText(startFolder, {exact: true}).waitFor();
  await page.evaluate(() => { fixture.jobFolderSelection = "D:/Archive/Field recordings"; });
  await chooseJobFolder.press("Enter");
  await jobDetails.getByText("D:/Archive/Field recordings", {exact: true}).waitFor();
  assert.equal(await chooseJobFolder.evaluate(button => button === document.activeElement), true);
  assert.equal(await page.evaluate(() => fixture.state.settings.folder), startFolder);
  await page.evaluate(async () => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    await emit("job-update", {...fixture.state.jobs[0], state: "paused", runId: 1, updatedAt: 4});
  });
  await chooseJobFolder.waitFor({state: "hidden"});

  await load();
  await page.setViewportSize({ width: 900, height: 620 });
  await page.evaluate(() => { fixture.paginateZenodo = true; });
  await page.locator('button[data-page="platforms"]').click();
  await page.locator('[data-action="open-fileSources"][data-id="zenodo"]').click();
  await page.locator("#file-source-url").fill("https://zenodo.org/records/123");
  await page.locator('#file-source-form button[type="submit"]').click();
  const summary = page.locator(".file-source-selection-title");
  const files = page.locator("[data-file-source-select]");
  const file = id => page.locator(`[data-file-source-select="${id}"]`);
  await file("small").check();
  assert.match(await summary.innerText(), /100 B/);
  assert.equal(await page.getByRole("button", {name: "Añadir a Descargas", exact: true}).isEnabled(), true);
  await file("small").uncheck();
  await page.getByRole("button", {name: "Cargar más", exact: true}).click();
  await file("large").check();
  await page.getByRole("button", {name: "Revisar descarga", exact: true}).press("Enter");
  assert.equal(await page.getByRole("button", {name: "Solo seleccionados"}).getAttribute("aria-pressed"), "true");
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "queue_public_files").length), 0);
  await page.getByRole("button", {name: "Solo seleccionados"}).press("Enter");
  await file("unknown").check();
  await file("small").check();
  await page.locator("#file-source-query").fill("large");
  assert.equal(await files.count(), 1);
  assert.match(await summary.innerText(), /1\.50 GiB \+ 1 archivo sin tamaño publicado/);
  await page.getByRole("button", {name: "Revisar descarga", exact: true}).press("Enter");
  assert.equal(await files.count(), 3);
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "queue_public_files").length), 0);
  assert.equal(await page.locator(".file-sources").evaluate(element => element.scrollWidth > element.clientWidth + 1), false);
  if (process.env.NABNAB_ZENODO_REVIEW_CAPTURE) {
    await summary.scrollIntoViewIfNeeded();
    await page.screenshot({ path: process.env.NABNAB_ZENODO_REVIEW_CAPTURE });
  }
  await page.evaluate(() => { fixture.staleZenodo = true; });
  await page.getByRole("button", {name: "Confirmar descarga", exact: true}).press("Enter");
  const queued = await page.evaluate(() => fixture.calls.filter(call => call.cmd === "queue_public_files"));
  assert.equal(queued.length, 1);
  assert.deepEqual(queued[0].args.assetIds, ["large", "unknown", "small"]);
  assert.deepEqual(queued[0].args.reviewedFiles, {
    large: { filename: "large.csv", size: 1610612736, version: "v1", checksum: "md5:d41d8cd98f00b204e9800998ecf8427e" },
    unknown: { filename: "unknown.csv", size: null, version: "v1", checksum: null },
    small: { filename: "small.csv", size: 100, version: "v1", checksum: "md5:" + "1".repeat(32) },
  });
  assert.match(await page.locator(".file-source-selection").getByRole("alert").innerText(), /Actualiza la lista/);
  const refreshFiles = page.getByRole("button", {name: "Actualizar archivos", exact: true});
  assert.equal(await refreshFiles.evaluate(button => document.activeElement === button), true);
  await page.evaluate(() => { fixture.zenodoRefreshFails = true; });
  await page.keyboard.press("Enter");
  await page.getByText("Zenodo is temporarily unavailable.", {exact: true}).waitFor();
  assert.equal(await refreshFiles.evaluate(button => document.activeElement === button), true);
  assert.equal(await page.locator("[data-file-source-select]:checked").count(), 3);
  await page.evaluate(() => { fixture.zenodoRefreshFails = false; fixture.changedZenodoChecksum = true; });
  await refreshFiles.press("Enter");
  await page.getByRole("status").getByText("Selección actualizada · 1 de 3 marcas conservadas", {exact: true}).waitFor();
  await page.waitForFunction(() => document.activeElement?.id === "zenodo-refreshed-selection");
  await page.getByText("Ver marcas retiradas", {exact: true}).press("Enter");
  const removedMarks = page.locator("#zenodo-removed-marks li");
  await removedMarks.filter({hasText: "small.csv"}).getByText("Cambiaron los datos del archivo", {exact: true}).waitFor();
  await removedMarks.filter({hasText: "unknown.csv"}).getByText("Sin checksum para comprobar la coincidencia", {exact: true}).waitFor();
  await file("large").waitFor();
  assert.equal(await file("large").isChecked(), true);
  assert.equal(await file("small").isChecked(), false);
  assert.equal(await file("unknown").isChecked(), false);
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "public_source_inspect").at(-1)?.args.reviewedIds),
    ["large", "unknown", "small"]);
  assert.equal(await page.getByRole("button", {name: "Revisar descarga", exact: true}).isEnabled(), true);
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "queue_public_files").length), 1);
  await page.evaluate(() => { fixture.staleZenodo = false; fixture.acceptDataset = true; });
  await file("small").check();
  await page.getByRole("button", {name: "Revisar descarga", exact: true}).press("Enter");
  await page.getByRole("button", {name: "Confirmar descarga", exact: true}).press("Enter");
  const result = page.getByRole("region", {name: "1 archivo añadido a Descargas"});
  await result.getByText("De 2 seleccionados · C:/Downloads").waitFor();
  assert.equal(await result.getByRole("heading").evaluate(heading => heading === document.activeElement), true);
  const queuedDataset = result.getByRole("button", {name: "Ver en Descargas · large.csv"});
  assert.equal(await queuedDataset.getAttribute("data-id"), "queued-dataset");
  await queuedDataset.press("Enter");
  await page.locator("#detail-dialog").getByRole("heading", {name: "large.csv", exact: true}).waitFor();

  for (const viewport of [{ width: 900, height: 620 }, wideViewport]) {
    await load();
    await page.setViewportSize(viewport);
    await page.evaluate(() => { fixture.zenodoNavigation = true; });
    await inspect("https://zenodo.org/communities/example");
    const filterRecords = page.locator("#file-source-query");
    await filterRecords.fill("rainfall");
    await page.getByRole("button", {name: "Cargar más", exact: true}).press("Enter");
    const record = page.getByRole("button", {name: "Rainfall observations", exact: true});
    await record.press("Enter");
    const versionHistory = page.getByRole("button", {name: "Historial de versiones", exact: true});
    const latestFile = page.locator('[data-file-source-select="123:csv"]');
    await latestFile.check();
    await page.locator("#file-source-copy-filter").selectOption("missing");
    await filterRecords.fill("csv");
    await versionHistory.press("Enter");
    await page.getByRole("heading", {name: "Rainfall versions", exact: true}).waitFor();
    await filterRecords.fill("v1");
    const older = page.getByRole("button", {name: "Rainfall · v1", exact: true});
    await older.press("Enter");
    const olderFile = page.locator('[data-file-source-select="122:csv"]');
    assert.equal(await olderFile.isChecked(), false);
    assert.equal(await versionHistory.count(), 0);
    await page.getByRole("button", {name: "Volver a versiones", exact: true}).press("Enter");
    assert.equal(await filterRecords.inputValue(), "v1");
    assert.equal(await older.evaluate(button => button === document.activeElement), true);
    await page.getByRole("button", {name: "Volver al registro", exact: true}).press("Enter");
    assert.equal(await latestFile.isChecked(), true);
    assert.equal(await filterRecords.inputValue(), "csv");
    assert.equal(await page.locator("#file-source-copy-filter").inputValue(), "missing");
    assert.equal(await versionHistory.evaluate(button => button === document.activeElement), true);
    await page.getByRole("button", {name: "Volver a la comunidad", exact: true}).press("Enter");
    assert.equal(await filterRecords.inputValue(), "rainfall");
    assert.equal(await record.evaluate(button => button === document.activeElement), true);
    const requests = await page.evaluate(() => fixture.calls.filter(call => call.cmd.startsWith("queue_")).length);
    assert.equal(requests, 0);
  }
  await page.setViewportSize({ width: 900, height: 620 });
  await page.goto(base + "?upscale");
  await page.locator('button[data-page="tools"]').click();
  await page.locator('.tool-catalog [data-action="tool-catalog-group"][data-id="image"]').click();
  await page.locator('.tool-catalog [data-action="tool-module"][data-id="upscale"]').click();
  await page.getByRole("button", { name: "Elegir imágenes", exact: true }).click();
  await page.locator('#upscale-picker .tool-poster[data-thumbnail-id="image"] img').waitFor();
  await page.getByRole("checkbox", { name: "fixture.png", exact: true }).check();
  await page.getByRole("button", { name: "Cerrar lista", exact: true }).click();
  await page.locator('.upscale-inputs .tool-current .tool-poster[data-thumbnail-id="image"] img').waitFor();
  await page.getByRole("button", { name: "Generar muestra", exact: true }).click();
  const zoom = page.getByRole("button", { name: "Ampliar ambas 2×", exact: true });
  await zoom.press("Enter");
  assert.equal(await zoom.getAttribute("aria-pressed"), "true");
  const original = page.getByRole("region", { name: "Original · bicúbico", exact: true });
  const center = await original.evaluate(frame => ({ x: frame.scrollLeft, y: frame.scrollTop }));
  assert.ok(center.x > 0 && center.y > 0);
  await original.press("ArrowRight");
  await page.waitForFunction(x => {
    const before = document.getElementById("upscale-before");
    const after = document.getElementById("upscale-after");
    return before.scrollLeft > x && before.scrollLeft === after.scrollLeft;
  }, center.x);
  await page.locator("#upscale-after").press("ArrowDown");
  await page.waitForFunction(y => {
    const before = document.getElementById("upscale-before");
    const after = document.getElementById("upscale-after");
    return after.scrollTop > y && after.scrollTop === before.scrollTop;
  }, center.y);
  await original.scrollIntoViewIfNeeded();
  const panBox = await original.boundingBox();
  assert.ok(panBox);
  const beforeDrag = await original.evaluate(frame => ({ x: frame.scrollLeft, y: frame.scrollTop }));
  await page.mouse.move(panBox.x + panBox.width / 2, panBox.y + panBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(panBox.x + panBox.width / 2 + 32, panBox.y + panBox.height / 2 + 28);
  await page.mouse.up();
  await page.waitForFunction(({ x, y }) => {
    const before = document.getElementById("upscale-before");
    const after = document.getElementById("upscale-after");
    return before.scrollLeft < x && before.scrollTop < y
      && before.scrollLeft === after.scrollLeft && before.scrollTop === after.scrollTop
      && before.dataset.comparisonPan === "";
  }, beforeDrag);
  await page.getByRole("button", { name: "Deslizador", exact: true }).press("Enter");
  const wipe = page.locator(".upscale-wipe-frame");
  const split = page.locator("#upscale-split");
  await wipe.scrollIntoViewIfNeeded();
  const box = await wipe.boundingBox();
  assert.ok(box);
  const midY = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, midY);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, midY, { steps: 5 });
  await page.mouse.up();
  assert.equal(await split.inputValue(), "75");
  assert.equal(await split.getAttribute("aria-valuetext"), "75% de original");
  assert.equal(await split.evaluate(slider => slider === document.activeElement), true);
  await page.keyboard.press("Home");
  assert.equal(await split.inputValue(), "0");
  assert.equal(await wipe.evaluate(frame => frame.parentElement.style.getPropertyValue("--split")), "0%");
  await page.keyboard.press("End");
  assert.equal(await split.inputValue(), "100");
  assert.equal(await wipe.evaluate(frame => frame.parentElement.style.getPropertyValue("--split")), "100%");
  await page.getByRole("button", { name: "Lado a lado", exact: true }).press("Enter");
  assert.ok(await original.evaluate(frame => frame.scrollTop > 0 && frame.scrollWidth > frame.clientWidth));
  assert.equal(await page.locator(".upscale-pair").evaluate(element => element.scrollWidth > element.clientWidth + 1), false);

  const checkExpiredImagePreview = async (label, preview, command) => {
    const exportButton = page.getByRole("button", {name: label, exact: true});
    const generatePreview = page.getByRole("button", {name: "Generar muestra", exact: true});
    await page.evaluate(() => { fixture.imageQueueExpired = true; });
    await exportButton.press("Enter");
    await page.getByRole("alert").filter({hasText: "La muestra ha caducado o ya no coincide."}).waitFor();
    assert.equal(await preview.count(), 0);
    assert.equal(await exportButton.isDisabled(), true);
    assert.equal(await generatePreview.evaluate(button => button === document.activeElement), true);
    await generatePreview.press("Enter");
    await preview.waitFor();
    await exportButton.press("Enter");
    await preview.waitFor({state: "detached"});
    const approvals = await page.evaluate(name => fixture.calls.filter(call => call.cmd === name).map(call => call.args.previewId), command);
    assert.equal(approvals.length, 2);
    assert.ok(approvals[0] > 0 && approvals[1] > approvals[0]);
  };
  await page.evaluate(() => { fixture.upscalePending = true; });
  await checkExpiredImagePreview("Ampliar en la cola", page.locator("#upscale-before"), "queue_upscale");
  const imageExport = page.getByRole("region", {name: "Última exportación"});
  await imageExport.getByRole("status").getByText("Pendiente").waitFor();
  await imageExport.getByRole("button", {name: /^Ver en Descargas ·/}).waitFor();
  await page.evaluate(async () => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    const job = fixture.upscaleResult;
    await emit("job-update", {...job, updatedAt: job.updatedAt + 1});
  });
  await imageExport.getByRole("button", {name: /Eliminar fondo · fixture.upscaled.png/}).waitFor();
  const cropSlider = page.locator("#upscale-x");
  const cropHandle = await cropSlider.elementHandle();
  await cropSlider.press("Home");
  await cropSlider.press("ArrowRight");
  assert.equal(await cropHandle.evaluate(slider => slider === document.activeElement && slider.value === "1"), true);
  assert.equal(await cropSlider.getAttribute("aria-valuetext"), "1%");
  assert.match(await page.locator(".upscale-crop-coordinates").innerText(), /x=1,/);
  assert.equal(await page.locator("#upscale-before").count(), 0);
  assert.equal(await page.getByRole("button", {name: "Ampliar en la cola", exact: true}).isDisabled(), true);
  await page.getByRole("button", {name: "Generar muestra", exact: true}).click();
  await page.locator("#upscale-before").waitFor();
  assert.deepEqual(await page.evaluate(() => fixture.calls.findLast(call => call.cmd === "upscale_preview").args.anchor), {x: 1, y: 50});
  await page.setViewportSize({ width: 1180, height: 780 });
  await page.locator("#local-tool-background").click();
  await page.getByRole("button", { name: "Elegir imagen", exact: true }).click();
  await page.getByRole("radio", { name: "fixture.png", exact: true }).click();
  await page.getByRole("button", { name: "Generar muestra", exact: true }).click();
  await page.getByRole("button", { name: "Ampliar muestra 2×", exact: true }).press("Enter");
  const mask = page.locator("#background-mask");
  const previousTop = await mask.evaluate(frame => frame.scrollTop);
  await mask.press("ArrowUp");
  await page.waitForFunction(previousTop => {
    const mask = document.getElementById("background-mask");
    return mask.scrollTop < previousTop && mask.scrollTop === document.getElementById("background-result").scrollTop;
  }, previousTop);
  await checkExpiredImagePreview("Exportar en la cola", mask, "queue_background");
  const edgeSlider = page.locator("#background-edge");
  await edgeSlider.evaluate(slider => {
    slider.focus();
    slider.value = "3";
    slider.dispatchEvent(new Event("input", {bubbles: true}));
  });
  assert.equal(await page.locator('output[for="background-edge"]').innerText(), "+3 px");
  assert.equal(await edgeSlider.getAttribute("aria-valuetext"), "3 px");
  assert.equal(await page.getByRole("button", {name: "Exportar en la cola", exact: true}).isDisabled(), true);
  assert.equal(await mask.count(), 0);
  const edgeHandle = await edgeSlider.elementHandle();
  await edgeSlider.press("ArrowRight");
  assert.equal(await edgeHandle.evaluate(slider => slider === document.activeElement && slider.value === "4"), true);
  await page.locator("#background-softness").press("ArrowRight");
  assert.equal(await page.locator('output[for="background-softness"]').innerText(), "2");
  await page.getByRole("button", { name: "Generar muestra", exact: true }).click();
  await mask.waitFor();
  const adjustedBackground = await page.evaluate(() => fixture.calls.findLast(call => call.cmd === "background_preview").args.options);
  assert.equal(adjustedBackground.edge, 4);
  assert.equal(adjustedBackground.softness, 2);
  await page.evaluate(() => { fixture.imagePreviews = []; });
  await page.locator("#local-tool-upscale").click();
  assert.equal(await page.locator("#upscale-before").count(), 0);
  await page.getByRole("button", { name: "Generar muestra", exact: true }).click();
  await page.waitForFunction(() => fixture.imagePreviews.length === 1);
  await page.locator("#local-tool-background").click();
  assert.equal(await mask.count(), 0);
  await page.getByRole("button", { name: "Generar muestra", exact: true }).click();
  await page.waitForFunction(() => fixture.imagePreviews.length === 2);
  await page.evaluate(() => fixture.imagePreviews[0].finish());
  await page.getByRole("button", { name: "Cancelar muestra", exact: true }).click();
  await page.evaluate(() => fixture.imagePreviews[1].finish());
  const cancelledImages = await page.evaluate(() => fixture.imagePreviews.map(({args}) =>
    fixture.calls.filter(call => call.cmd === "cancel_file_source_inspection" && call.args.requestId === args.requestId).length));
  assert.deepEqual(cancelledImages, [1, 1]);
  assert.equal(await page.getByRole("button", {name: "Exportar en la cola", exact: true}).isDisabled(), true);
  assert.equal(await page.getByRole("button", {name: "Generar muestra", exact: true}).isEnabled(), true);
  const cutoutShortcut = page.getByRole("button", {name: "Eliminar fondo · fixture.upscaled.png"});
  const cutoutSource = page.locator(".background-source");
  await page.setViewportSize({width: 900, height: 620});
  await page.locator("#local-tool-upscale").click();
  await cutoutShortcut.press("Enter");
  await cutoutSource.getByText("fixture.upscaled.png", {exact: true}).waitFor();
  assert.equal(await page.getByRole("heading", {name: "Eliminar fondo", exact: true})
    .evaluate(heading => heading === document.activeElement), true);
  assert.equal(await page.getByRole("button", {name: "Exportar en la cola", exact: true}).isDisabled(), true);
  await page.locator('button[data-page="downloads"]').click();
  await page.locator('[data-action="inspect-job"][data-id="saved-upscale"]').press("Enter");
  await cutoutShortcut.press("Enter");
  await cutoutSource.getByText("fixture.upscaled.png", {exact: true}).waitFor();
  await page.evaluate(() => { delete fixture.imagePreviews; });
  await page.getByRole("button", {name: "Generar muestra", exact: true}).press("Enter");
  await mask.waitFor();
  assert.equal(await page.evaluate(() => fixture.calls.findLast(call => call.cmd === "background_preview").args.libraryId), "upscale-output");
  await page.setViewportSize({width: 1180, height: 780});
  await page.getByRole("button", { name: "Ver categorías", exact: true }).click();
  await page.locator('.tool-catalog [data-action="tool-catalog-group"][data-id="audio"]').click();
  await page.locator('.tool-catalog [data-action="tool-module"][data-id="stems"]').click();
  await page.locator("#stems-picker-toggle").click();
  await page.locator('[data-action="stems-source"][data-id="audio"]').click();
  const generate = page.getByRole("button", { name: "Generar muestra", exact: true });
  await generate.click();
  await page.waitForFunction(() => fixture.pendingSamples.length === 3);
  await page.getByRole("button", { name: "Cancelar muestra", exact: true }).press("Enter");
  assert.equal(await generate.isEnabled(), true);
  assert.equal(await generate.evaluate(button => button === document.activeElement), true);
  await page.evaluate(() => {
    for (const reject of fixture.pendingSamples.splice(0)) reject("The prepared sample was released.");
  });
  const calls = await page.evaluate(() => fixture.calls);
  const previewId = calls.find(call => call.cmd === "stems_preview").args.requestId;
  assert.ok(calls.some(call => call.cmd === "stems_release" && call.args.previewId === previewId));
  assert.ok(calls.some(call => call.cmd === "cancel_file_source_inspection" && call.args.requestId === previewId));
  assert.equal(await page.locator(".stems-lane, .stems-tool [role=alert]").count(), 0);
  assert.ok(!calls.some(call => call.cmd === "job_action"));

  await page.goto(base + "?translation");
  assert.equal(await page.evaluate(() => performance.getEntriesByType("resource")
    .some(entry => new URL(entry.name).pathname.endsWith("/translation-ui.ts"))), false);
  await page.locator('button[data-page="library"]').click();
  await page.locator('.media-open[data-id="subtitles"]').click();
  await page.locator('[data-action="library-inspector-tab"][data-tab="subtitles"]').click();
  await page.locator('[data-action="translation-from-library"]').click();
  await page.locator('#translation-source option[value="subtitles/source"]:checked').waitFor({state: "attached"});
  const savedTrackDrafts = page.locator('optgroup[label="De esta pista"] option');
  await savedTrackDrafts.waitFor({state: "attached"});
  assert.deepEqual(await savedTrackDrafts.allTextContents(), ["Draft fixture"]);
  assert.deepEqual(await page.locator('optgroup[label="De otras pistas"] option').allTextContents(), ["Alternate draft"]);
  await page.locator("#translation-draft").selectOption("draft");
  const cue = page.getByRole("textbox", { name: "Traducción del segmento 1", exact: true });
  await cue.waitFor();
  assert.equal(await cue.inputValue(), "Texto previo");
  await page.locator('button[data-page="library"]').click();
  await page.locator('.media-open[data-id="subtitles"]').click();
  await page.locator('[data-action="library-inspector-tab"][data-tab="subtitles"]').click();
  await page.locator("#local-subtitle-track").selectOption("alternate");
  await page.locator('[data-action="translation-from-library"]').click();
  await page.locator('#translation-source option[value="subtitles/alternate"]:checked').waitFor({state: "attached"});
  assert.deepEqual(await savedTrackDrafts.allTextContents(), ["Alternate draft"]);
  assert.equal(await cue.count(), 0);

  await page.goto(base + "?translation");
  await page.locator('button[data-page="downloads"]').click();
  await page.locator('[data-action="translation-open-draft"][data-id="draft"]').click();
  await cue.waitFor();
  await page.getByRole("button", { name: "Retirar borrador", exact: true }).press("Enter");
  const remove = page.getByRole("button", { name: "Eliminar borrador", exact: true });
  await remove.waitFor();
  await cue.fill("Texto corregido");
  const review = page.getByRole("button", {name: "Ver segmento 1 en vídeo"});
  await review.press("Enter");
  const stage = page.locator("#playback-stage");
  await stage.waitFor();
  await page.waitForFunction(() => {
    const video = document.getElementById("audio-engine");
    return video.dataset.localPlayer === "translation-video" && video.paused && Math.abs(video.currentTime - 12.25) < 0.1;
  });
  await stage.locator('[data-stage-action="back"]').press("Enter");
  await stage.waitFor({state: "hidden"});
  assert.equal(await cue.inputValue(), "Texto corregido");
  assert.equal(await review.evaluate(button => button === document.activeElement), true);
  assert.ok(!(await page.evaluate(() => fixture.calls)).some(call => call.cmd === "library_playback" && call.args.id === "translation-video"));
  assert.equal(await remove.isEnabled(), false);
  assert.equal(await page.locator("#translation-confirm-remove").isEnabled(), false);
  assert.equal(await page.locator("#translation-export-button").isEnabled(), false);
  assert.equal(await page.locator("#translation-edit-status").innerText(), "1 segmento con cambios sin guardar");
  await page.getByRole("button", { name: "Guardar edición", exact: true }).press("Enter");
  await page.locator("#translation-export-button").waitFor();
  assert.equal(await cue.inputValue(), "Texto corregido");
  assert.equal(await remove.count(), 0);
  assert.equal(await page.locator(".translation-time time").innerText(), "00:00:12.250 – 00:00:15.750");
  const exportButton = page.locator("#translation-export-button");
  await exportButton.press("Enter");
  const exportForm = page.locator("#translation-export");
  await exportForm.getByRole("status").filter({hasText: "Pendiente"}).waitFor();
  assert.equal(await exportButton.isDisabled(), true);
  const exportJob = exportForm.getByRole("button", {name: "Ver en Descargas"});
  assert.equal(await exportJob.evaluate(button => button === document.activeElement), true);
  await page.locator("#translation-format").selectOption("srt");
  assert.equal(await exportButton.isEnabled(), true);
  await page.locator("#translation-format").selectOption("vtt");
  await cue.fill("Edición temporal");
  await cue.fill("Texto corregido");
  assert.equal(await exportButton.isDisabled(), true);
  const editCalls = await page.evaluate(() => fixture.calls);
  assert.deepEqual(editCalls.find(call => call.cmd === "translation_edit").args.edits, [{index: 0, text: "Texto corregido"}]);
  assert.equal(editCalls.find(call => call.cmd === "queue_translation_export").args.options.revision, 2);
  assert.ok(!editCalls.some(call => call.cmd === "translation_remove"));
  await page.evaluate(async () => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    const job = fixture.state.jobs.find(job => job.id === "caption-export");
    Object.assign(job, {state: "error", updatedAt: 4, error: {code: "fixture", message: "Export fixture failed."}});
    await emit("job-update", job);
  });
  await exportForm.getByText("Export fixture failed.").waitFor();
  assert.equal(await exportButton.isEnabled(), true);
  const retryExport = exportForm.getByRole("button", {name: "Reintentar exportación", exact: true});
  await cue.fill("Edición sin guardar");
  assert.equal(await retryExport.isDisabled(), true);
  await cue.fill("Texto corregido");
  await retryExport.press("Enter");
  await exportForm.getByRole("status").filter({hasText: "Pendiente"}).waitFor();
  assert.equal(await exportJob.evaluate(button => button === document.activeElement), true);
  assert.deepEqual(await page.evaluate(() => fixture.calls.find(call => call.cmd === "job_action").args),
    {ids: ["caption-export"], action: "retry"});
  await exportJob.press("Enter");
  const closeExportDetails = page.locator('[data-action="close-inspector"]');
  await closeExportDetails.waitFor();
  assert.equal(await closeExportDetails.evaluate(button => button === document.activeElement), true);
  await closeExportDetails.press("Enter");
  await page.locator('button[data-page="library"]').click();
  await page.locator('.media-play[data-id="translation-video"]').click();
  const stageOptionsButton = page.locator("#stage-options");
  await stageOptionsButton.press("Enter");
  const stageOptions = page.getByRole("region", {name: "Opciones de reproducción"});
  await stageOptions.getByRole("group", {name: "Vídeo actual"}).waitFor();
  assert.equal(await stageOptions.getByLabel("Velocidad").evaluate(node => node === document.activeElement), true);
  await page.keyboard.press("Tab");
  assert.equal(await stageOptions.getByLabel("Encuadre").evaluate(node => node === document.activeElement), true);
  await stageOptions.getByLabel("Encuadre").selectOption("cover");
  assert.equal(await page.locator(".playback-stage").getAttribute("data-fit"), "cover");
  assert.equal(await stageOptions.getByRole("group", {name: "Continuidad"}).getByRole("checkbox").count(), 1);
  await page.keyboard.press("Escape");
  assert.equal(await stageOptionsButton.getAttribute("aria-expanded"), "false");
  assert.equal(await stageOptionsButton.evaluate(node => node === document.activeElement), true);
  await page.locator('[data-stage-action="captions"]').click();
  const savedTranslations = page.locator('optgroup[label="Traducciones guardadas"]');
  assert.deepEqual(await savedTranslations.locator("option").allTextContents(), ["ES · Bilingüe · VTT · Revisión 2"]);
  const captionsPicker = page.locator("#stage-caption-track");
  assert.equal(await captionsPicker.inputValue(), "");
  await captionsPicker.selectOption({label: "ES · Bilingüe · VTT · Revisión 2"});
  assert.equal(await page.locator("#stage-caption-origin").innerText(), "Traducción automática");
  assert.equal(await page.locator(".stage-captions").innerText(), "Original cue\nPista traducida");
  await page.goto(base + "?thumbnail");
  await page.waitForFunction(() => fixture.calls.some(call => call.cmd === "startup"));
  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-select-media="clip"]').check();
  await page.locator('[data-action="share-selected"]').click();
  await page.locator("#share-device").selectOption("paired-phone");
  const share = page.getByRole("dialog", {name: "Enviar a dispositivo"});
  const shareAlert = share.getByRole("alert");
  await page.evaluate(() => { fixture.deviceQueryFailed = true; });
  await page.locator("#share-refresh").press("Enter");
  await shareAlert.filter({hasText: "Device query unavailable"}).waitFor();
  assert.equal(await page.locator('#share-device option[value="paired-phone"]').count(), 0);
  assert.equal(await page.locator("#share-review").isDisabled(), true);
  assert.equal(await shareAlert.evaluate(node => node === document.activeElement), true);
  await share.getByText("clip.mp4", {exact: true}).waitFor();
  await page.evaluate(() => { fixture.deviceQueryFailed = false; });
  await page.locator("#share-refresh").press("Enter");
  await page.waitForFunction(() => document.getElementById("share-device").value === "paired-phone");
  await page.locator("#share-review").press("Enter");
  const reviewHeading = share.getByRole("heading", {name: "Revisa antes de enviar"});
  await reviewHeading.waitFor();
  assert.equal(await reviewHeading.evaluate(node => node === document.activeElement), true);
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "device_share_send")), false);
  await page.keyboard.press("Tab");
  assert.equal(await page.getByRole("button", {name: "Editar envío"}).evaluate(node => node === document.activeElement), true);
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("#share-review").evaluate(node => node === document.activeElement), true);
  await page.waitForFunction(() => fixture.calls.some(call => call.cmd === "device_share_discard" && call.args.token === "reviewed-1"));
  await page.locator("#share-review").click();
  await page.locator("#share-send").click();
  await page.waitForFunction(() => typeof fixture.failShare === "function");
  await page.evaluate(() => {
    fixture.phoneOffline = true;
    fixture.failShare("The paired device is no longer reachable. Review the selection again.");
  });
  await shareAlert.filter({hasText: "El dispositivo ya no está accesible. Actualiza la lista cuando vuelva a conectarse."}).waitFor();
  assert.equal(await page.locator("#share-device").isDisabled(), true);
  assert.equal(await page.locator("#share-review").isDisabled(), true);
  await share.getByText("clip.mp4", {exact: true}).waitFor();
  assert.equal(await shareAlert.evaluate(node => node === document.activeElement), true);
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "device_share_send").length), 1);
  await page.evaluate(() => { fixture.phoneOffline = false; fixture.otherPhone = true; });
  await page.locator("#share-refresh").click();
  await page.locator('#share-device option[value="other-phone"]').waitFor({state: "attached"});
  assert.equal(await page.locator("#share-device").inputValue(), "");
  assert.equal(await page.locator("#share-review").isDisabled(), true);
  await page.evaluate(() => { fixture.otherPhone = false; });
  await page.locator("#share-refresh").click();
  await page.waitForFunction(() => document.getElementById("share-device").value === "paired-phone");
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "device_share_send").length), 1);
  await page.locator("#share-review").click();
  await page.locator("#share-send").click();
  await share.getByRole("status").getByText("Esperando respuesta de KDE Connect…").waitFor();
  await share.getByText("clip.mp4", {exact: true}).waitFor();
  assert.equal(await page.locator("#share-send").isDisabled(), true);
  await page.keyboard.press("Escape");
  assert.equal(await share.isVisible(), true);
  await page.waitForFunction(() => typeof fixture.finishShare === "function");
  await page.evaluate(() => fixture.finishShare({state: "unconfirmed", reason: {kind: "timeout"}}));
  await share.getByRole("heading", {name: "Entrega a KDE Connect sin confirmar"}).waitFor();
  await share.getByText("KDE Connect no respondió a tiempo.", {exact: true}).waitFor();
  await share.locator("#share-result-receipt").getByText("Sin confirmar", {exact: true}).waitFor();
  await share.getByText("Test phone", {exact: true}).waitFor();
  await share.getByText("clip.mp4", {exact: true}).waitFor();
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "device_share_send")),
    [{cmd: "device_share_send", args: {token: "reviewed-2"}}, {cmd: "device_share_send", args: {token: "reviewed-3"}}]);
  for (const [mode, field, content] of [
    ["link", "#share-url", "https://example.org/ficha"],
    ["text", "#share-text-value", "Fragmento de prueba <local>"],
  ]) {
    await page.locator("#share-close").press("Enter");
    await page.locator('[data-action="share-selected"]').click();
    await page.locator(`#share-${mode}`).click();
    await page.locator("#share-device").selectOption("paired-phone");
    const shareField = page.locator(field);
    if (mode === "link") {
      const previousReviews = await page.evaluate(() => fixture.calls.filter(call => call.cmd === "device_share_prepare").length);
      await shareField.fill("example.org/ficha");
      assert.equal(await shareField.getAttribute("aria-invalid"), "true");
      assert.equal(await page.locator("#share-review").isDisabled(), true);
      await shareField.fill("https://usuario@example.org/ficha");
      await page.getByText("El enlace contiene credenciales. Envía la copia local desde Archivos.", {exact: true}).waitFor();
      await shareField.press("Enter");
      assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "device_share_prepare").length), previousReviews);
    }
    await shareField.fill(content);
    if (mode === "link") await shareField.press("Enter");
    else await page.locator("#share-review").click();
    await share.getByText(content, {exact: true}).waitFor();
    await page.evaluate(() => { delete fixture.finishShare; });
    await page.locator("#share-send").click();
    await page.waitForFunction(() => typeof fixture.finishShare === "function");
    await page.evaluate(mode => fixture.finishShare(mode === "link"
      ? {state: "handedOff"} : {state: "unconfirmed", reason: {kind: "noReply"}}), mode);
    await share.getByRole("heading", {name: mode === "link" ? "Entregado a KDE Connect" : "Entrega a KDE Connect sin confirmar", exact: true}).waitFor();
    await share.locator("#share-result-receipt").getByText("Sin confirmar", {exact: true}).waitFor();
    assert.equal(await share.getByRole("progressbar").count(), 0);
    const showReviewed = share.locator("summary").getByText("Ver contenido revisado", {exact: true});
    await showReviewed.waitFor();
    assert.equal(await share.getByText(content, {exact: true}).isVisible(), false);
    await showReviewed.press("Enter");
    await share.getByRole("list", {name: "Contenido revisado"}).getByText(content, {exact: true}).waitFor();
    assert.equal(await share.locator("#share-send").count(), 0);
  }
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "device_share_send").length), 4);

  await load();
  await page.evaluate(() => { fixture.thumbnailCache = {bytes: 4096, files: 2, maxBytes: 8192, maxFiles: 512}; });
  await page.locator('button[data-page="settings"]').click();
  await page.locator('[data-section="sessions"]').click();
  const thumbnails = page.getByRole("region", {name: "Caché de miniaturas"});
  const cacheTotal = page.locator("#cache-storage-total");
  const clearThumbnails = thumbnails.getByRole("button", {name: "Vaciar miniaturas…"});
  const thumbnailMeter = thumbnails.getByRole("meter", {name: "Caché de miniaturas"});
  await thumbnailMeter.waitFor();
  assert.equal(await thumbnailMeter.getAttribute("value"), "4096");
  assert.equal(await thumbnailMeter.getAttribute("max"), "8192");
  const confirmClear = () => page.getByRole("dialog", {name: "¿Vaciar la caché de miniaturas?"})
    .getByRole("button", {name: "Vaciar miniaturas", exact: true}).click();
  await clearThumbnails.click();
  await page.getByRole("dialog", {name: "¿Vaciar la caché de miniaturas?"}).getByText(/^4 KB en uso\./).waitFor();
  await confirmClear();
  await thumbnails.getByRole("status").getByText("Vaciando caché…").waitFor();
  assert.equal(await clearThumbnails.isDisabled(), true);
  await page.evaluate(() => {
    fixture.thumbnailCache = {bytes: 2048, files: 1};
    fixture.finishClear.reject("A thumbnail could not be removed.");
  });
  await thumbnails.getByText(/1 miniatura$/).waitFor();
  await clearThumbnails.click();
  await confirmClear();
  await page.evaluate(() => fixture.finishClear.resolve({bytes: 0, files: 0}));
  await thumbnails.getByRole("status").getByText("Caché vacía").waitFor();
  assert.equal(await clearThumbnails.isDisabled(), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), "thumbnail-cache-heading");
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "clear_cache").length), 2);
  const refreshStorage = page.getByRole("button", {name: "Actualizar tamaños"});
  const voiceCache = page.getByRole("region", {name: "Caché de voz"});
  await page.evaluate(() => {
    fixture.cacheUsageFailure = true;
    fixture.voiceCache = {bytes: 1048576, files: 2};
  });
  await refreshStorage.press("Enter");
  await thumbnails.getByRole("status").getByText("No se pudo consultar la caché.").waitFor();
  assert.equal(await thumbnailMeter.count(), 0);
  await voiceCache.getByRole("status").getByText("1.0 MB en uso", {exact: true}).waitFor();
  assert.equal(await cacheTotal.innerText(), "1.0 MB medidos · falta una caché");
  assert.equal(await refreshStorage.evaluate(button => button === document.activeElement), true);
  await page.evaluate(() => {
    fixture.cacheUsageFailure = false;
    fixture.thumbnailCache = {bytes: 1048576, files: 3};
  });
  await refreshStorage.press("Enter");
  await thumbnails.getByText(/3 miniaturas$/).waitFor();
  assert.equal(await cacheTotal.innerText(), "2.0 MB en las dos cachés");
  assert.equal(await clearThumbnails.isEnabled(), true);
  const clearBoth = page.getByRole("button", {name: "Vaciar ambas cachés…", exact: true});
  const confirmBoth = page.getByRole("dialog", {name: "¿Vaciar las dos cachés?"});
  await clearBoth.press("Enter");
  await confirmBoth.getByText(/^2\.0 MB en miniaturas y segmentos de voz\./).waitFor();
  await confirmBoth.getByRole("button", {name: "Cancelar", exact: true}).press("Enter");
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "clear_cache").length), 2);
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "clear_voice_cache")), false);
  await page.evaluate(() => { fixture.voiceCacheBusy = true; delete fixture.finishClear; });
  await clearBoth.press("Enter");
  await confirmBoth.getByRole("button", {name: "Vaciar ambas cachés", exact: true}).press("Enter");
  await page.waitForFunction(() => Boolean(fixture.finishClear));
  await page.evaluate(() => {
    fixture.thumbnailCache = {bytes: 0, files: 0};
    fixture.finishClear.resolve(fixture.thumbnailCache);
  });
  await page.getByRole("alert").getByText("Miniaturas vaciadas. No se pudo vaciar la caché de voz.", {exact: true}).waitFor();
  await thumbnails.getByRole("status").getByText("Caché vacía").waitFor();
  assert.equal(await cacheTotal.innerText(), "1.0 MB en las dos cachés");
  assert.equal(await clearBoth.isDisabled(), true);
  assert.equal(await page.evaluate(() => document.activeElement.id), "cache-storage-heading");
  await page.evaluate(() => {
    fixture.voiceCacheBusy = false;
    fixture.thumbnailCache = {bytes: 2048, files: 1};
    delete fixture.finishClear;
  });
  await refreshStorage.press("Enter");
  await page.waitForFunction(() => document.querySelector('[data-action="clear-both-caches"]')?.matches(":enabled"));
  await clearBoth.press("Enter");
  await confirmBoth.getByRole("button", {name: "Vaciar ambas cachés", exact: true}).press("Enter");
  await page.waitForFunction(() => Boolean(fixture.finishClear));
  await page.evaluate(() => {
    fixture.thumbnailCache = {bytes: 0, files: 0};
    fixture.finishClear.resolve(fixture.thumbnailCache);
  });
  await page.getByRole("status").getByText("Se vaciaron las dos cachés.", {exact: true}).waitFor();
  await voiceCache.getByRole("status").getByText("Caché vacía").waitFor();
  await thumbnails.getByRole("status").getByText("Caché vacía").waitFor();

  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-action="library-section"][data-section="archives"]').click();
  await page.getByRole("button", {name: "Añadir exportación"}).click();
  await page.locator("#archive-provider").selectOption("facebook");
  await page.getByRole("button", {name: "Elegir archivo", exact: true}).click();
  const categoryRow = name => page.locator(".archive-option").filter({hasText: name});
  await categoryRow("Publicaciones").getByText(/Vacío.*0 registros/).waitFor();
  await categoryRow("Multimedia").getByText("No incluido", {exact: true}).waitFor();
  const incompatibleSaved = categoryRow("Guardados");
  await incompatibleSaved.getByText(/Formato no compatible/).waitFor();
  await incompatibleSaved.getByText("1 archivo incompatible.", {exact: true}).waitFor();
  assert.equal(await incompatibleSaved.getByText(/0 registros/).count(), 0);
  assert.equal(await incompatibleSaved.getByRole("checkbox").isDisabled(), true);

  await page.goto(base + "?followed");
  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-action="library-section"][data-section="sources"]').click();
  await page.getByRole("button", {name: /Saved catalog/}).click();
  await page.locator("#source-search").fill("Dataset");
  await page.locator('[data-action="source-items-next"]').click();
  const sourceRow = page.locator('[data-action="source-release-files"][data-id="catalog-item-100"]');
  await sourceRow.press("Enter");
  const recordTitle = page.getByRole("heading", {name: "Dataset fixture"});
  await recordTitle.waitFor();
  assert.equal(await recordTitle.evaluate(node => node === document.activeElement), true);
  await page.getByRole("button", {name: "Volver a la fuente"}).press("Enter");
  await sourceRow.waitFor();
  assert.equal(await page.locator("#source-search").inputValue(), "Dataset");
  assert.equal(await sourceRow.evaluate(node => node === document.activeElement), true);
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "public_source_inspect").map(call => call.args.url)),
    ["https://zenodo.org/records/123"]);
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "queue_public_files")), false);

  const ignoreResult = page.locator('[data-action="source-ignore-result"][data-id="catalog-item-100"]');
  await ignoreResult.press("Enter");
  const restoreResult = page.locator('[data-action="source-restore-result"][data-id="catalog-item-100"]');
  await restoreResult.waitFor();
  assert.equal(await restoreResult.evaluate(button => button === document.activeElement), true);
  const sourceState = page.locator("#source-item-filter");
  await sourceState.selectOption("ignored");
  assert.equal(await page.locator(".source-review-item").count(), 1);
  await restoreResult.press("Enter");
  await page.waitForFunction(() => document.getElementById("source-item-filter") === document.activeElement);
  assert.equal(await page.locator(".source-review-item").count(), 0);
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "source_item_action").map(call => call.args.action)), ["ignore", "review"]);

  await page.goto(base + "?references");
  await page.locator('button[data-page="library"]').click();
  const inspectLocalArchive = page.locator('[data-action="inspect-media"][data-id="local-archive"]');
  await inspectLocalArchive.click();
  const findOrigin = page.getByRole("button", {name: "Buscar referencia de origen", exact: true});
  await findOrigin.press("Enter");
  const originReference = page.locator('[data-action="personal-reference"][data-id="archive-reference"]');
  await originReference.waitFor();
  assert.equal(await originReference.getAttribute("aria-pressed"), "true");
  assert.equal(await originReference.evaluate(button => button === document.activeElement), true);
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "personal_server_browse")), false);
  await page.evaluate(() => { fixture.server.references.find(reference => reference.id === "archive-reference").contentId = "personal:updated-archive"; });
  await page.locator('[data-action="library-section"][data-section="files"]').click();
  await inspectLocalArchive.click();
  await findOrigin.press("Enter");
  await page.getByText("No hay una referencia guardada para esta versión.", {exact: true}).waitFor();
  assert.equal(await findOrigin.isVisible(), true);

  await page.goto(base + "?references");
  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-action="library-section"][data-section="references"]').click();
  const referenceRow = page.locator('[data-action="personal-reference"][data-id="reference"]');
  const olderReference = page.locator('[data-action="personal-reference"][data-id="older-reference"]');
  const copyFilter = page.getByRole("combobox", {name: "Disponibilidad de la copia"});
  await copyFilter.selectOption("remote");
  await olderReference.waitFor();
  assert.equal(await referenceRow.count(), 0);
  assert.match(await olderReference.innerText(), /Copia local no encontrada/);
  await olderReference.click();
  await page.getByText("La copia registrada ya no está en su ubicación.", {exact: false}).waitFor();
  assert.equal(await page.getByRole("button", {name: "Abrir copia local"}).count(), 0);
  await copyFilter.selectOption("saved");
  await referenceRow.waitFor();
  assert.equal(await olderReference.count(), 0);
  await page.getByRole("button", {name: /notes\.zip/}).click();
  assert.equal(await page.getByRole("button", {name: "Abrir copia local"}).count(), 0);
  assert.equal(await page.getByRole("button", {name: "Mostrar carpeta de la copia"}).isEnabled(), true);
  const referenceQuery = page.locator("#personal-reference-query");
  await referenceQuery.fill("notes");
  const copyDetails = page.getByRole("button", {name: "Ver en Biblioteca", exact: true});
  await copyDetails.press("Enter");
  const backToReference = page.getByRole("button", {name: "Volver a la referencia", exact: true});
  await backToReference.waitFor();
  await page.getByRole("heading", {name: "notes.zip", exact: true}).waitFor();
  await backToReference.press("Enter");
  assert.equal(await referenceQuery.inputValue(), "notes");
  assert.equal(await copyFilter.inputValue(), "saved");
  assert.equal(await copyDetails.evaluate(button => button === document.activeElement), true);
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "personal_server_browse")), false);
  await referenceQuery.fill("");
  await referenceRow.click();
  const reviewReference = page.getByRole("button", {name: "Revisar en servidor"});
  const copyReference = page.getByRole("button", {name: "Obtener copia local"});
  const returnToReferences = page.getByRole("button", {name: "Volver a referencias"});
  for (const [mode, label] of [
    ["offline", "Carpeta inaccesible en la última revisión"],
    ["missing", "Archivo ausente en la última revisión"],
    ["changed", "Versión distinta en la última revisión"],
  ]) {
    await page.evaluate(mode => { fixture.serverMode = mode; }, mode);
    await reviewReference.click();
    await returnToReferences.click();
    await referenceRow.getByText(new RegExp(label)).waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute("data-id") === "reference");
    assert.equal(await copyReference.isDisabled(), true);
    assert.equal(await page.getByRole("button", {name: "Mostrar carpeta de la copia"}).isEnabled(), true);
    if (mode === "offline") {
      await page.getByRole("button", {name: "Abrir copia local"}).press("Enter");
      assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "open_media").map(call => call.args)),
        [{id: "local", folder: false}]);
    }
  }
  await page.evaluate(() => { fixture.serverMode = "restored"; });
  await reviewReference.click();
  await returnToReferences.click();
  await copyReference.click();
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "personal_server_copy").map(call => call.args.referenceId)), ["reference"]);
  const copyJob = page.locator("#personal-reference-copy-job");
  await copyJob.waitFor();
  await page.waitForFunction(() => document.activeElement?.id === "personal-reference-copy-job");
  assert.equal(await copyJob.getAttribute("data-id"), "queued-reference-copy");
  assert.equal(await copyReference.count(), 0);
  await page.locator(".personal-transfer-locations").getByText("C:/Reviewed copies", {exact: true}).waitFor();
  await page.evaluate(async () => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    const queued = fixture.state.jobs.find(job => job.id === "queued-reference-copy");
    const job = {...queued, state: "paused", updatedAt: 3};
    await emit("job-update", job);
  });
  await page.getByText("Copia · Pausado", {exact: true}).waitFor();
  await copyJob.press("Enter");
  await page.locator(':is(#inspector, #detail-dialog) [data-action="close-inspector"]').click();
  await page.locator('button[data-page="library"]').click();
  await page.evaluate(() => { fixture.serverMode = "tree"; });
  await page.getByRole("button", {name: "Abrir servidores", exact: true}).click();
  await page.locator('[data-action="personal-browse"][data-id="webdav-fixture"]').click();
  const remotePath = page.getByRole("navigation", {name: "Ruta remota"});
  const parentFolder = page.getByRole("button", {name: "Research & audio", exact: true});
  const currentFolder = remotePath.locator('[aria-current="location"]');
  await currentFolder.filter({hasText: "Raíz autorizada"}).waitFor();
  await parentFolder.click();
  const subfolder = page.locator('[data-action="personal-folder"]').filter({hasText: /Capítulos-/});
  await subfolder.press("Enter");
  await currentFolder.filter({hasText: /Capítulos-/}).waitFor();
  assert.equal(await currentFolder.evaluate(node => node === document.activeElement), true);
  assert.ok(await remotePath.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
  await page.getByRole("checkbox", {name: /Ensayo\.pdf/}).check();
  const locations = page.locator(".personal-review .personal-transfer-locations");
  await locations.getByText(/^WebDAV fixture \/ Research & audio \/ Capítulos-/).waitFor();
  await locations.getByText("C:/Downloads", {exact: true}).waitFor();
  assert.ok(await locations.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
  const searchFolder = page.locator("#personal-folder-query");
  await searchFolder.fill("muestra");
  await page.getByRole("button", {name: "Marcar archivos visibles", exact: true}).press("Enter");
  const selectedFolder = page.locator("#personal-only-selected");
  assert.equal(await selectedFolder.getAttribute("aria-pressed"), "true");
  assert.equal(await selectedFolder.evaluate(button => button === document.activeElement), true);
  assert.equal(await page.getByRole("checkbox", {name: /Ensayo\.pdf/}).isChecked(), true);
  assert.equal(await page.getByRole("checkbox", {name: /Muestra\.wav/}).isChecked(), true);
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "personal_server_copy").length), 1);
  await selectedFolder.press("Enter");
  assert.equal(await searchFolder.inputValue(), "muestra");
  await searchFolder.fill("");
  await page.evaluate(() => { fixture.staleServerSelection = true; fixture.serverMode = "offline"; });
  await page.getByRole("button", {name: "Copiar a mi biblioteca"}).press("Enter");
  const reviewSelection = page.getByRole("button", {name: "Revisar selección", exact: true});
  await reviewSelection.waitFor();
  await page.getByText("Vuelve a consultar la carpeta para comprobar qué archivos siguen disponibles.", {exact: true}).waitFor();
  assert.equal(await reviewSelection.evaluate(button => button === document.activeElement), true);
  await reviewSelection.press("Enter");
  await page.getByText("2 archivos pendientes de verificar.", {exact: true}).waitFor();
  await page.evaluate(() => { fixture.serverMode = "tree-updated"; });
  await page.getByRole("button", {name: "Volver a intentar", exact: true}).press("Enter");
  const changes = page.getByRole("region", {name: "La selección cambió"});
  await changes.getByText("Versión distinta").waitFor();
  assert.equal(await changes.getByText("Ensayo.pdf", {exact: true}).count(), 1);
  assert.equal(await changes.locator("h3").evaluate(heading => heading === document.activeElement), true);
  assert.equal(await page.getByRole("checkbox", {name: /Ensayo\.pdf/}).isChecked(), false);
  assert.equal(await page.getByRole("checkbox", {name: /Muestra\.wav/}).isChecked(), true);
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "personal_server_copy").length), 2);
  await remotePath.getByRole("button", {name: "Research & audio", exact: true}).press("Enter");
  await subfolder.waitFor();
  assert.equal(await subfolder.evaluate(node => node === document.activeElement), true);
  await remotePath.getByRole("button", {name: "Raíz autorizada", exact: true}).press("Enter");
  await parentFolder.waitFor();
  assert.equal(await parentFolder.evaluate(node => node === document.activeElement), true);
  assert.equal(await page.getByRole("button", {name: "Copiar a mi biblioteca"}).count(), 0);
  const nestedFolder = ["Research & audio", "Capítulos-" + "extensos".repeat(24)];
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "personal_server_browse").slice(-7).map(call => call.args.path)),
    [[], ["Research & audio"], nestedFolder, nestedFolder, nestedFolder, ["Research & audio"], []]);
  await parentFolder.press("Enter");
  await subfolder.press("Enter");
  assert.equal(await page.getByRole("checkbox", {name: /Muestra\.wav/}).isChecked(), true);
  assert.equal(await page.getByRole("checkbox", {name: /Ensayo\.pdf/}).isChecked(), false);
  await page.getByRole("checkbox", {name: /Ensayo\.pdf/}).check();
  await remotePath.getByRole("button", {name: "Research & audio", exact: true}).press("Enter");
  await page.evaluate(() => { fixture.serverMode = "tree"; });
  await subfolder.press("Enter");
  await changes.getByText("Versión distinta").waitFor();
  assert.equal(await page.getByRole("checkbox", {name: /Ensayo\.pdf/}).isChecked(), false);
  assert.equal(await page.getByRole("checkbox", {name: /Muestra\.wav/}).isChecked(), true);

  await page.evaluate(() => { fixture.serverMode = "changed"; });
  await page.locator('button[data-page="downloads"]').click();
  await page.getByRole("button", {name: "Revisar versión", exact: true}).press("Enter");
  const copyVersion = page.getByRole("button", {name: "Copiar versión actual"});
  const copyStatus = page.locator("#personal-review-status");
  await copyVersion.press("Enter");
  await copyStatus.getByText("La carpeta cambió después de la revisión. Vuelve a consultar la versión antes de copiar.", {exact: true}).waitFor();
  assert.equal(await copyVersion.count(), 0);
  const rereview = page.getByRole("button", {name: "Volver a revisar", exact: true});
  assert.equal(await rereview.evaluate(button => button === document.activeElement), true);
  await page.evaluate(() => { fixture.serverMode = "changed-again"; fixture.staleServerSelection = false; });
  await rereview.press("Enter");
  await copyVersion.waitFor();
  assert.equal(await copyStatus.evaluate(status => status === document.activeElement), true);
  await copyVersion.press("Enter");
  await copyStatus.getByText("Copia añadida a Descargas.", {exact: true}).waitFor();
  const recoveredCopy = page.getByRole("button", {name: "Ver nueva copia en Descargas", exact: true});
  assert.equal(await recoveredCopy.getAttribute("data-id"), "queued-recovery-copy");
  await page.locator(".personal-copy-actions").getByText("C:/Reviewed copies", {exact: true}).waitFor();
  const retryVersions = await page.evaluate(() => fixture.calls.filter(call => call.cmd === "personal_server_copy")
    .slice(-2).map(call => call.args.selections[0].stamp.etag));
  assert.deepEqual(retryVersions, ['"second"', '"third"']);
  await page.getByRole("button", {name: "Volver a Descargas", exact: true}).press("Enter");
  await page.locator('[data-action="review-personal-copy"][data-id="changed-personal-copy"]').last().waitFor();

  await page.goto(base + "?audiobook");
  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-action="library-section"][data-section="audio"]').click();
  await page.locator('[data-action="audio-category"][data-id="books"]').click();
  const missingBook = page.getByRole("region", {name: "Archivo de audio no encontrado"});
  await missingBook.getByText("Capítulo 2 · 0:45", {exact: true}).waitFor();
  await missingBook.getByRole("button", {name: "Localizar archivo"}).press("Enter");
  const resumeBook = page.getByRole("button", {name: "Continuar · Relocated book · Capítulo 2 · 0:45"});
  await resumeBook.waitFor();
  assert.equal(await resumeBook.evaluate(node => node === document.activeElement), true);
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "locate_media").map(call => call.args.id)), ["book-2"]);

  await page.goto(base + "?audiobook-gap");
  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-action="library-section"][data-section="audio"]').click();
  await page.locator('[data-action="audio-category"][data-id="books"]').click();
  const incompleteBook = page.getByRole("region", {name: "Audiolibro incompleto"});
  await incompleteBook.getByRole("button", {name: "Localizar capítulo 2"}).waitFor();
  await page.locator('[data-action="audio-shelf-open"][data-id="librivox:123"]').click();
  const gap = page.locator(".audio-edition-gap");
  const locateNext = gap.getByRole("button", {name: "Localizar capítulo 2"});
  await gap.getByText("No se encuentra el archivo del capítulo 2.", {exact: true}).waitFor();
  await gap.getByRole("button", {name: "Ver capítulos sin copia"}).waitFor();
  await page.evaluate(() => { fixture.cancelLocate = true; });
  await locateNext.press("Enter");
  await page.waitForFunction(() => fixture.calls.filter(call => call.cmd === "locate_media").length === 1);
  assert.equal(await locateNext.evaluate(button => button === document.activeElement), true);
  await page.evaluate(() => { fixture.cancelLocate = false; });
  await locateNext.press("Enter");
  await resumeBook.waitFor();
  assert.equal(await resumeBook.evaluate(button => button === document.activeElement), true);
  assert.equal(await page.locator("#audio-engine").evaluate(media => media.paused), true);
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "locate_media").map(call => call.args.id)), ["book-2", "book-2"]);

  await page.goto(base + "?audiobook-gap");
  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-action="library-section"][data-section="audio"]').click();
  await page.locator('[data-action="audio-category"][data-id="books"]').click();
  const missingOnly = page.getByRole("button", {name: "Solo archivos ausentes", exact: true});
  await missingOnly.press("Enter");
  const rowsWithMissing = page.locator(".audio-rows .audio-row");
  assert.equal(await rowsWithMissing.count(), 1);
  assert.equal(await rowsWithMissing.getByRole("button", {name: "Añadir a la cola de audio"}).count(), 0);
  await rowsWithMissing.getByRole("button", {name: "Localizar archivo", exact: true}).press("Enter");
  await page.getByRole("heading", {name: "No hay archivos ausentes con estos filtros"}).waitFor();
  assert.equal(await missingOnly.evaluate(node => node === document.activeElement), true);
  await missingOnly.press("Enter");
  await page.locator('#audio-play-book-2').waitFor();
  assert.equal(await page.locator("#audio-query").evaluate(node => node === document.activeElement), true);

  await page.goto(base + "?audio-tags");
  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-action="library-section"][data-section="audio"]').click();
  for (let index = 1; index <= 5; index++) await page.locator(`[data-action="audio-select"][data-id="tag-${index}"]`).check();
  await page.getByRole("button", {name: "Editar etiquetas", exact: true}).click();
  await page.locator('[data-action="audio-tag-enable"][data-field="artist"]').check();
  await page.locator('[data-action="audio-tag-enable"][data-field="genre"]').check();
  await page.locator("#audio-tag-genre").fill("Jazz");
  await page.getByRole("button", {name: "Previsualizar cambios", exact: true}).press("Enter");
  const tagPreview = page.getByRole("region", {name: "Previsualización de etiquetas"});
  const tagFile = tagPreview.getByRole("combobox", {name: "Archivo para comparar"});
  assert.equal(await tagPreview.getByRole("heading").evaluate(heading => heading === document.activeElement), true);
  await tagFile.selectOption("tag-5");
  const artistComparison = tagPreview.getByRole("row").filter({hasText: "Artist 5"});
  await artistComparison.getByRole("cell", {name: "Se borra", exact: true}).waitFor();
  await tagPreview.getByRole("cell", {name: "Sin cambios", exact: true}).waitFor();
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "audio_tags_edit")), false);

  await page.goto(base + "?librivox-shelf");
  await page.locator('button[data-page="platforms"]').click();
  await page.locator('[data-action="open-fileSources"][data-id="librivox"]').click();
  await page.locator("#file-source-url").fill("https://librivox.org/search/?title=libros");
  await page.locator("#file-source-url").press("Enter");
  const catalogFilter = page.getByRole("searchbox", {name: "Filtrar resultados cargados"});
  const edition = page.getByRole("button", {name: "Edición recuperada"});
  await catalogFilter.fill("edicion");
  await page.getByText("Ningún resultado cargado coincide.").waitFor();
  await page.getByRole("button", {name: "Cargar más"}).click();
  await edition.waitFor();
  assert.equal(await edition.evaluate(button => button === document.activeElement), true, "Pagination focuses the first new matching edition");
  assert.equal(await page.getByRole("button", {name: "Otra lectura"}).count(), 0);
  assert.equal(await catalogFilter.inputValue(), "edicion");
  await edition.press("Enter");
  await page.getByRole("button", {name: "Volver a resultados"}).press("Enter");
  await edition.waitFor();
  assert.equal(await catalogFilter.inputValue(), "edicion");
  assert.equal(await edition.evaluate(button => button === document.activeElement), true);
  await edition.press("Enter");
  const savedChapter = page.getByRole("button", {name: "Ver capítulo 61 en Estantería"});
  await savedChapter.waitFor();
  const firstChapter = page.getByRole("checkbox", {name: /^Capítulo 61 ·/});
  const reviewChapters = page.getByRole("button", {name: "Solo seleccionados", exact: true});
  const loadChapters = page.getByRole("button", {name: "Cargar más capítulos", exact: true});
  const chapterCopies = page.getByRole("combobox", {name: "Copia local", exact: true});
  await firstChapter.check();
  await chapterCopies.selectOption("missing");
  await page.getByText("Ningún capítulo cargado coincide con los filtros.").waitFor();
  await reviewChapters.press("Enter");
  assert.equal(await firstChapter.isChecked(), true);
  assert.equal(await loadChapters.count(), 0);
  assert.equal(await reviewChapters.evaluate(button => button === document.activeElement), true);
  await reviewChapters.press("Enter");
  await loadChapters.press("Enter");
  const nextChapter = page.getByRole("checkbox", {name: /^Capítulo 62 ·/});
  await nextChapter.waitFor();
  assert.equal(await nextChapter.evaluate(checkbox => checkbox === document.activeElement), true);
  assert.equal(await nextChapter.isChecked(), false);
  assert.equal(await chapterCopies.inputValue(), "missing");
  await chapterCopies.selectOption("all");
  assert.equal(await firstChapter.isChecked(), true);
  assert.equal(await page.getByRole("button", {name: "Ver capítulo 62 en Estantería"}).count(), 0);
  if (process.env.NABNAB_LIBRIVOX_CHAPTER_CAPTURE) {
    await savedChapter.scrollIntoViewIfNeeded();
    await page.locator(".file-source-research-list").screenshot({path: process.env.NABNAB_LIBRIVOX_CHAPTER_CAPTURE});
  }
  await savedChapter.press("Enter");
  const focusedChapter = page.locator('[data-action="audio-play"][data-id="saved-chapter-61"]');
  await focusedChapter.waitFor();
  assert.equal(await focusedChapter.evaluate(button => button === document.activeElement), true);
  assert.equal(await page.locator('[data-action="audio-play"][data-id="saved-chapter-1"]').count(), 0);
  assert.equal(await page.locator("#audio-engine").evaluate(media => media.paused), true);

  await page.goto(base + "?chapter-timer");
  await page.waitForFunction(() => document.querySelector("#audio-seek")?.max === "20");
  await page.locator("#audio-sleep").selectOption("chapter");
  await page.locator("#audio-seek").press("ArrowRight");
  await page.waitForFunction(() => {
    const media = document.querySelector("#audio-engine");
    return media.currentTime === 5 && !media.seeking;
  });
  await page.evaluate(() => { window.timerMedia = document.querySelector("#audio-engine"); });
  await page.locator("#audio-mini").click();
  assert.equal(await page.locator("#mini-sleep").inputValue(), "chapter");
  await page.locator("#mini-toggle").click();
  await page.waitForFunction(() => {
    const media = document.querySelector("#audio-engine");
    return media.currentTime >= 8 && media.paused;
  });
  assert.equal(await page.locator("#mini-sleep").inputValue(), "off");
  assert.equal(await page.evaluate(() => document.querySelector("#audio-engine") === window.timerMedia), true);
  assert.equal(await page.locator("#audio-engine").evaluate(media => media.currentTime), 8);
  await page.waitForFunction(() => fixture.calls.some(call => call.cmd === "library_playback" && call.args.id === "timer-book" && call.args.position === 8));

  await page.goto(base + "?long-queue");
  await page.locator("#audio-toggle").press("Enter");
  await page.waitForFunction(() => {
    const media = document.getElementById("audio-engine");
    if (media.paused || media.currentTime <= 0) return false;
    window.queueFixtureMedia = media;
    window.queueFixtureTime = media.currentTime;
    return true;
  });
  await page.locator("#audio-queue").press("Enter");
  await page.locator("#audio-queue-page-next").press("Enter");
  assert.equal(await page.locator("#audio-queue-panel li").count(), 4);
  assert.equal(await page.locator("#audio-queue-page-range").innerText(), "31–34 de 34");
  await page.locator("#audio-queue-30-up").press("Enter");
  assert.equal(await page.locator("#audio-queue-panel li").count(), 30);
  assert.equal(await page.locator("#audio-queue-panel li").last().locator("span").innerText(), "Queue track 29");
  assert.equal(await page.locator("#audio-queue-30-up").evaluate(button => button === document.activeElement), true);
  await page.locator("#audio-open").press("Enter");
  await page.locator("#music-queue").press("Enter");
  await page.locator("#music-queue-page-next").press("Enter");
  assert.equal(await page.locator("#stage-panel-queue li").first().locator("span").innerText(), "Queue track 28");
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("nabnab.playback.v1")).queue.order.slice(28, 32)), [28, 30, 29, 31]);
  assert.equal(await page.locator("#audio-engine").evaluate(media => media === window.queueFixtureMedia
    && media.dataset.localPlayer === "volume-track" && !media.paused && media.currentTime >= window.queueFixtureTime), true);

  await page.goto(base + "?volume");
  const volumeSlider = page.locator("#audio-volume");
  const compactMute = page.locator("#audio-mute");
  const verifyKeyboardSeek = async selector => {
    const slider = page.locator(selector);
    await page.waitForFunction(selector => document.querySelector(selector)?.max === "20", selector);
    await slider.press("Home");
    await slider.press("ArrowRight");
    await slider.press("ArrowUp");
    await slider.press("ArrowLeft");
    assert.equal(await slider.getAttribute("aria-valuetext"), "0:05");
    await slider.press("ArrowDown");
    assert.equal(await slider.getAttribute("aria-valuetext"), "0:00");
    await slider.press("End");
    assert.equal(await slider.getAttribute("aria-valuetext"), "0:20");
    await slider.press("Home");
    assert.equal(await page.locator("#audio-engine").evaluate(media => media.paused && media.currentTime === 0), true);
  };
  await verifyKeyboardSeek("#audio-seek");
  await compactMute.click();
  await page.locator("#audio-toggle").press("ArrowDown");
  assert.equal(await compactMute.getAttribute("aria-label"), "Activar sonido");
  assert.equal(await volumeSlider.inputValue(), "0");
  await compactMute.click();
  assert.equal(await volumeSlider.inputValue(), "0.36");
  await volumeSlider.press("Home");
  assert.equal(await volumeSlider.inputValue(), "0");
  await page.reload();
  await compactMute.click();
  assert.equal(await volumeSlider.inputValue(), "0.36");
  await page.locator("#audio-mini").click();
  await verifyKeyboardSeek("#mini-seek");
  await page.locator("#mini-mute").click();
  await page.locator("#mini-toggle").press("ArrowDown");
  assert.equal(await page.locator("#mini-volume").inputValue(), "0");
  await page.locator("#mini-toggle").press("ArrowUp");
  assert.equal(await page.locator("#mini-volume").inputValue(), "0.05");
  await page.locator("#mini-expand").click();
  await verifyKeyboardSeek("#stage-seek");
  const stageMute = page.locator("#stage-mute");
  await stageMute.click();
  await stageMute.press("ArrowDown");
  assert.equal(await page.locator(".stage-feedback").innerText(), "0%");
  await stageMute.press("ArrowUp");
  assert.equal(await page.locator(".stage-feedback").innerText(), "5%");

  const stageBack = page.locator('[data-stage-action="back"]');
  const reopenMusic = page.locator(".audio-visualize");
  await stageBack.click();
  await page.evaluate(() => { fixture.visibilityPolls = []; });
  await reopenMusic.click();
  await page.waitForFunction(() => fixture.visibilityPolls.length === 1);
  await stageBack.click();
  await reopenMusic.click();
  await page.waitForFunction(() => fixture.visibilityPolls.length === 2);
  await page.evaluate(() => fixture.visibilityPolls[0](true));
  await page.waitForTimeout(650);
  assert.equal(await page.evaluate(() => fixture.visibilityPolls.length), 2);
  await page.evaluate(() => fixture.visibilityPolls[1](false));
  await page.waitForFunction(() => fixture.visibilityPolls.length === 3);
  await stageBack.click();
  await page.evaluate(() => fixture.visibilityPolls[2](true));
  await page.waitForTimeout(650);
  assert.equal(await page.evaluate(() => fixture.visibilityPolls.length), 3);

  await page.goto(base + "?stickers");
  await page.locator('button[data-page="tools"]').click();
  await page.locator('.tool-catalog [data-action="tool-catalog-group"][data-id="image"]').click();
  await page.locator('.tool-catalog [data-action="tool-module"][data-id="stickers"]').click();
  await page.getByRole("button", {name: "Elegir archivo", exact: true}).click();
  await page.getByRole("radio", {name: "photo.png"}).click();
  await page.locator(".sticker-source").getByText("photo.png", {exact: true}).waitFor();
  const stickerPreview = page.getByRole("button", {name: "Generar muestra", exact: true});
  await stickerPreview.click();
  await page.waitForFunction(() => fixture.stickerPreviews.length === 1);
  await page.locator("#local-tool-background").click();
  await page.getByRole("button", {name: "Crear sticker · cutout.png"}).click();
  await stickerPreview.click();
  await page.waitForFunction(() => fixture.stickerPreviews.length === 2);
  const finishStickerPreview = index => page.evaluate(index => {
    const {resolve, args} = fixture.stickerPreviews[index];
    const canvas = document.createElement("canvas");
    const data = Array.from(atob(canvas.toDataURL("image/webp").split(",")[1]), char => char.charCodeAt(0));
    resolve({data, previewId: args.requestId, width: 512, height: 512, durationMs: null, bytes: data.length,
      limit: 512000, mime: "image/webp"});
  }, index);
  await finishStickerPreview(0);
  const stickerExport = page.getByRole("button", {name: "Exportar en la cola", exact: true});
  assert.equal(await stickerExport.isDisabled(), true);
  await finishStickerPreview(1);
  await stickerExport.waitFor();
  const stickerImage = page.locator("#sticker-preview-stage img");
  const retainedSticker = await stickerImage.elementHandle();
  assert.ok(retainedSticker);
  await page.getByRole("button", {name: "Elegir archivo", exact: true}).press("Enter");
  assert.ok(await retainedSticker.evaluate(image => image === document.querySelector("#sticker-preview-stage img")));
  await page.getByRole("button", {name: "Cerrar selección", exact: true}).press("Enter");
  await page.locator("#sticker-fit").selectOption("crop");
  assert.equal(await retainedSticker.evaluate(image => image.isConnected), false);
  const horizontal = page.locator("#sticker-x");
  await horizontal.fill("");
  await stickerPreview.click();
  assert.equal(await horizontal.evaluate(node => node === document.activeElement && node.validity.valueMissing), true);
  assert.equal(await page.evaluate(() => fixture.stickerPreviews.length), 2);
  await horizontal.fill("25");
  await stickerPreview.click();
  await page.waitForFunction(() => fixture.stickerPreviews.length === 3);
  await finishStickerPreview(2);
  await page.locator(".sticker-preview").waitFor();
  await horizontal.fill("35");
  assert.equal(await stickerExport.isDisabled(), true);
  assert.equal(await horizontal.evaluate(node => node === document.activeElement), true);
  await stickerPreview.click();
  await page.waitForFunction(() => fixture.stickerPreviews.length === 4);
  await finishStickerPreview(3);
  await stickerExport.click();
  const stickerCalls = await page.evaluate(() => fixture.calls.filter(call =>
    ["sticker_preview", "cancel_file_source_inspection", "queue_sticker"].includes(call.cmd)));
  const [oldPreview, cancellation, , croppedPreview, updatedPreview, exportCall] = stickerCalls;
  assert.equal(stickerCalls.length, 6);
  assert.equal(cancellation.cmd, "cancel_file_source_inspection");
  assert.equal(cancellation.args.requestId, oldPreview.args.requestId);
  assert.equal(exportCall.args.libraryId, "cutout");
  assert.deepEqual(croppedPreview.args.options.crop, {horizontal: 25, vertical: 50});
  assert.deepEqual(exportCall.args.options.crop, {horizontal: 35, vertical: 50});
  assert.equal(exportCall.args.previewId, updatedPreview.args.requestId);

  await page.getByRole("button", {name: "Elegir archivo", exact: true}).click();
  await page.getByRole("radio", {name: "clip.mp4"}).click();
  await page.locator("#sticker-profile").selectOption("telegramVideo");
  await page.locator("#sticker-length").fill("3");
  const clipTimeline = page.getByRole("slider", {name: "Línea de tiempo del archivo"});
  await clipTimeline.press("End");
  assert.equal(await page.locator("#sticker-start").inputValue(), "9");
  assert.equal(await clipTimeline.getAttribute("aria-valuetext"), "9 s – 12 s / 12 s");
  await page.locator("#sticker-start").fill("10");
  assert.equal(await page.locator("#sticker-clip-overflow").isVisible(), true);
  await clipTimeline.press("End");
  assert.equal(await page.locator("#sticker-clip-overflow").isVisible(), false);
  await stickerPreview.click();
  await page.waitForFunction(() => fixture.stickerPreviews.at(-1)?.args.libraryId === "sticker-clip");
  const clipRequest = await page.evaluate(() => fixture.stickerPreviews.at(-1)?.args);
  assert.equal(clipRequest.libraryId, "sticker-clip");
  assert.equal(clipRequest.options.startMs, 9000);
  assert.equal(clipRequest.options.durationMs, 3000);

  await page.goto(base + "?components");
  await page.setViewportSize({width: 900, height: 620});
  await page.locator('button[data-page="settings"]').click();
  await page.locator('[data-action="settings-section"][data-section="engines"]').click();
  const optional = page.getByRole("region", {name: "Componentes opcionales"});
  const sharedTranslation = optional.getByText(/5\.8 MiB en disco para el motor y el vocabulario compartidos/);
  await sharedTranslation.waitFor();
  assert.equal(await sharedTranslation.count(), 1);
  const firstTranslation = optional.getByRole("article", {name: "Bergamot · ES → EN"});
  const secondTranslation = optional.getByRole("article", {name: "Bergamot · EN → ES"});
  const installedDocuments = optional.getByRole("article", {name: "Documentos · MuPDF"});
  await installedDocuments.getByText("44.0 MiB en disco", {exact: true}).waitFor();
  assert.equal(await installedDocuments.getByText(/de descarga/).count(), 0);
  const unmeasuredOcr = optional.getByRole("article", {name: "OCR local · Tesseract"});
  await unmeasuredOcr.getByText("Tamaño instalado no disponible", {exact: true}).waitFor();
  await firstTranslation.getByText("20.0 MiB en disco", {exact: true}).waitFor();
  await secondTranslation.getByText("19.5 MiB en disco", {exact: true}).waitFor();
  const componentFilters = optional.getByRole("group", {name: "Filtrar componentes"});
  const allComponents = componentFilters.getByRole("button", {name: "Todos", exact: true});
  const installedFilter = componentFilters.getByRole("button", {name: "Instalados", exact: true});
  const disabledFilter = componentFilters.getByRole("button", {name: "Desactivados", exact: true});
  const uninstalledFilter = componentFilters.getByRole("button", {name: "Sin instalar", exact: true});
  await firstTranslation.getByRole("button", {name: "Desactivar", exact: true}).press("Enter");
  await disabledFilter.press("Enter");
  await optional.getByText("Espacio recuperable", {exact: true}).waitFor();
  await optional.getByRole("status").getByText("20.0 MiB", {exact: true}).waitFor();
  assert.equal(await optional.getByRole("article").count(), 1);
  await allComponents.press("Enter");
  await secondTranslation.getByRole("button", {name: "Desactivar", exact: true}).press("Enter");
  await disabledFilter.press("Enter");
  await optional.getByRole("status").getByText("45.4 MiB", {exact: true}).waitFor();
  await firstTranslation.getByRole("button", {name: "Activar", exact: true}).press("Enter");
  await firstTranslation.waitFor({state: "hidden"});
  assert.equal(await disabledFilter.evaluate(button => button === document.activeElement), true);
  await secondTranslation.getByRole("button", {name: "Activar", exact: true}).press("Enter");
  await optional.getByText("No hay componentes en esta vista.", {exact: true}).waitFor();
  await installedFilter.press("Enter");
  assert.equal(await installedFilter.getAttribute("aria-pressed"), "true");
  assert.equal(await optional.getByRole("article").first().getAttribute("aria-labelledby"), "component-name-documents");
  await optional.getByRole("status").getByText("89.4 MiB", {exact: true}).waitFor();
  await firstTranslation.getByRole("button", {name: "Eliminar"}).press("Enter");
  await firstTranslation.waitFor({state: "hidden"});
  assert.equal(await installedFilter.evaluate(button => button === document.activeElement), true);
  assert.equal(await sharedTranslation.count(), 1);
  await uninstalledFilter.press("Enter");
  await firstTranslation.getByRole("button", {name: "Instalar"}).waitFor();
  assert.equal(await installedDocuments.count(), 0);
  assert.equal(await sharedTranslation.count(), 0);
  await installedFilter.press("Enter");
  await secondTranslation.getByRole("button", {name: "Eliminar"}).click();
  await sharedTranslation.waitFor({state: "hidden"});
  await optional.getByRole("status").getByText("44.0 MiB", {exact: true}).waitFor();
  await page.locator('button[data-page="tools"]').click();
  await page.locator('.tool-catalog [data-action="tool-catalog-group"][data-id="image"]').click();
  await page.locator('.tool-catalog [data-action="tool-module"][data-id="upscale"]').click();
  await page.getByRole("button", {name: "Ver componentes", exact: true}).press("Enter");
  await page.waitForFunction(() => document.activeElement?.id === "component-name-upscale");
  assert.equal(await componentFilters.getByRole("button", {name: "Todos", exact: true}).getAttribute("aria-pressed"), "true");
  await optional.getByRole("article", {name: "Real-ESRGAN · ncnn Vulkan"}).getByRole("button", {name: "Instalar"}).waitFor();

  await page.goto(base + "?course-notes");
  await page.locator("#url").waitFor();
  const openCourse = id => page.locator(`[data-action="course-open"][data-id="${id}"]`).click();
  const selectLesson = id => page.locator(`[data-action="course-lesson"][data-id="${id}"]`).click();
  const backToCourses = page.locator('[data-action="course-back"]');
  const noteText = page.locator("#course-note-text");
  const noteTime = page.locator("#course-note-time");
  const courseList = page.getByRole("region", {name: "Mis cursos"});
  const courseSearch = courseList.getByRole("searchbox", {name: "Buscar mis cursos"});
  const searchCourse = async (terms, name, provider) => {
    await page.keyboard.press("Control+k");
    const search = page.getByRole("dialog", {name: "Buscar en nabnab"});
    const input = search.getByRole("combobox");
    await input.fill(terms);
    await search.getByRole("option", {name: `${name} ${provider} Curso`, exact: true}).waitFor();
    await input.press("Enter");
    const heading = page.getByRole("heading", {name, exact: true});
    await heading.waitFor();
    assert.equal(await heading.evaluate(node => document.activeElement === node), true);
  };
  await searchCourse("algebra campo", "Álgebra de campo", "Carpeta local");
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "list_courses").length), 0);
  await backToCourses.click();
  await courseList.locator('[data-id="course-a"]').waitFor();
  assert.ok(await courseList.locator('[data-id="course-a"]').evaluate(row => {
    const title = row.querySelector(".media-info").getBoundingClientRect();
    const progress = row.querySelector(".course-library-progress").getBoundingClientRect();
    return progress.left >= title.right && progress.top < title.bottom;
  }));
  await courseSearch.fill("skillshare");
  await courseList.locator('[data-id="course-b"]').waitFor();
  assert.equal(await courseList.locator('[data-id="course-a"]').count(), 0);
  await courseSearch.fill("algebra local");
  await courseList.getByRole("status").filter({hasText: "1 / 2 cursos"}).waitFor();
  assert.equal(await courseList.getByText("1 de 2 aprendidas", {exact: true}).count(), 1);
  await openCourse("course-a");
  assert.equal(await page.evaluate(() => document.activeElement.id), "course-heading");
  const lessonSearch = page.locator("#course-search");
  await lessonSearch.fill("geodes");
  const matches = page.locator(".course-search-group .course-lesson");
  assert.deepEqual(await matches.locator("span").allTextContents(), ["Mapa geodésico.pdf", "Guía geodésica.pdf"]);
  await page.getByRole("button", {name: "Guía geodésica.pdf Second lesson", exact: true}).press("Enter");
  const matchingMaterial = page.getByRole("article", {name: "Guía geodésica.pdf"});
  assert.equal(await matchingMaterial.evaluate(node => node === document.activeElement), true);
  assert.equal(await page.locator("#course-study-title").innerText(), "Second lesson");
  await lessonSearch.fill("");
  await selectLesson("first");
  await noteText.fill("First draft");
  await noteTime.fill("7.5");
  await selectLesson("second");
  assert.equal(await noteText.inputValue(), "");
  await noteText.fill("Second draft");
  await lessonSearch.fill("geodes");
  const openReading = page.getByRole("button", {name: "Abrir lectura", exact: true});
  await openReading.press("Enter");
  const courseReader = page.getByRole("dialog", {name: "Guía geodésica.pdf", exact: true});
  await courseReader.getByText("Página 2 / 3", {exact: true}).waitFor();
  assert.equal(await courseReader.locator("#inline-reader-heading").evaluate(heading => heading === document.activeElement), true);
  await page.keyboard.press("Escape");
  assert.equal(await courseReader.count(), 0);
  assert.equal(await openReading.evaluate(button => button === document.activeElement), true);
  assert.equal(await lessonSearch.inputValue(), "geodes");
  assert.equal(await noteText.inputValue(), "Second draft");
  await lessonSearch.fill("");
  await searchCourse("algebra campo", "Álgebra de campo", "Carpeta local");
  assert.equal(await noteText.inputValue(), "Second draft");
  await backToCourses.click();
  assert.equal(await courseSearch.inputValue(), "algebra local");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.id), "course-a");
  await courseSearch.fill("");
  await searchCourse("sonido skillshare", "Edición de sonido", "Skillshare");
  assert.equal(await noteText.inputValue(), "");
  assert.equal(await noteTime.inputValue(), "");
  const queueSelection = page.getByRole("region", {name: "Selección de descargas"});
  const guide = page.getByRole("checkbox", {name: "Seleccionar Guía de mezcla.pdf"});
  const queueReview = queueSelection.locator("summary");
  await guide.press("Space");
  await queueSelection.getByRole("button", {name: "Seleccionar descargas fallidas (2)"}).press("Enter");
  assert.equal(await queueReview.evaluate(element => element === document.activeElement && element.parentElement.open), true);
  assert.deepEqual(await queueSelection.locator("li > span").allTextContents(),
    ["Guía de mezcla.pdf", "Diseño de pistas.pdf", "Lista de revisión.pdf"]);
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "queue_course_assets").length), 0);
  await queueSelection.getByRole("button", {name: "Quitar selección"}).press("Enter");
  await guide.press("Space");
  await lessonSearch.fill("pausada");
  const selectMatches = page.getByRole("button", {name: "Seleccionar materiales encontrados", exact: true});
  assert.equal(await selectMatches.count(), 0);
  await lessonSearch.fill("diseno");
  await selectMatches.press("Enter");
  assert.deepEqual(await queueSelection.locator("li > span").allTextContents(), ["Guía de mezcla.pdf", "Diseño de pistas.pdf"]);
  assert.equal(await queueReview.evaluate(element => element === document.activeElement && element.parentElement.open), true);
  assert.equal(await lessonSearch.inputValue(), "diseno");
  await queueSelection.getByRole("button", {name: "Quitar selección"}).press("Enter");
  await lessonSearch.fill("");
  await guide.press("Space");
  await page.locator("#course-section-bulk > summary").click();
  await page.locator('#course-section-bulk [data-action="course-select-section"]').press("Enter");
  await queueSelection.getByText("200 materiales seleccionados", {exact: true}).waitFor();
  await queueSelection.getByText("Límite de 200 materiales alcanzado.", {exact: false}).waitFor();
  const batchNames = await queueSelection.locator("li > span").allTextContents();
  assert.equal(batchNames.length, 200);
  assert.equal(batchNames[0], "Guía de mezcla.pdf");
  assert.equal(batchNames.at(-1), "Material 199");
  assert.equal(await queueReview.evaluate(element => element === document.activeElement && element.parentElement.open), true);
  assert.equal(await queueSelection.getByRole("button", {name: "Añadir a la cola"}).isEnabled(), true);
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "queue_course_assets").length), 0);
  await queueSelection.getByRole("button", {name: "Quitar selección"}).press("Enter");
  await guide.press("Space");
  await selectLesson("mix");
  await page.getByRole("checkbox", {name: "Seleccionar Lista de revisión.pdf"}).press("Space");
  await queueReview.press("Enter");
  assert.deepEqual(await queueSelection.getByRole("heading").allTextContents(), ["UnitOther course lesson", "UnitMezcla final"]);
  await queueSelection.getByRole("button", {name: "Quitar Guía de mezcla.pdf", exact: true}).press("Enter");
  assert.equal(await queueReview.evaluate(element => element === document.activeElement && element.parentElement.open), true);
  assert.equal(await queueSelection.getByText("Guía de mezcla.pdf", {exact: true}).count(), 0);
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "queue_course_assets").length), 0);
  await queueSelection.getByRole("button", {name: "Añadir a la cola"}).click();
  await queueSelection.getByText("0 materiales seleccionados", {exact: true}).waitFor();
  assert.deepEqual(await page.evaluate(() => fixture.calls.find(call => call.cmd === "queue_course_assets").args.assetIds), ["review"]);
  await backToCourses.click();
  await openCourse("course-a");
  assert.equal(await noteText.inputValue(), "First draft");
  assert.equal(await noteTime.inputValue(), "7.5");
  await page.locator('#course-note button[type="submit"]').click();
  await page.waitForFunction(() => typeof fixture.finishNote === "function");
  await noteText.fill("Newer draft");
  await page.evaluate(() => fixture.finishNote());
  await page.locator(".course-note").getByText("First draft", {exact: true}).waitFor();
  assert.equal(await noteText.inputValue(), "Newer draft");
  await selectLesson("second");
  assert.equal(await noteText.inputValue(), "Second draft");

  await page.goto(base + "?course-refresh");
  await page.locator('button[data-page="platforms"]').click();
  await page.locator('.platform-shortcuts [data-action="open-courses"]').click();
  await page.locator('[data-action="course-open"][data-id="course-b"]').click();
  await page.getByRole("checkbox", {name: "Seleccionar Guía de mezcla.pdf"}).press("Space");
  await page.getByRole("checkbox", {name: "Seleccionar Diseño de pistas.pdf"}).press("Space");
  const refreshCourse = page.getByRole("button", {name: "Actualizar materiales"});
  await refreshCourse.press("Enter");
  const refreshedSelection = page.getByRole("region", {name: "Selección de descargas"});
  await refreshedSelection.getByText("1 material seleccionado", {exact: true}).waitFor();
  await refreshedSelection.getByText("Se retiró 1 marca al actualizar", {exact: true}).click();
  await page.locator("#course-removed-marks").getByText("Diseño de pistas.pdf", {exact: true}).waitFor();
  assert.deepEqual(await refreshedSelection.locator(".course-queue-group li > span").allTextContents(), ["Guía de mezcla.pdf"]);
  await refreshCourse.press("Enter");
  await page.getByRole("checkbox", {name: "Seleccionar Diseño de pistas.pdf"}).waitFor();
  assert.equal(await page.getByRole("checkbox", {name: "Seleccionar Diseño de pistas.pdf"}).isChecked(), false);
  assert.equal(await refreshedSelection.getByText("1 material seleccionado", {exact: true}).count(), 1);
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "queue_course_assets")), false);
  await page.getByRole("checkbox", {name: "Seleccionar Diseño de pistas.pdf"}).press("Space");
  await refreshedSelection.getByRole("button", {name: "Añadir a la cola"}).press("Enter");
  const queueResult = refreshedSelection.getByRole("heading", {name: "1 trabajo añadido · 1 trabajo vinculado de Descargas"});
  await queueResult.waitFor();
  assert.equal(await queueResult.evaluate(node => node === document.activeElement), true);
  await refreshedSelection.getByText("Consultar trabajos", {exact: true}).click();
  const reusedJob = refreshedSelection.getByRole("button", {name: "Ver en Descargas · Diseño de pistas.pdf"});
  await reusedJob.press("Enter");
  await page.getByRole("button", {name: "Volver al material", exact: true}).press("Enter");
  assert.equal(await reusedJob.evaluate(node => node === document.activeElement), true);

  await page.setViewportSize({width: 1180, height: 780});
  await page.goto(base + "?thumbnail");
  await page.evaluate(() => { fixture.pendingThumbnails = []; });
  await page.locator('button[data-page="library"]').click();
  const libraryClip = page.locator(".media-item").filter({hasText: "clip.mp4"});
  const libraryThumbnail = libraryClip.locator(".media-poster img");
  await page.waitForFunction(() => fixture.pendingThumbnails.length > 0);
  await libraryClip.locator(".media-details").click();
  const inspectorPoster = page.locator('.inspector-media-art[data-thumbnail-queued="true"]');
  await inspectorPoster.waitFor();
  assert.equal(await page.evaluate(() => fixture.pendingThumbnails.length), 1);
  await page.evaluate(() => {
    fixture.pendingThumbnails.forEach(resolve => resolve());
    delete fixture.pendingThumbnails;
  });
  await libraryThumbnail.waitFor();
  await inspectorPoster.locator("img").waitFor();
  await page.locator('[data-action="close-inspector"]:visible').click();
  const loadedPoster = await libraryThumbnail.elementHandle();
  const removeClip = libraryClip.getByRole("button", {name: "Quitar clip.mp4 de la biblioteca"});
  const confirmation = page.getByRole("dialog", {name: "¿Quitar de la biblioteca?"});
  await removeClip.press("Enter");
  await confirmation.getByText("clip.mp4", {exact: true}).waitFor();
  await page.keyboard.press("Escape");
  await confirmation.waitFor({state: "hidden"});
  assert.equal(await removeClip.evaluate(button => button === document.activeElement), true);
  await libraryClip.getByRole("checkbox").press("Space");
  assert.equal(await libraryThumbnail.evaluate((image, before) => image === before, loadedPoster), true);
  const removeSelection = page.locator(".selection-toolbar").getByRole("button", {name: "Quitar de la biblioteca…"});
  await removeSelection.click();
  await confirmation.getByText("clip.mp4", {exact: true}).waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "Cancelar");
  await page.keyboard.press("Escape");
  await confirmation.waitFor({state: "hidden"});
  assert.equal(await libraryClip.count(), 1);
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "remove_library").length), 0);
  await page.getByRole("button", {name: "Lista", exact: true}).click();
  assert.equal(await libraryThumbnail.evaluate((image, before) => image === before, loadedPoster), true);
  await page.locator(".media-list").getByRole("button", {name: "Quitar clip.mp4 de la biblioteca"}).click();
  await confirmation.getByRole("button", {name: "Quitar de la biblioteca", exact: true}).click();
  await libraryClip.waitFor({state: "detached"});
  await page.getByText("Quitado de la biblioteca. El archivo se conserva en el disco.", {exact: true}).waitFor();
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "remove_library").map(call => call.args.id)), ["clip"]);

  await page.setViewportSize({width: 900, height: 620});
  await page.goto(base + "?thumbnail");
  await page.locator('button[data-page="library"]').click();
  await page.locator('.media-details[data-id="clip"]').click();
  await page.locator('#detail-dialog[open] .inspector-media-art img').waitFor();
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "thumbnail" && call.args.id === "clip").length), 1);

  await page.goto(base + "?archive-playlist");
  const archiveAsset = url => new URL(url).pathname.endsWith("/personal-archives-ui.ts");
  assert.equal(await page.evaluate(() => performance.getEntriesByType("resource")
    .some(entry => new URL(entry.name).pathname.endsWith("/personal-archives-ui.ts"))), false);
  await page.locator('button[data-page="library"]').click();
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "personal_archive_list")), false);
  const archiveTab = page.locator('[data-action="library-section"][data-section="archives"]');
  let releaseModule;
  const heldModule = new Promise(resolve => { releaseModule = resolve; });
  const delayArchiveModule = async route => { await heldModule; await route.continue(); };
  await page.route(archiveAsset, delayArchiveModule);
  try {
    const requested = page.waitForRequest(request => archiveAsset(request.url()));
    await archiveTab.click();
    const moduleUrl = (await requested).url();
    await page.getByRole("status").getByText("Cargando Archivos personales…", { exact: true }).waitFor();
    await page.locator('[data-action="library-section"][data-section="files"]').click();
    releaseModule();
    await page.evaluate(url => import(url).then(() => {}), moduleUrl);
    assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "personal_archive_list")), false);
  } finally {
    releaseModule();
    await page.unroute(archiveAsset, delayArchiveModule);
  }
  await archiveTab.click();
  await page.locator('[data-action="archive-open"][data-id="spotify"]').click();
  await page.locator('[data-action="archive-category"][data-id="listening"]').click();
  const listeningEvents = page.locator(".archive-records .archive-record");
  await listeningEvents.filter({hasText: "Full track"}).getByText("Reproducción completa", {exact: true}).waitFor();
  assert.match(await listeningEvents.filter({hasText: "Full track"}).innerText(), /2:05/);
  assert.equal(await listeningEvents.filter({hasText: "Late start"}).getByText("Parcial, llegó al final", {exact: true}).count(), 1);
  assert.equal(await listeningEvents.filter({hasText: "End marker"}).getByText("Llegó al final", {exact: true}).count(), 1);
  assert.equal(await listeningEvents.filter({hasText: "Unknown end"}).locator(".archive-listening-outcome").count(), 0);
  await page.locator('[data-action="archive-category"][data-id="playlists"]').click();
  const archivePlaylist = page.locator('[data-action="archive-match"][data-id="evening"]');
  await page.locator("#archive-query").fill("Evening");
  await page.locator("#archive-query").press("Enter");
  await archivePlaylist.click();
  const playlistHeading = page.locator("#audio-import-heading");
  const backToArchive = page.getByRole("button", {name: "Volver a archivos personales", exact: true});
  await playlistHeading.waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.id), "audio-import-heading");
  await backToArchive.press("Enter");
  await archivePlaylist.waitFor();
  assert.equal(await archivePlaylist.evaluate(button => button === document.activeElement), true);
  assert.equal(await page.locator("#archive-query").inputValue(), "Evening");
  await archivePlaylist.press("Enter");
  const importQuery = page.getByRole("searchbox", {name: "Buscar en la lista"});
  const references = page.getByRole("checkbox", {name: "Solo referencias"});
  const importRows = page.locator(".audio-import-rows > li");
  await importQuery.fill("ultima directo");
  assert.equal(await importRows.count(), 1);
  assert.equal(await importRows.first().getAttribute("value"), "42");
  await page.getByText("Comparar ruta e identificador", {exact: true}).click();
  await page.getByText("La ruta y el identificador apuntan a grabaciones distintas.", {exact: false}).waitFor();
  assert.equal(await page.locator("#audio-match-41-original").isChecked(), true);
  assert.equal(await page.locator("#audio-import-match-41 .audio-match-candidate").count(), 2);
  await page.getByText("Coincide con la ruta", {exact: false}).waitFor();
  await page.getByText("Coincide con el identificador", {exact: false}).waitFor();
  await importQuery.fill("");
  await references.press("Space");
  assert.deepEqual(await importRows.evaluateAll(rows => rows.map(row => row.value)), [1, 42]);
  await page.locator("#audio-match-summary-0").click();
  assert.equal(await page.locator("#audio-match-0-original").isChecked(), true);
  await page.locator("#audio-match-0-file-live").check();
  await importQuery.fill("otro artista");
  assert.equal(await importRows.first().getAttribute("value"), "42");
  await importQuery.fill("sin coincidencia");
  await page.getByText("No hay entradas con este filtro.", {exact: true}).waitFor();
  await page.locator('[data-action="audio-import-review"]').click();
  await page.locator(".audio-list-entries").getByText("Song (live)", {exact: true}).waitFor();
  await page.locator("#audio-list-position-0").press("Enter");
  const position = page.getByRole("spinbutton", {name: "Mover a la posición"});
  assert.equal(await position.evaluate(input => input === document.activeElement), true);
  await position.fill("43");
  await position.press("Enter");
  assert.equal(await position.count(), 1);
  await position.fill("42");
  await position.press("Enter");
  assert.equal(await page.locator("#audio-list-title-41").innerText(), "Song (live)");
  assert.equal(await page.locator("#audio-list-position-41").evaluate(button => button === document.activeElement), true);
  await page.locator("#audio-list-up-41").press("Enter");
  assert.equal(await page.locator("#audio-list-title-40").innerText(), "Song (live)");
  assert.equal(await page.locator("#audio-list-up-40").evaluate(button => button === document.activeElement), true);
  await backToArchive.press("Enter");
  await archivePlaylist.waitFor();
  assert.equal(await archivePlaylist.evaluate(button => button === document.activeElement), true);
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "audio_playlist_save")), false);

  await page.locator('[data-action="archive-open"][data-id="private-fixture"]').click();
  await page.locator('[data-action="archive-category"][data-id="messages"]').click();
  const revealPrivate = page.getByRole("button", {name: "Mostrar categoría privada", exact: true});
  const hidePrivate = page.getByRole("button", {name: "Ocultar datos privados", exact: true});
  const privateMessage = page.getByRole("checkbox", {name: "Mensaje privado sintético", exact: true});
  const privateExport = page.getByRole("button", {name: "Guardar CSV privado", exact: true});
  await revealPrivate.waitFor();
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "personal_archive_records" && call.args.id === "private-fixture")), false);
  await revealPrivate.press("Enter");
  await page.locator("#archive-query").fill("sintético");
  await privateMessage.check();
  await page.locator("#archive-query").fill("otro");
  await page.locator("#archive-query").press("Enter");
  const otherMessage = page.getByRole("checkbox", {name: "Otro mensaje", exact: true});
  await otherMessage.check();
  const reviewArchiveSelection = page.getByRole("button", {name: "Solo seleccionados", exact: true});
  const exportArchiveSelection = page.getByRole("button", {name: "Exportar CSV", exact: true});
  await exportArchiveSelection.press("Enter");
  const privateReview = page.getByRole("region", {name: "Revisar CSV privado"});
  await privateReview.getByText("Mensajes · 2 registros", {exact: true}).waitFor();
  assert.equal(await privateReview.getByRole("heading").evaluate(node => node === document.activeElement), true);
  assert.equal(await privateMessage.isChecked(), true);
  assert.equal(await otherMessage.isChecked(), true);
  await page.keyboard.press("Escape");
  assert.equal(await privateReview.count(), 0);
  assert.equal(await reviewArchiveSelection.getAttribute("aria-pressed"), "false");
  assert.equal(await page.locator("#archive-query").inputValue(), "otro");
  assert.equal(await privateMessage.count(), 0);
  assert.equal(await otherMessage.isChecked(), true);
  assert.equal(await exportArchiveSelection.evaluate(node => node === document.activeElement), true);
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "personal_archive_export")), false);
  await exportArchiveSelection.press("Enter");
  assert.equal(await privateMessage.isChecked(), true);
  await otherMessage.press("Space");
  assert.equal(await otherMessage.count(), 0);
  assert.equal(await privateExport.count(), 0);
  assert.equal(await reviewArchiveSelection.evaluate(node => node === document.activeElement), true);
  await exportArchiveSelection.press("Enter");
  await privateReview.getByRole("button", {name: "Cancelar", exact: true}).press("Enter");
  assert.equal(await exportArchiveSelection.evaluate(node => node === document.activeElement), true);
  await exportArchiveSelection.press("Enter");
  await privateExport.waitFor();
  await hidePrivate.press("Enter");
  assert.equal(await revealPrivate.evaluate(button => button === document.activeElement), true);
  assert.equal(await privateMessage.count(), 0);
  assert.equal(await privateExport.count(), 0);
  assert.equal(await reviewArchiveSelection.count(), 0);
  await revealPrivate.click();
  await privateMessage.waitFor();
  assert.equal(await page.locator("#archive-query").inputValue(), "");
  assert.equal(await privateMessage.isChecked(), false);
  await page.getByRole("button", {name: "Añadir exportación", exact: true}).click();
  await page.getByRole("button", {name: "Cerrar formulario", exact: true}).click();
  await revealPrivate.waitFor();
  assert.equal(await privateMessage.count(), 0);

  await page.evaluate(() => { fixture.deferPrivateRecords = true; });
  await revealPrivate.click();
  await page.waitForFunction(() => Boolean(fixture.finishPrivateRecords));
  await hidePrivate.click();
  await page.evaluate(() => fixture.finishPrivateRecords());
  await page.waitForFunction(() => document.querySelector('[data-action="archive-reveal"]:enabled'));
  assert.equal(await privateMessage.count(), 0);

  const contents = page.getByText("Contenido de la exportación", {exact: true});
  await contents.press("Enter");
  const extend = page.getByRole("button", {name: "Ampliar importación", exact: true});
  await extend.press("Enter");
  await page.waitForFunction(() => document.activeElement?.id === "archive-choose");
  await page.getByText("LinkedIn · Cuenta de prueba · Archive", {exact: true}).waitFor();
  await page.locator("#archive-choose").press("Enter");
  await page.getByText("El archivo elegido pertenece a otra exportación.", {exact: false}).waitFor();
  assert.equal(await page.locator("#archive-import-form").count(), 0);
  await page.getByRole("button", {name: "Cerrar formulario", exact: true}).press("Enter");
  await page.waitForFunction(() => document.activeElement?.id === "archive-continue");
  await page.evaluate(() => { fixture.correctArchive = true; });
  await extend.press("Enter");
  await page.locator("#archive-choose").press("Enter");
  const categoriesToImport = page.locator('input[name="archive-category"]:checked');
  await categoriesToImport.first().waitFor();
  assert.deepEqual(await categoriesToImport.evaluateAll(inputs => inputs.map(input => input.value)), ["posts"]);
  assert.equal(await page.locator("#archive-account, #archive-destination").count(), 0);
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "personal_archive_choose").map(call => call.args.provider)), ["linkedin", "linkedin"]);
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "personal_archive_import")), false);
  await page.getByRole("button", {name: "Importar selección", exact: true}).press("Enter");
  await page.locator('[data-action="archive-category"][data-id="posts"]').waitFor();
  assert.equal(await page.locator('[data-action="archive-category"][data-id="messages"]').count(), 1);
  assert.deepEqual(await page.evaluate(() => fixture.calls.find(call => call.cmd === "personal_archive_import").args.selection), {
    account: "Cuenta de prueba", destination: "Archive", from: "", to: "", fingerprint: "linkedin-fingerprint",
    categories: ["posts"], sensitive: [],
  });

  await page.locator(".archive-provenance summary").press("Enter");
  const removeArchive = page.getByRole("button", {name: "Retirar importación", exact: true});
  await removeArchive.press("Enter");
  const removeReview = page.getByRole("region", {name: "Retirar importación"});
  const removeHeading = removeReview.getByRole("heading", {name: "Retirar importación"});
  await removeReview.getByText("8 KB en copias administradas", {exact: false}).waitFor();
  assert.equal(await removeHeading.evaluate(heading => heading === document.activeElement), true);
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "personal_archive_remove")), false);
  await removeReview.getByRole("button", {name: "Cancelar", exact: true}).press("Enter");
  assert.equal(await removeArchive.evaluate(button => button === document.activeElement), true);
  await removeArchive.press("Enter");
  await removeReview.getByRole("button", {name: "Retirar", exact: true}).press("Enter");
  await page.locator('[data-action="archive-open"][data-id="private-fixture"]').waitFor({state: "detached"});
  assert.equal(await page.locator('[data-action="archive-open"][data-id="spotify"]').count(), 1);
  assert.equal(await page.locator("#archive-title").evaluate(heading => heading === document.activeElement), true);
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "personal_archive_remove").map(call => call.args.id)), ["private-fixture"]);

  await page.goto(base + "?dubbing");
  await page.locator('button[data-page="tools"]').click();
  await page.locator('.tool-catalog [data-action="tool-catalog-group"][data-id="subtitles"]').click();
  await page.locator('.tool-catalog [data-action="tool-module"][data-id="dubbing"]').click();
  await page.locator("#translation-draft").selectOption("draft");
  const dubSample = page.locator("#dub-play-sample");
  await dubSample.click();
  await page.waitForFunction(() => Boolean(fixture.dubSample));
  await page.getByText("Preparando muestra de voz…", {exact: true}).waitFor();
  await page.evaluate(() => { fixture.cancelledDubSample = fixture.dubSample; });
  await page.locator('[data-action="dub-cancel"]').click();
  const cancellationId = await page.evaluate(() => fixture.cancelledDubSample.requestId);
  await page.waitForFunction(id => fixture.calls.some(call => call.cmd === "cancel_voice_request" && call.args.requestId === id), cancellationId);
  await page.locator("#dub-play-sample:enabled").waitFor();
  assert.equal(await page.locator(".dub-expanded [role=alert]").count(), 0);
  await page.waitForFunction(() => document.activeElement.id === "dub-play-sample");
  await dubSample.press("Enter");
  await page.waitForFunction(id => fixture.dubSample.requestId !== id, cancellationId);
  await page.evaluate(() => fixture.cancelledDubSample.reject("Late sample failure"));
  await page.getByText("Preparando muestra de voz…", {exact: true}).waitFor();
  assert.equal(await dubSample.isDisabled(), true);
  assert.equal(await page.locator(".dub-expanded [role=alert]").count(), 0);
  await page.evaluate(() => fixture.dubSample.resolve({
    wav: [82,73,70,70,38,0,0,0,87,65,86,69,102,109,116,32,16,0,0,0,1,0,1,0,64,31,0,0,128,62,0,0,2,0,16,0,100,97,116,97,2,0,0,0,0,0],
    duration: 5, segmentText: "Texto previo", truncated: false, fit: "tooLong", speechSeconds: 5, availableSeconds: 3.5,
  }));
  await page.locator('.dub-sample-feedback [data-fit="tooLong"]').getByText("Supera el tiempo disponible", {exact: true}).waitFor();
  const timingBars = page.locator(".dub-duration-row");
  assert.deepEqual(await timingBars.locator(".dub-duration-value").allTextContents(), ["3,50 s", "5,00 s"]);
  assert.deepEqual(await timingBars.locator(".dub-duration-track i").evaluateAll(bars => bars.map(bar => bar.style.width)), ["70%", "100%"]);
  await page.locator(".dub-sample-cue").getByText("Original cue", {exact: true}).waitFor();
  const savedSample = await page.locator("#dub-sample-slot audio").elementHandle();
  assert.ok(savedSample);
  const originalVideo = page.getByRole("button", {name: "Ver original en vídeo", exact: true});
  await originalVideo.press("Enter");
  await page.waitForFunction(() => {
    const video = document.getElementById("audio-engine");
    return video.dataset.localPlayer === "dub-video" && video.paused && Math.abs(video.currentTime - 12.25) < .1;
  });
  await page.locator('#playback-stage [data-stage-action="back"]').press("Enter");
  assert.equal(await savedSample.evaluate(player => player === document.querySelector("#dub-sample-slot audio") && player.paused), true);
  assert.equal(await originalVideo.evaluate(button => button === document.activeElement), true);
  await page.locator("#dub-video").selectOption("dub-video");
  await page.locator("#dub-mode").selectOption("mix");
  await page.locator("#dub-review-audio").click();
  await page.getByText("Revisando pistas del vídeo…", {exact: true}).waitFor();
  await page.evaluate(() => { fixture.cancelledDubTracks = fixture.dubTracks; });
  await page.locator('[data-action="dub-cancel"]').click();
  await page.waitForFunction(() => document.activeElement.id === "dub-review-audio");
  assert.equal(await page.locator(".dub-expanded [role=alert]").count(), 0);
  await page.locator("#dub-review-audio").press("Enter");
  await page.waitForFunction(() => fixture.calls.filter(call => call.cmd === "inspect_dub_video_audio").length === 2);
  await page.evaluate(() => fixture.cancelledDubTracks.resolve([{id: "stale", title: "Stale audio", language: "es", codec: "aac"}]));
  await page.getByText("Revisando pistas del vídeo…", {exact: true}).waitFor();
  assert.equal(await page.locator("#dub-original-audio").count(), 0);
  await page.evaluate(() => fixture.dubTracks.reject("Active track failure"));
  await page.locator(".dub-expanded [role=alert]").getByText("Active track failure", {exact: true}).waitFor();
  await page.evaluate(async () => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    const previous = fixture.state.jobs.find(job => job.id === "dub-result");
    await emit("job-update", {...previous, id: "dub-timing", runId: 1, createdAt: 3, updatedAt: 3,
      outputs: [], state: "error", error: {code: "dubbing_timing", technical: "DUB_TIMING 2", message: "Timing fixture"}});
  });
  const timingWarning = page.getByRole("region", {name: "1 segmento no cabe"});
  await timingWarning.getByRole("button", {name: "Ir a la muestra del segmento 2"}).press("Enter");
  assert.equal(await page.locator("#dub-cue").inputValue(), "2");
  await page.waitForFunction(() => document.activeElement?.id === "dub-play-sample");
  await dubSample.press("Enter");
  await page.waitForFunction(() => fixture.calls.filter(call => call.cmd === "dub_sample").at(-1)?.args.index === 1);
  await page.evaluate(() => fixture.dubSample.resolve({
    wav: [82,73,70,70,38,0,0,0,87,65,86,69,102,109,116,32,16,0,0,0,1,0,1,0,64,31,0,0,128,62,0,0,2,0,16,0,100,97,116,97,2,0,0,0,0,0],
    duration: 3, segmentText: "Segunda frase", truncated: false, fit: "tooLong", speechSeconds: 3, availableSeconds: 1.5,
  }));
  await page.getByRole("button", {name: "Editar este segmento", exact: true}).press("Enter");
  const editDubCue = page.getByRole("textbox", {name: "Traducción del segmento 2", exact: true});
  await editDubCue.waitFor();
  await page.waitForFunction(() => document.activeElement?.id === "translation-cue-1");
  await editDubCue.fill("Frase breve");
  await page.locator("#translation-save").press("Enter");
  await page.locator("#translation-save:disabled").waitFor();
  await page.getByRole("button", {name: "Volver a la muestra del segmento 2", exact: true}).press("Enter");
  await page.waitForFunction(() => document.activeElement?.id === "dub-play-sample");
  assert.equal(await page.locator("#dub-cue").inputValue(), "2");
  assert.equal(await timingWarning.count(), 0, "A new draft revision hides the prior timing warning");
  await dubSample.press("Enter");
  await page.waitForFunction(() => {
    const request = fixture.calls.filter(call => call.cmd === "dub_sample").at(-1)?.args;
    return request?.index === 1 && request.selection.revision === 2;
  });
  await page.locator('[data-action="dub-cancel"]').press("Enter");

  await page.locator('[data-action="translation-edit-draft"]').press("Enter");
  await page.getByRole("searchbox", {name: "Buscar segmentos"}).fill("third");
  const prepareCue = page.getByRole("button", {name: "Preparar muestra del segmento 2", exact: true});
  await editDubCue.fill("Otro texto");
  assert.equal(await prepareCue.isDisabled(), true);
  await editDubCue.fill("Frase breve");
  const samplesBefore = await page.evaluate(() => fixture.calls.filter(call => call.cmd === "dub_sample").length);
  await prepareCue.press("Enter");
  await page.waitForFunction(() => document.activeElement?.id === "dub-play-sample");
  assert.equal(await page.locator("#dub-cue").inputValue(), "2");
  const cuePreview = page.locator(".dub-sample-cue");
  assert.equal(await cuePreview.locator("time").innerText(), "00:00:17.000 – 00:00:18.500");
  assert.equal(await cuePreview.locator("p").innerText(), "Frase breve");
  assert.equal(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "dub_sample").length), samplesBefore);

  await page.goto(base + "?remove-playing");
  await page.locator('button[data-page="library"]').click();
  await page.locator("#audio-toggle").click();
  await page.waitForFunction(() => document.querySelector("#audio-engine").currentTime > 0);
  const savedQueue = () => page.evaluate(() => JSON.parse(localStorage.getItem("nabnab.playback.v1")).queue);
  const engine = page.locator("#audio-engine");
  const beforePlaylist = await savedQueue();
  const timeBeforePlaylist = await engine.evaluate(media => media.currentTime);
  const choosePlaylist = async (terms, name) => {
    await page.keyboard.press("Control+k");
    const search = page.getByRole("dialog", {name: "Buscar en nabnab"});
    const input = search.getByRole("combobox");
    await input.fill(terms);
    await search.getByRole("option", {name: `${name} Biblioteca · Audio Lista de audio`, exact: true}).waitFor();
    await input.press("Enter");
  };
  await choosePlaylist("seleccion nocturna", "Selección nocturna");
  const playlistTitle = page.getByRole("heading", {name: "Selección nocturna", exact: true});
  await playlistTitle.waitFor();
  assert.equal(await playlistTitle.evaluate(node => document.activeElement === node), true);
  assert.equal(await engine.evaluate(media => media.dataset.localPlayer), "playing");
  assert.equal(await engine.evaluate(media => media.paused), false);
  assert.ok(await engine.evaluate(media => media.currentTime) >= timeBeforePlaylist);
  assert.deepEqual(await savedQueue(), beforePlaylist);
  await page.getByRole("button", {name: "Editar lista", exact: true}).press("Enter");
  const playlistDraft = page.getByLabel("Nombre de la lista", {exact: true});
  await playlistDraft.fill("Borrador nocturno");
  await choosePlaylist("musica de manana", "Música de mañana");
  await page.getByText(/Termina la edición o revisión/).waitFor();
  assert.equal(await playlistDraft.inputValue(), "Borrador nocturno");
  await page.getByRole("button", {name: "Cancelar", exact: true}).press("Enter");
  await choosePlaylist("musica de manana", "Música de mañana");
  const queueTrack = page.locator(".audio-list-entries").getByRole("button", {name: "Reproducir a continuación", exact: true});
  await queueTrack.press("Enter");
  const moved = await savedQueue();
  assert.equal(moved.tracks[moved.order[moved.cursor + 1]], "following");
  assert.equal(moved.tracks.filter(id => id === "following").length, 1);
  assert.equal(await engine.evaluate(media => media.dataset.localPlayer), "playing");
  assert.equal(await engine.evaluate(media => media.paused), false);
  await page.locator('[data-action="library-section"][data-section="files"]').press("Enter");
  const removeFile = async id => {
    const row = page.locator(".media-item").filter({hasText: id + ".wav"});
    await row.getByRole("checkbox").check();
    await page.locator('.selection-toolbar [data-action="remove-media"]').click();
    await page.locator('[data-action="confirm-remove-media"]').click();
    await row.waitFor({state: "hidden"});
  };
  await removeFile("queued");
  assert.deepEqual(await savedQueue(), {tracks: ["following", "playing"], order: [1, 0], cursor: 0});
  assert.equal(await engine.evaluate(media => media.paused), false);
  await removeFile("playing");
  assert.deepEqual((await savedQueue()).tracks, ["following"]);
  assert.equal(await engine.evaluate(media => media.dataset.localPlayer), "following");
  assert.equal(await engine.evaluate(media => media.paused), true);
  await removeFile("following");
  assert.equal(await savedQueue(), null);
  assert.equal(await engine.getAttribute("src"), null);

  await page.goto(base + "?stems-listening");
  await page.locator("#audio-toggle").click();
  await page.waitForFunction(() => document.querySelector("#audio-engine").currentTime > 0);
  const stemsModule = url => new URL(url).pathname.endsWith("/stems-ui.ts");
  assert.equal(await page.evaluate(() => performance.getEntriesByType("resource")
    .some(entry => new URL(entry.name).pathname.endsWith("/stems-ui.ts"))), false);
  await page.locator('button[data-page="tools"]').click();
  await page.locator('.tool-catalog [data-action="tool-catalog-group"][data-id="audio"]').click();
  const stemsRequested = page.waitForRequest(request => stemsModule(request.url()));
  await page.locator('.tool-catalog [data-action="tool-module"][data-id="stems"]').click();
  await stemsRequested;
  const stemsPicker = page.locator("#stems-picker-toggle");
  await stemsPicker.press("Enter");
  const stemsSearch = page.locator("#stems-query");
  assert.equal(await stemsSearch.evaluate(input => input === document.activeElement), true);
  await stemsSearch.fill("source");
  const stemsChoice = page.getByRole("button", {name: "source.wav", exact: true});
  await stemsChoice.locator('.tool-poster[data-kind="record"]').waitFor();
  await stemsChoice.press("Enter");
  assert.equal(await stemsPicker.getAttribute("aria-expanded"), "false");
  assert.equal(await stemsPicker.evaluate(button => button === document.activeElement), true);
  await page.locator(".tool-current").getByText("source.wav", {exact: true}).waitFor();
  const publishedSet = page.locator("#stems-published-set");
  assert.equal(await publishedSet.inputValue(), "stems-newer");
  await page.locator("#stems-listen-vocals-newer").click();
  await page.waitForFunction(() => document.getElementById("audio-engine").currentTime > 0);
  await page.locator("#audio-toggle").click();
  const media = page.locator("#audio-engine");
  await media.evaluate(element => { element.currentTime = 4; });
  await publishedSet.selectOption("stems-older");
  await page.waitForFunction(() => {
    const element = document.getElementById("audio-engine");
    return element.dataset.localPlayer === "vocals-older" && Math.abs(element.currentTime - 4) < 0.1 && element.paused;
  });
  assert.equal(await page.locator("#stems-listen-vocals-older").getAttribute("aria-pressed"), "true");
  await page.getByRole("button", {name: "Volver a mi cola", exact: true}).click();
  await page.waitForFunction(() => document.getElementById("audio-engine").dataset.localPlayer === "stems-library");
  await page.getByRole("button", {name: "Generar muestra", exact: true}).click();
  const sampleTransport = page.locator("#stems-play");
  const sampleCursor = page.locator("#stems-position");
  await sampleTransport.click();
  await page.waitForFunction(() => Number(document.getElementById("stems-position").value) > 0.1);
  assert.equal(await page.locator("#audio-engine").evaluate(media => media.paused), true);
  const samplePosition = Number(await sampleCursor.inputValue());
  const vocalLane = page.locator('.stems-lane[data-index="1"]');
  const vocalLaneElement = await vocalLane.elementHandle();
  const fadeStart = await page.evaluate(() => window.stemFades.length);
  await vocalLane.press("Enter");
  assert.equal(await vocalLane.getAttribute("aria-pressed"), "true");
  assert.equal(await vocalLaneElement.evaluate(lane => lane === document.activeElement), true);
  assert.ok(Number(await sampleCursor.inputValue()) >= samplePosition);
  const instrumentalLane = page.locator('.stems-lane[data-index="2"]');
  await instrumentalLane.press("Enter");
  assert.equal(await vocalLane.getAttribute("aria-pressed"), "false");
  assert.equal(await instrumentalLane.getAttribute("aria-pressed"), "true");
  const fades = await page.evaluate(start => window.stemFades.slice(start), fadeStart);
  assert.deepEqual(fades.map(fade => fade.target), [0, 1, 0, 0, 0, 1]);
  assert.ok(fades.every(fade => fade.constant === 0.005));
  for (const group of [fades.slice(0, 3), fades.slice(3)]) assert.equal(new Set(group.map(fade => fade.time)).size, 1);
  const scrub = await sampleCursor.boundingBox();
  assert.ok(scrub);
  await sampleCursor.click({position: {x: scrub.width / 2, y: scrub.height / 2}});
  await page.waitForFunction(() => Number(document.getElementById("stems-position").value) >= 3.9);
  await page.locator("#audio-toggle").press("Enter");
  await page.locator('#stems-play').getByText("Reproducir", {exact: true}).waitFor();
  const pausedPosition = Number(await sampleCursor.inputValue());
  assert.ok(pausedPosition >= 3.9 && pausedPosition < 6);
  assert.equal(await page.locator("#audio-engine").evaluate(media => media.paused), false);
  await sampleTransport.press("Enter");
  await page.waitForFunction(position => Number(document.getElementById("stems-position").value) > position + 0.1, pausedPosition);
  assert.equal(await page.locator("#audio-engine").evaluate(media => media.paused), true);
  const repeatSample = page.getByRole("button", {name: "Repetir muestra", exact: true});
  await repeatSample.press("Enter");
  assert.equal(await repeatSample.getAttribute("aria-pressed"), "true");
  await sampleCursor.evaluate(slider => {
    slider.valueAsNumber = Number(slider.max) - 0.25;
    slider.dispatchEvent(new Event("input", {bubbles: true}));
  });
  await page.waitForFunction(() => Number(document.getElementById("stems-position").value) < 1);
  assert.equal(await sampleTransport.getByText("Pausar", {exact: true}).count(), 1);
  assert.equal(await instrumentalLane.getAttribute("aria-pressed"), "true");
  await repeatSample.press("Enter");
  assert.equal(await repeatSample.getAttribute("aria-pressed"), "false");
  const exportStems = page.getByRole("button", {name: "Exportar pistas", exact: true});
  await exportStems.press("Enter");
  const stemsJob = page.locator(".stems-job");
  await stemsJob.getByRole("status").getByText("Pendiente").waitFor();
  const inspectStems = stemsJob.getByRole("button", {name: "Ver en Descargas"});
  assert.equal(await inspectStems.evaluate(button => button === document.activeElement), true);
  assert.equal(await sampleTransport.getByText("Pausar", {exact: true}).count(), 1);
  assert.equal(await instrumentalLane.getAttribute("aria-pressed"), "true");
  assert.equal(await page.evaluate(() => {
    const queued = fixture.calls.find(call => call.cmd === "queue_stems");
    return fixture.calls.some(call => call.cmd === "stems_release" && call.args.previewId === queued.args.previewId);
  }), true);
  await page.getByRole("button", {name: "Generar muestra", exact: true}).click();
  await sampleTransport.waitFor();
  assert.equal(await exportStems.isDisabled(), true);
  const cancelExport = stemsJob.getByRole("button", {name: "Cancelar exportación", exact: true});
  await cancelExport.press("Enter");
  await stemsJob.getByRole("status").getByText("Cancelado").waitFor();
  assert.equal(await cancelExport.count(), 0);
  assert.equal(await inspectStems.evaluate(button => button === document.activeElement), true);
  assert.equal(await exportStems.isEnabled(), true);
  assert.equal(await sampleTransport.isVisible(), true);
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "job_action").map(call => call.args)),
    [{ids: ["stems-export-fixture-1"], action: "cancel"}]);
  await exportStems.press("Enter");
  await stemsJob.getByRole("status").getByText("Pendiente").waitFor();
  await page.getByRole("button", {name: "Generar muestra", exact: true}).click();
  await sampleTransport.waitFor();
  await page.evaluate(async () => {
    const { emit } = await import("/node_modules/@tauri-apps/api/event.js");
    const pending = fixture.state.jobs.find(job => job.id === "stems-export-fixture-2");
    const job = {...pending, state: "error", updatedAt: pending.updatedAt + 1, error: {code: "fixture", message: "Fallo de separación de prueba."}};
    await emit("job-update", job);
  });
  await stemsJob.getByText("Fallo de separación de prueba.").waitFor();
  await page.waitForFunction(() => document.getElementById("stems-export")?.matches(":enabled"));
  await inspectStems.press("Enter");
  const closeStemsDetails = page.locator('[data-action="close-inspector"]');
  await closeStemsDetails.waitFor();
  await page.waitForFunction(() => document.activeElement?.matches('[data-action="close-inspector"]'));
  await closeStemsDetails.press("Enter");
  await page.locator('button[data-page="home"]').click();
  await sampleTransport.waitFor({state: "hidden"});
  assert.equal(await page.locator("#audio-engine").evaluate(media => media.paused), true);
  assert.ok(await page.evaluate(() => fixture.calls.some(call => call.cmd === "stems_release")));

  await page.goto(base + "?arxiv");
  await page.locator('button[data-page="platforms"]').click();
  await page.locator('[data-action="open-fileSources"][data-id="arxiv"]').click();
  await page.locator("#file-source-url").fill("https://arxiv.org/abs/2506.08399");
  await page.locator("#file-source-url").press("Enter");
  const newerVersion = page.getByRole("checkbox", {name: /^Versión 2 ·/});
  const localArxiv = page.getByRole("button", {name: "Abrir copia de la versión 1"});
  const arxivReader = page.getByRole("region", {name: "Lector local"});
  await newerVersion.check();
  await localArxiv.press("Enter");
  await arxivReader.getByText("Página 2 / 3", {exact: true}).waitFor();
  await page.getByRole("dialog", {name: "2506.08399v1.pdf", exact: true}).waitFor();
  assert.ok(await arxivReader.evaluate(node => node.closest("dialog").clientWidth > 700));
  assert.equal(await page.evaluate(() => document.activeElement.id), "inline-reader-heading");
  await page.getByRole("button", {name: "Cerrar detalles", exact: true}).press("Enter");
  await arxivReader.waitFor({state: "hidden"});
  assert.equal(await newerVersion.isChecked(), true);
  assert.equal(await localArxiv.evaluate(button => button === document.activeElement), true);
  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-action="library-section"][data-section="sources"]').click();
  await page.locator('[data-action="source-open"][data-id="arxiv-follow"]').click();
  await page.locator("#source-item-filter").selectOption("downloaded");
  const followedCopy = page.getByRole("button", {name: "Abrir copia", exact: true});
  await followedCopy.press("Enter");
  await arxivReader.getByText("Página 2 / 3", {exact: true}).waitFor();
  await page.keyboard.press("Escape");
  await arxivReader.waitFor({state: "hidden"});
  assert.equal(await page.locator("#source-item-filter").inputValue(), "downloaded");
  assert.equal(await followedCopy.evaluate(button => button === document.activeElement), true);
  assert.deepEqual(await page.evaluate(() => fixture.calls.filter(call => call.cmd === "document_page").map(call => call.args)),
    [{id: "arxiv-local", page: 2}, {id: "arxiv-local", page: 2}]);
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "open_media")), false);

  for (const [fixture, id, url] of [
    ["arxiv", "arxiv-local", "https://arxiv.org/abs/2506.08399v1"],
    ["zenodo-copy", "zenodo-local", "https://zenodo.org/records/123"],
  ]) {
    await page.goto(base + "?" + fixture);
    await page.locator('button[data-page="library"]').click();
    await page.locator(`[data-action="inspect-media"][data-id="${id}"]`).click();
    const origin = page.getByRole("button", {name: "Consultar origen", exact: true});
    await origin.press("Enter");
    const back = page.getByRole("button", {name: "Volver a Biblioteca", exact: true});
    await page.locator(".file-source-result-heading h2").waitFor();
    assert.equal(await page.evaluate(() => window.fixture.calls.find(call => call.cmd === "public_source_inspect").args.url), url);
    assert.equal(await page.evaluate(() => window.fixture.calls.some(call => call.cmd === "queue_public_files")), false);
    await back.press("Enter");
    await origin.waitFor();
    assert.equal(await origin.evaluate(button => button === document.activeElement), true);
  }

  await page.goto(base + "?zenodo-copy");
  await page.evaluate(() => { fixture.paginateZenodo = true; });
  await page.locator('button[data-page="platforms"]').click();
  await page.locator('[data-action="open-fileSources"][data-id="zenodo"]').click();
  await page.locator("#file-source-url").fill("https://zenodo.org/records/123");
  await page.locator("#file-source-url").press("Enter");
  const zenodoOrder = page.getByRole("combobox", {name: "Orden de archivos cargados"});
  const zenodoRows = page.locator("[data-file-source-select]");
  const zenodoFile = name => page.locator(`[data-file-source-select="zenodo:123:${name}.csv"]`);
  const zenodoRowNames = () => zenodoRows.evaluateAll(rows => rows.map(row => row.dataset.fileSourceSelect));
  await zenodoOrder.selectOption("smallest");
  assert.equal(await zenodoOrder.evaluate(control => control === document.activeElement), true);
  await zenodoFile("small").check();
  await page.getByRole("button", {name: "Cargar más", exact: true}).press("Enter");
  await zenodoFile("large").waitFor();
  assert.equal(await zenodoFile("large").evaluate(control => control === document.activeElement), true);
  assert.deepEqual(await zenodoRowNames(), ["zenodo:123:small.csv", "zenodo:123:large.csv", "zenodo:123:unknown.csv"]);
  await zenodoOrder.selectOption("largest");
  assert.deepEqual(await zenodoRowNames(), ["zenodo:123:large.csv", "zenodo:123:small.csv", "zenodo:123:unknown.csv"]);
  await page.getByRole("button", {name: "Solo seleccionados", exact: true}).click();
  assert.deepEqual(await zenodoRowNames(), ["zenodo:123:small.csv"]);
  assert.equal(await zenodoFile("small").isChecked(), true);

  await page.goto(base + "?zenodo-copy");
  await page.locator('button[data-page="library"]').click();
  await page.locator('[data-action="inspect-media"][data-id="zenodo-local"]').click();
  const verifyLibrary = page.getByRole("button", {name: "Verificar archivo", exact: true});
  const cancelVerification = page.getByRole("button", {name: "Cancelar verificación", exact: true});
  const libraryVerification = page.locator("[data-library-verification]");
  await verifyLibrary.press("Enter");
  await page.waitForFunction(() => fixture.libraryChecks.length === 1);
  assert.equal(await cancelVerification.evaluate(button => button === document.activeElement), true);
  await cancelVerification.press("Enter");
  await libraryVerification.filter({hasText: "Verificación cancelada."}).waitFor();
  await page.waitForFunction(() => fixture.calls.some(call => call.cmd === "cancel_file_source_inspection" &&
    call.args.requestId === fixture.libraryChecks[0].requestId));
  assert.equal(await verifyLibrary.evaluate(button => button === document.activeElement), true);
  await verifyLibrary.press("Enter");
  await page.waitForFunction(() => fixture.libraryChecks.length === 2);
  await page.evaluate(() => fixture.libraryChecks[0].resolve(true));
  await libraryVerification.filter({hasText: "Comprobando el archivo local…"}).waitFor();
  await page.evaluate(() => fixture.libraryChecks[1].resolve(false));
  await libraryVerification.filter({hasText: "El archivo cambió desde que se guardó."}).waitFor();
  await verifyLibrary.press("Enter");
  await page.waitForFunction(() => fixture.libraryChecks.length === 3);
  await page.evaluate(() => fixture.libraryChecks[2].resolve(true));
  await libraryVerification.filter({hasText: "Coincide con el archivo guardado."}).waitFor();
  await page.getByRole("button", {name: "Cerrar detalles", exact: true}).press("Enter");
  const openDataset = async () => {
    await page.locator('button[data-page="platforms"]').click();
    await page.locator('[data-action="open-fileSources"][data-id="zenodo"]').click();
    await page.locator("#file-source-url").fill("https://zenodo.org/records/123");
    await page.locator("#file-source-url").press("Enter");
  };
  const verifyCopy = page.getByRole("button", {name: "Verificar copia de large.csv", exact: true});
  await openDataset();
  await verifyCopy.click();
  await page.waitForFunction(() => fixture.copyChecks.length === 1);
  await page.locator('button[data-page="home"]').click();
  await page.waitForFunction(() => fixture.calls.some(call => call.cmd === "cancel_file_source_inspection" &&
    call.args.requestId === fixture.copyChecks[0].requestId));
  await openDataset();
  await verifyCopy.click();
  await page.waitForFunction(() => fixture.copyChecks.length === 2);
  await page.evaluate(() => fixture.copyChecks[0].resolve(false));
  await page.getByText("Comprobando el archivo local…", {exact: true}).waitFor();
  assert.equal(await page.getByText("El checksum es distinto.", {exact: true}).count(), 0);
  await page.evaluate(() => fixture.copyChecks[1].resolve(true));
  await page.getByText("El checksum coincide.", {exact: true}).waitFor();
  assert.equal(await verifyCopy.evaluate(button => button === document.activeElement), true);
  assert.equal(await page.evaluate(() => fixture.calls.some(call => call.cmd === "queue_public_files")), false);

  await page.goto(base + "?palette-ranking");
  await page.setViewportSize({width: 900, height: 620});
  const searchTrigger = page.locator('[data-action="open-palette"]');
  const palette = page.getByRole("dialog", {name: "Buscar en nabnab"});
  const query = palette.getByRole("combobox");
  await searchTrigger.focus();
  await page.keyboard.press("Control+k");
  await query.fill("seccion biblioteca");
  await palette.getByRole("option", {name: "Biblioteca Sección"}).waitFor();
  const title = await page.evaluate(() => fixture.paletteTitle);
  await query.fill(title.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase());
  await palette.getByRole("status").filter({hasText: "80 resultados"}).waitFor();
  const exactMatch = palette.getByRole("option").first();
  assert.equal(await exactMatch.locator("strong").textContent(), title);
  assert.equal(await exactMatch.getAttribute("aria-selected"), "true");
  assert.equal(await exactMatch.locator("strong").evaluate(label => Math.round(label.clientHeight / parseFloat(getComputedStyle(label).lineHeight))), 2);
  await query.press("ArrowDown");
  assert.equal(await palette.getByRole("option").nth(1).getAttribute("aria-selected"), "true");
  await query.press("ArrowUp");
  assert.equal(await query.getAttribute("aria-activedescendant"), await exactMatch.getAttribute("id"));
  const searchText = palette.getByRole("button", {name: "Buscar en texto", exact: true});
  await searchText.press("Enter");
  await palette.getByRole("status").filter({hasText: "2 resultados"}).waitFor();
  assert.equal(await searchText.getAttribute("aria-pressed"), "true");
  await palette.getByRole("option").filter({hasText: /Atlantic briefing\.mp4 · 0:05/}).waitFor();
  await palette.getByRole("option").filter({hasText: "Texto del escaneo"}).waitFor();
  assert.equal(await query.evaluate(input => input === document.activeElement), true);
  await searchText.press("Enter");
  await query.fill("Final archive");
  const byFolder = palette.getByRole("option").filter({hasText: title});
  await byFolder.waitFor();
  assert.equal(await byFolder.locator(".palette-path").getAttribute("title"), "C:/Downloads/Final archive/");
  await query.press("Escape");
  await palette.waitFor({state: "hidden"});
  assert.equal(await searchTrigger.evaluate(trigger => trigger === document.activeElement), true);
  await page.keyboard.press("Control+k");
  await query.fill(title);
  await query.press("Enter");
  await page.locator(".inspector-body h2").filter({hasText: title}).waitFor();

  await page.goto(base + "?home-motion");
  await page.waitForFunction(() => homeFrames > 3 && fixture.homeWindowPolls > 0);
  await page.waitForFunction(() => fieldFrames > 2);
  assert.equal(await page.locator(".field-strands").count(), 0);
  const rendererStarts = await page.evaluate(() => homeRendererStarts);
  const lastVisiblePoll = await page.evaluate(() => {
    fixture.homeMinimized = true;
    return fixture.homeWindowPolls;
  });
  await page.waitForFunction(polls => fixture.homeWindowPolls > polls, lastVisiblePoll);
  const pausedFrames = await page.evaluate(() => homeFrames);
  await page.waitForFunction(polls => fixture.homeWindowPolls >= polls + 3, lastVisiblePoll);
  assert.equal(await page.evaluate(() => homeFrames), pausedFrames);
  await page.evaluate(() => { fixture.homeMinimized = false; });
  await page.waitForFunction(frames => homeFrames > frames + 2, pausedFrames);
  await page.locator('button[data-page="library"]').click();
  const backgroundFrames = await page.evaluate(() => homeFrames);
  await page.waitForFunction(start => performance.now() - start > 550, await page.evaluate(() => performance.now()));
  assert.equal(await page.evaluate(() => homeFrames), backgroundFrames);
  const rail = page.getByRole("navigation", {name: "Navegación principal", exact: true});
  const appearance = () => rail.evaluate(element => {
    const style = getComputedStyle(element);
    return {tint: style.backgroundColor, blur: style.backdropFilter};
  });
  const collapsed = await appearance();
  await page.mouse.move(400, 40);
  await rail.getByRole("button", {name: "Biblioteca", exact: true}).hover();
  await page.waitForFunction(() => document.querySelector(".sidebar")?.offsetWidth === 200);
  const expanded = await appearance();
  assert.deepEqual(expanded, collapsed);
  assert.equal(expanded.blur, "none");
  assert.equal(expanded.tint, "rgba(0, 0, 0, 0)");
  const field = page.locator("#field");
  assert.ok(await field.evaluate(canvas => Number(getComputedStyle(canvas).opacity)) >= 0.4);
  await page.emulateMedia({contrast: "more"});
  await page.waitForFunction(() => getComputedStyle(document.getElementById("field")).opacity === "0");
  assert.match((await appearance()).tint, /^rgb\(/);
  await page.emulateMedia({contrast: null});
  await page.locator('button[data-page="home"]').click();
  await page.waitForFunction(frames => homeFrames > frames + 2, backgroundFrames);
  assert.equal(await page.evaluate(() => homeRendererStarts), rendererStarts);
  await page.emulateMedia({reducedMotion: "reduce"});
  await page.waitForFunction(start => performance.now() - start > 100, await page.evaluate(() => performance.now()));
  const staticFrames = await page.evaluate(() => homeFrames);
  const staticField = await page.evaluate(() => fieldFrames);
  await page.waitForFunction(start => performance.now() - start > 550, await page.evaluate(() => performance.now()));
  assert.equal(await page.evaluate(() => homeFrames), staticFrames);
  assert.equal(await page.evaluate(() => fieldFrames), staticField);

  assert.deepEqual(errors, []);
  console.log("Social downloads, source and archive reviews, arXiv reading, Zenodo checksum cancellation, image comparisons, stem sample playback and cancellation, cache controls, course notes, library removal and playback, archive playlists, dubbing cancellation, and home motion passed.");
} finally {
  await browser.close();
}
