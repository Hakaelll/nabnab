<h1><img src="docs/brand/github-banner.webp" alt="nabnab"></h1>

nabnab is a Windows desktop app for downloading media and documents, organizing files where they already live, and playing or editing them locally. Downloads and local processing share a queue. Finished files appear in your library.

[Download the Windows x64 installer](https://github.com/Hakaelll/nabnab/releases/latest) · [Run from source](#run-from-source) · [Browse supported platforms](docs/PLATFORMS.md) · [See the Home screen](docs/brand/home.webp)

While nabnab is open, press **Ctrl + Space** to paste a link, an arXiv identifier, or a Zenodo record ID or DOI into a small desktop launcher. The source appears beside a recognized identifier. Press **Enter** to review it in nabnab or **Esc** to dismiss the launcher. [Desktop launcher](docs/quick-link.webp)

## Get started

The unsigned Windows installer requires WebView2. Upgrading from ytnabber keeps your installation folder and app data. This README describes the current `main` branch. Check the release notes for the features bundled in the installer. [Release notes](docs/releases/0.4.0.md) · [Migration guide](docs/MIGRATION.md)

1. Paste a link in **Home** or import a list of links from a `.txt` file. Use **Shift + Enter** to add another line. Choose an [output profile](docs/brand/profiles.webp) after analysis, or clear the input to cancel the lookup.
2. Click **Download** or **Add to queue**. Follow the job in **Downloads**. Verified outputs appear in **Library**.
3. To add files you already have, open **Library** and import files or folders in place. Double-click a media file to open it.
4. Open [**Tools**](docs/brand/tools.webp) to convert, trim, or process a file. Use **Choose from library** to [preview your files](docs/brand/inputs.webp) before editing. The queue writes a new output and keeps the source file.

In the current `main` build, Library and Tools share a video preview chosen from a short sample near the start of the clip. This helps with blank opening frames. If sampling fails, nabnab tries the first frame. The 0.4.0 installer still uses the first frame.

The Home animation pauses when you leave Home or minimize nabnab. Use **Settings → Appearance** to reduce motion or switch to opaque surfaces.

After a restart, interrupted jobs are paused for review. Choose **Retry** to run a job again or **Resume** when a supported server copy has saved bytes. nabnab creates a separate output if a file already exists. [Download profiles and formats](docs/PLATFORMS.md) · [Local tools](docs/TOOLS.md)

In **Downloads**, a transfer shows the bytes received and the reported speed. The total appears when the source provides it. The queue and job details also show measured progress for local jobs that report it, such as narration and portable collection imports. Jobs waiting for a processing slot show their waiting status. [Progress in job details](docs/download-inspector-progress.webp)

To give a queued download its own destination, open **Downloads → Details → Change folder** before its first attempt. The folder applies to that job. [Change a download folder](docs/change-download-folder.png)

To remove a file from **Library → Files**, select its checkbox or open its **Details**, then choose **Remove from library…** and confirm. The file stays in its original location and can be imported again.

In **Details**, choose **Verify file** to compare the current contents with the SHA-256 nabnab recorded when it saved the file. The result appears in the inspector. You can cancel the check at any time. [File verification](docs/library-file-verification.png)

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| **Ctrl + K** | Find tools, courses, and files by name or folder. Choose **Search text** to find phrases in subtitles, articles, and OCR text. |
| **↑** / **↓** | Adjust volume by five percentage points when a playback button has focus. |
| **Arrow keys** on the progress slider | Seek five seconds. Use **Home** and **End** to jump to the beginning or end. |
| **Ctrl + Shift + M** | Open or focus the floating player with audio or video loaded, even while nabnab is minimized. |
| **Alt + mouse wheel** | Browse the audio queue in Quick Skip, even while nabnab is minimized. Release **Alt** to play the selected track or press **Esc** to cancel. |

The shortcuts are listed in **Settings → General → Desktop shortcuts**. [Playback controls](docs/playback.md) · [Audio mini player](docs/playback/mini-audio.png) · [Video mini player](docs/playback/mini-video.png) · [Quick Skip](docs/playback/quick-skip-desktop.png)

## Sources and courses

On Windows, the taskbar button shows download progress even while nabnab is minimized. The indicator combines active downloads by bytes when the download engines report their sizes. It switches to indeterminate during preparation, conversion, or verification and clears when no download is active.

- **Research.** Compare arXiv PDF versions and open each version's abstract, authors, and reported license. In Zenodo, use **Local copy** to find the files you still need, sort the loaded files by size, or check a saved file with **Verify copy**. Follow public Zenodo communities in **Library → Sources**. [Research sources](docs/RESEARCH-SOURCES.md) · [arXiv version details](docs/arxiv-version-details.png) · [Zenodo copy verification](docs/zenodo-copy-check.png)
- **Audiobooks.** Browse LibriVox editions, combine language and reader filters with local availability, and select the missing chapters in the results. [LibriVox workflow](docs/RESEARCH-SOURCES.md) · [Missing chapters](docs/librivox-missing-chapters.png)
- **Media and subscriptions.** Review individual gallery and social attachments, follow podcast RSS feeds, and import or export OPML subscriptions. The BitTorrent workflow offers file selection and requires explicit P2P consent. Telegram attachment selection requires the optional TDLib component and an authorized account. [Sources and tools](docs/EXPANSION.md) · [Podcasts](docs/PODCASTS.md)
- **Personal servers.** Browse Nextcloud, WebDAV, SFTP, or a network folder that Windows can access. From a local copy in Library, choose **Find source reference** to open the saved reference for that version. In **Downloads**, pause supported WebDAV and mounted-folder copies, then resume or discard the saved bytes, including after a restart. Use **Review version** to compare a changed file with the version requested. [Personal servers](docs/PERSONAL-SERVERS.md) · [Recovered WebDAV copy](docs/personal-server-recovered.png)

### Study offline

Open **Platforms → Courses** to organize lessons and keep notes, progress, and playback position together. Create an outline for Rocketseat, Domestika, or Skillshare. Save an official Domestika or Rocketseat classroom lesson link to open that lesson in your browser session. Use **Link audio or video** to attach a saved recording. Skillshare can also review supported direct attachment links. [Courses guide](docs/COURSES.md) · [Link a recording](docs/course-lesson-recording.png)

Search by unit, lesson, or attachment name, including in collapsed units. Choose **Open reading** to read a saved PDF or EPUB in the lesson and return to your note draft when you close it. The course can resume an unfinished audio or video lesson from its saved position after a restart. Use **Locate file** to recover a moved attachment. [Course search](docs/course-search.png) · [Lesson resume](docs/course-resume.png) · [Moved material](docs/course-moved-material.png)

Udemy, Hotmart, and Kiwify use separate authorized connections. With a Coursera Business organization token, you can import modules, lessons, and material names. nabnab follows supported continuation links and shows **Partial outline** if it cannot reach the end. [Courses and provider limits](docs/COURSES.md) · [Coursera outline status](docs/course-coursera-pagination.png)

## Library and playback

- **Music.** Browse by artist, album, or genre. Play an album or playlist, or queue it next while the current song keeps playing. Import M3U, M3U8, PLS, or CSV playlists and match their entries to local tracks. Compare durations and file paths and listen to candidates before choosing. Open local LRC lyrics during playback. [Audio Library](docs/AUDIO-LIBRARY.md) · [Playlist controls](docs/audio-playlist-playback.png)
- **Audiobook playback.** Open a LibriVox book or local M4B from the Bookshelf. The LibriVox edition shows saved chapters against the catalog total when known, with search by reader and language. In the floating player, change speed, rewind 15 seconds, or set a sleep timer while nabnab is minimized. Playback stops at a missing chapter. [Audiobook guide](docs/AUDIO-LIBRARY.md) · [LibriVox edition in the Bookshelf](docs/audio-librivox-edition.png) · [Floating audiobook player](docs/playback/mini-audiobook.png)
- **Playback.** Switch between the compact bar, full player, and mini player with the same queue and position. Browse and reorder long queues 30 tracks at a time in the bar or music view. Video chapter markers show titles alongside seek previews. The music view includes thirteen reactive scenes, including Phosphor and Cassette. Mark favorites, enable automatic rotation, or use a still image. [Playback guide](docs/playback.md) · [Video chapters](docs/playback/video-chapters.png) · [Phosphor scene](docs/playback/phosphor-full.png)
- **Personal archives.** Browse official Instagram, Facebook, X, Spotify, and LinkedIn exports by account, category, and date. Before importing a date range, review record counts and attachment sizes. In an imported archive, **Export contents** shows which public categories the source package contained, including empty, missing, or unsupported categories. Contacts and messages require explicit selection. [Personal archives](docs/PERSONAL-ARCHIVES.md) · [Export contents](docs/personal-archive-coverage.png)

The animated dot field on Home blends between 23 patterns, including halos, ripples, clusters and spirals. Small points change color together and dim around the link bar. The translucent sidebar expands to show labels on hover or keyboard focus. In **Settings → Appearance**, you can reduce motion or transparency. [Home](docs/brand/home.webp) · [Design reference](docs/design-reference.md)

## Local tools and device sharing

- **Images and stickers.** Review source and output dimensions for a batch before loading the optional upscaling model. The review identifies oversized files and estimates peak pixel memory per image. In Remove Background, inspect the cutout and its mask at the same zoom. Open a finished transparent cutout directly in Stickers and preview it for Telegram or WhatsApp. [Upscaling](docs/IMAGE-UPSCALE.md) · [Batch dimension review](docs/upscale-batch-dimensions.png) · [Background removal](docs/REMOVE-BACKGROUND.md) · [Sticker export](docs/STICKERS.md)
- **Audio stems.** Choose up to eight seconds to preview by dragging on the timeline or moving its handle with the arrow keys. Compare the original audio, vocals, and instrumental at the same position on synchronized waveforms. After comparing a full export, return to the same track and position in your playback queue. [Stem separation](docs/STEMS.md) · [Sample timeline](docs/stems-sample-window.png)
- **Subtitles.** Translate subtitles locally. Find a draft segment by text, cue ID, or timestamp and edit it in place. Export the complete translated or bilingual track while a search is active. [Subtitle translation](docs/TRANSLATION.md) · [Draft search](docs/translation-cue-search.png)
- **Dubbing.** Preview a translated cue with an installed Windows voice. Hear the same timing adjustment as in the synchronized WAV and edit cues that exceed the available time. Create an MKV with an alternate voice track, replacement audio, or a mix. If the video copy needs a different input, reuse the WAV for the next attempt. [Dubbing guide](docs/TRANSLATION.md#doblaje-local) · [Cue timing preview](docs/dubbing-sample-fit.png) · [Video copy recovery](docs/dubbing-copy-recovery.png)
- **Documents and captures.** Search scanned pages after local OCR, or read a saved PDF or EPUB and add bookmarks. Capture a monitor, window, or region, with separate controls for microphone and system audio. [Local documents](docs/DOCUMENTS.md) · [Screen capture](docs/SCREEN-CAPTURE.md)
- **Send to device.** Review files, a portable ZIP, a public link, or a selected passage from an archived article, PDF, or EPUB before handing the request to KDE Connect. nabnab reports whether the KDE Connect command accepted the request and keeps the details visible if the handoff is uncertain. Follow the transfer and confirm receipt in KDE Connect. [KDE Connect setup and status](docs/DEVICE-SHARE.md) · [Portable collections](docs/PORTABLE-COLLECTIONS.md)

### Storage and optional components

Open **Settings → Sessions and privacy → Temporary storage** to see how much space thumbnails and reusable narration or dubbing segments occupy. Each meter shows disk usage against that cache’s space limit. nabnab caps the thumbnail cache at 128 MiB or 512 thumbnails and removes unfinished thumbnail writes on startup. It trims the voice cache to 512 MiB or 4,096 segments once voice generation is idle. When both caches contain files, **Clear both caches…** shows their combined size before you confirm. If one cache cannot be cleared, the app reports which one and updates its size. Exported files and narration plans are kept. [Local voice cache](docs/LOCAL-VOICE.md)

[Combined cache usage with test data](docs/cache-usage-total.webp)

Open **Settings → Components** to review download size, disk space, and hardware requirements. For installed engines, disk usage includes the files recorded in the component inventory and any archive kept by an older installation. OCR language models are managed separately. Expand **Source and license** for the version, origin, and license. Disable a component to stop using it, or remove it to reclaim its space. New installations of MuPDF, aria2, TDLib, and whisper.cpp keep the extracted files and their verification inventory. nabnab discards the source archive after extraction and clears temporary files if installation fails. It also clears obsolete managed engine sets on startup and keeps the previous set available for rollback. For development builds, see [Run from source](#run-from-source) for the Cargo cleanup command. [Optional components in Settings](docs/settings-optional-components.png) · [Engines and privacy](docs/NETWORK.md)

## Browser extension and local automation

Pair the Chrome or Edge extension to send a link or save an article for offline reading. Review the captured content before saving it as HTML, EPUB, or Markdown. For a provider that requires an authorized session, you can import a site-specific Netscape cookie file. Windows DPAPI protects stored session data. [Browser extension](docs/BROWSER.md) · [Offline articles](docs/WEB-ARCHIVE.md) · [Network and session handling](docs/NETWORK.md)

The local CLI and MCP interface can submit requests to the same queue. Enable automation in Settings, authorize a client, and review each plan in nabnab before it can run. [Local automation](docs/LOCAL-AUTOMATION.md)

## Run from source

nabnab uses Tauri 2, Rust, and TypeScript. On Windows, install Node.js 24, the Rust MSVC toolchain, Visual Studio C++ Build Tools with a Windows SDK, and WebView2. Engine preparation uses vcpkg to build FFmpeg.

```powershell
npm ci
npm run engines:prepare
npm run desktop:dev
```

Engine preparation reuses bundles that match the manifest and integrity checks. Use `npm run engines:prepare -- --rebuild` to rebuild the bundle. Preparation clears its temporary downloads and build workspace after the run. [Engine preparation](docs/NETWORK.md)

```powershell
npm run check
npm test
npm run test:native
npm run desktop:build
```

The installer is written to `src-tauri/target/release/bundle/nsis/`. For frontend development, run `npm run dev` to serve the interface in a browser. Launch the desktop app for native operations. [Native test setup](docs/NATIVE-TESTS.md)

Development builds keep file and line numbers for nabnab in Rust backtraces. Cargo omits debug symbols for dependencies to reduce the size of the build cache. If you need to inspect nabnab's Rust types and variables in a debugger, run `$env:CARGO_PROFILE_DEV_DEBUG = '2'` in PowerShell before building. [Cargo profiles and overrides](https://doc.rust-lang.org/cargo/reference/profiles.html#overrides)

Run `npm run cache:dev` to measure the Vite cache, Cargo incremental files and scratch directories left by interrupted engine preparation. Stop Vite and wait for Cargo or engine preparation to finish before running `npm run cache:dev -- --apply`. The command keeps built executables, installers, prepared engines and app data.

If Cargo's build intermediates take up too much space, preview them with `npm run cache:dev -- --build` and remove them with `npm run cache:dev -- --build --apply`. Cargo will rebuild those dependencies on the next compilation. The standalone app and installers remain available.

After `npm run build`, use `npm run size:release -- --frontend` to measure the compiled JavaScript, CSS, and static files. Pass the output directory after `--frontend` to measure a different build.

To see how much space you can reclaim, run the dry run first. Close the development app before cleaning. The next development build recreates `src-tauri/target/debug/`. Manage app caches separately in **Settings → Sessions and privacy**.

```powershell
cargo clean --dry-run --profile dev --manifest-path src-tauri/Cargo.toml
cargo clean --profile dev --manifest-path src-tauri/Cargo.toml
```

## Verification and compatibility

Run `npm test` for the JavaScript checks, `npm run test:native` for Rust, and `npm run test:engines` for the optional engine checks. The retained browser scripts cover general navigation, playback, research sources, and social downloads. Older verification reports describe the tests available in the revision they record. [Previous test suite](https://github.com/Hakaelll/nabnab/tree/f5b55bc/tests) · [Previous Rust tests](https://github.com/Hakaelll/nabnab/tree/f5b55bc/src-tauri/src)

The verification guides distinguish mocked interface tests, Windows tests with local fixtures, and live provider checks. Public checks saved two versions of an arXiv PDF, checked a Zenodo CSV against its published checksum, and kept downloaded LibriVox chapters in reading order. Nextcloud and NAS still need checks against actual network installations. Course connections need authorized accounts, including an organization token for the Coursera Business API. KDE Connect tests cover the CLI handoff, with receipt on a physical phone still pending. [Verification record](docs/NABNAB-VERIFICATION.md) · [Research provider checks](docs/RESEARCH-SOURCES.md) · [Server checks](docs/PERSONAL-SERVERS.md) · [Course limits](docs/COURSES.md) · [Device sharing checks](docs/DEVICE-SHARE.md)

The Windows application ID `com.ytnabber.desktop` preserves compatibility with earlier installations. [Architecture](docs/IMPLEMENTATION.md) · [Third-party licenses and notices](THIRD_PARTY_NOTICES.md)
