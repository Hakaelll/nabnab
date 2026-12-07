import "./playback-stage.css";
import { escapeHtml as h, type Copy, type LibraryItem } from "./contracts";
import type { LocalTrack, Segment } from "./library-types";
import { durationLabel } from "./presentation";
import { createPlaybackPreview } from "./playback-preview";
import { chapterAt, playbackRates, type PlaybackPreferences } from "./playback-preferences";
import { playbackShortcut } from "./playback-shortcuts";
import { syncPlaybackVolume } from "./playback-volume";
import { createStyledCaptions } from "./styled-captions";
import { icon, option, type Icon } from "./views-common";

interface AudioTrack { label: string; language: string; enabled: boolean }
interface Mp4AudioTrack { id: number; language: string | null; title: string | null; codec: string | null }
interface EmbeddedCaption { index: number; codec: "ASS" | "SSA"; title: string | null; language: string | null }
type MediaTracks = HTMLVideoElement & { audioTracks?: EventTarget & ArrayLike<AudioTrack> };
type Panel = "options" | "captions" | "scenes" | "queue" | "track" | null;
export type StageState = "loading" | "paused" | "playing" | "seeking" | "ended" | "error";

interface Hooks {
  seek(time: number): void;
  toggle(): void;
  back(): void;
  mini(): void;
  resume(fromStart: boolean): void;
  mute(): void;
  volume(value: number): void;
  stepVolume(direction: 1 | -1): void;
  sound(): { muted: boolean; volume: number };
  rate(value: number): void;
  preference(key: "fill" | "captionContrast" | "autoplay", value: boolean): void;
  captionSize(value: PlaybackPreferences["captionSize"]): void;
  fullscreen(): void;
  importCaption(language: string): Promise<void>;
  translatedSubtitles(id: string): LibraryItem[];
  convert(id: string): void;
  external(id: string): void;
  move(direction: 1 | -1): void;
  musicTitle(item: LibraryItem): string;
  queue(): string;
  trackInfo(item: LibraryItem): string;
  sceneControls(): void;
  command<T>(name: string, args: Record<string, unknown>): Promise<T>;
  audioSelection(): number | null;
  switchAudio(track: number | null): Promise<boolean | undefined>;
  t: Copy;
}

const hideDelay = 2750;
const translationPrefix = "translation-";

function button(action: string, label: string, symbol?: Icon, attributes = ""): string {
  return `<button type="button" class="stage-button" data-stage-action="${action}" aria-label="${h(label)}" title="${h(label)}" ${attributes}>${symbol ? icon(symbol) : h(label)}</button>`;
}

function setButton(control: HTMLButtonElement | null, label: string, symbol: Icon) {
  if (!control || control.getAttribute("aria-label") === label) return;
  control.setAttribute("aria-label", label);
  control.title = label;
  control.innerHTML = icon(symbol);
}

function indexCaptions(segments: readonly Segment[]) {
  const ordered = segments.some((cue, index) => index > 0 && cue.start < segments[index - 1].start)
    ? [...segments].sort((first, second) => first.start - second.start) : segments;
  const latestEnd = new Float64Array(ordered.length);

  // Each midpoint stores the latest end in its subtree so searches can skip expired cues.
  function index(left: number, right: number): number {
    if (left === right) return -Infinity;
    const middle = Math.floor((left + right) / 2);
    const end = Math.max(ordered[middle].end, index(left, middle), index(middle + 1, right));
    latestEnd[middle] = end;
    return end;
  }
  index(0, ordered.length);

  function at(time: number): string {
    const active: string[] = [];
    function collect(left: number, right: number) {
      if (left === right) return;
      const middle = Math.floor((left + right) / 2);
      if (latestEnd[middle] <= time) return;
      const cue = ordered[middle];
      collect(left, middle);
      if (cue.start > time) return;
      if (cue.end > time) active.push(cue.text);
      collect(middle + 1, right);
    }
    collect(0, ordered.length);
    return active.join("\n");
  }

  return { segments, at };
}

export function createPlaybackStage(host: HTMLElement, media: HTMLVideoElement, hooks: Hooks) {
  const { t } = hooks;
  const controls = host.querySelector<HTMLElement>(".stage-hud")!;
  const captions = host.querySelector<HTMLElement>(".stage-captions")!;
  const feedback = host.querySelector<HTMLElement>(".stage-feedback")!;
  const preview = createPlaybackPreview(hooks.command);
  let item: LibraryItem | undefined;
  let panel: Panel = null;
  let caption = "";
  let captionIndex: ReturnType<typeof indexCaptions> | undefined;
  const translatedCaptions = new Map<string, LocalTrack>();
  let lastCaption = "";
  let offset = 0;
  let remaining = false;
  let keyboard = false;
  let dragging = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let feedbackTimer: ReturnType<typeof setTimeout> | undefined;
  let state: StageState = "loading";
  let active = false;
  let resumeAt = 0;
  let previousFocus: HTMLElement | null = null;
  let fullscreen = false;
  let importingCaption = false;
  let importingStyled: symbol | undefined;
  let styledSelection = "";
  let styledStatus = "";
  let embeddedCaptions: EmbeddedCaption[] | undefined;
  let embeddedRequest = "";
  let embeddedStatus = "";
  let alternateAudio: Mp4AudioTrack[] | undefined;
  let audioInspection: symbol | undefined;
  let audioChanging: symbol | undefined;
  let audioNotice = "";
  let captionSize: PlaybackPreferences["captionSize"] = "normal";
  let language = "und";

  const find = <T extends HTMLElement = HTMLElement>(selector: string) => controls.querySelector<T>(selector);
  const audioTracks = () => Array.from((media as MediaTracks).audioTracks ?? []);
  const nativeCaptions = () => Array.from(media.textTracks).filter(track => track.kind === "subtitles" || track.kind === "captions");
  const localCaptions = () => item?.details?.tracks ?? [];
  const videoChapters = () => item?.kind === "video" ? item.details?.chapters ?? [] : [];
  const styled = createStyledCaptions(host, media, hooks.command, () => {
    setStyledStatus(t("No se pudo dibujar la pista ASS/SSA.", "The ASS/SSA track could not be rendered."));
  });

  function setStyledStatus(message: string) {
    styledStatus = message;
    const status = find("#stage-styled-status");
    if (status) { status.textContent = message; status.hidden = !message; }
  }

  function syncAudioOptions() {
    const section = find("#stage-audio-options");
    if (!section) return;
    const native = audioTracks();
    const tracks = native.length > 1 ? native : alternateAudio ?? [];
    const focused = document.activeElement?.id === "stage-audio-track";
    section.hidden = !tracks.length && !audioNotice && !audioInspection;
    if (section.hidden) return;
    const languages = new Intl.DisplayNames([t("es", "en")], { type: "language" });
    const name = (index: number) => `${t("Pista", "Track")} ${index + 1}`;
    const selected = hooks.audioSelection();
    const choices = native.length > 1
      ? native.map((track, index) => option(String(index), [track.label, track.language].filter(Boolean).join(" · ") || name(index), String(native.findIndex(track => track.enabled))))
      : [option("", t("Predeterminada del archivo", "File default"), String(selected ?? "")),
        ...(alternateAudio ?? []).map((track, index) => {
          const language = track.language ? languages.of(track.language) : null;
          const title = [track.title, language].filter(Boolean).join(" · ") || name(index);
          const supported = track.codec && media.canPlayType(`audio/mp4; codecs="${track.codec}"`);
          return supported ? option(String(track.id), title, String(selected ?? ""))
            : `<option disabled>${h(`${title} · ${t("No compatible", "Unsupported")}`)}</option>`;
        })];
    section.innerHTML = `<label for="stage-audio-track"><span class="stage-audio-heading">${icon("audio")}<strong>${t("Pista de audio", "Audio track")}</strong>
      ${tracks.length > 1 ? `<small aria-hidden="true">${tracks.length}</small>` : ""}</span>
      ${tracks.length > 1 ? `<select id="stage-audio-track" ${audioChanging ? "disabled" : ""}>${choices.join("")}</select>` : ""}</label>
      <p role="status" class="stage-caption-status" ${audioNotice || audioInspection ? "" : "hidden"}>${h(audioNotice || t("Buscando pistas de audio…", "Looking for audio tracks…"))}</p>`;
    if (focused) find("#stage-audio-track")?.focus({ preventScroll: true });
  }

  async function inspectAudio() {
    if (item?.kind !== "video" || !/\.(?:mp4|m4v)$/i.test(item.path) || audioTracks().length > 1 || alternateAudio || audioInspection) return;
    const request = Symbol();
    audioInspection = request;
    audioNotice = "";
    syncAudioOptions();
    try {
      const result = await hooks.command<Mp4AudioTrack[]>("playback_audio_tracks", { id: item.id });
      if (audioInspection === request) alternateAudio = result;
    } catch {
      if (audioInspection === request) audioNotice = t("No se pudieron leer las pistas de audio.", "Could not read audio tracks.");
    } finally {
      if (audioInspection === request) { audioInspection = undefined; syncAudioOptions(); }
    }
  }

  async function chooseAudio(value: string) {
    const native = audioTracks();
    if (native.length > 1) {
      native.forEach((track, index) => { track.enabled = index === Number(value); });
      return;
    }
    const track = value ? alternateAudio?.find(candidate => String(candidate.id) === value) : null;
    if (audioChanging || track === undefined) return;
    const request = Symbol();
    const focused = document.activeElement?.id === "stage-audio-track";
    audioChanging = request;
    audioNotice = t("Cambiando pista de audio…", "Switching audio track…");
    syncAudioOptions();
    const changed = await hooks.switchAudio(track?.id ?? null);
    if (audioChanging !== request) return;
    audioChanging = undefined;
    audioNotice = changed === false ? t("No se pudo cambiar la pista de audio.", "Could not switch the audio track.") : "";
    if (!active) return;
    syncAudioOptions();
    if (focused && panel === "options" && document.activeElement === document.body) find("#stage-audio-track")?.focus({ preventScroll: true });
  }

  function closeStyled() {
    styled.close();
    if (embeddedRequest) void hooks.command("styled_caption_close", { id: embeddedRequest }).catch(() => {});
    embeddedRequest = "";
    embeddedCaptions = undefined;
    embeddedStatus = "";
    importingStyled = undefined;
    styledStatus = "";
    if (caption === styledSelection) caption = "";
    if (lastCaption === styledSelection) lastCaption = "";
    styledSelection = "";
  }

  function embeddedLabel(track: EmbeddedCaption) {
    return [track.title, track.language === "und" ? null : track.language, track.codec].filter(Boolean).join(" · ");
  }

  function syncEmbedded() {
    const select = find<HTMLSelectElement>("#stage-caption-track");
    if (select) {
      select.querySelector("#stage-embedded-options")?.remove();
      if (embeddedCaptions?.length) {
        const group = document.createElement("optgroup");
        group.id = "stage-embedded-options";
        group.label = t("Integradas · con estilos", "Embedded · styled");
        for (const track of embeddedCaptions) {
          group.append(new Option(embeddedLabel(track), `embedded-${track.index}`));
        }
        select.append(group);
      }
      select.value = caption;
    }
    const status = find("#stage-embedded-status");
    if (status) { status.textContent = embeddedStatus; status.hidden = !embeddedStatus; }
  }

  async function inspectEmbedded() {
    if (!item?.path.toLowerCase().endsWith(".mkv") || embeddedCaptions || embeddedRequest) return;
    const id = crypto.randomUUID();
    embeddedRequest = id;
    embeddedStatus = t("Buscando pistas integradas…", "Looking for embedded tracks…");
    syncEmbedded();
    try {
      const tracks = await hooks.command<EmbeddedCaption[]>("styled_caption_tracks", { id, video: item.id });
      if (embeddedRequest !== id) return;
      embeddedCaptions = tracks;
      embeddedStatus = "";
    } catch {
      if (embeddedRequest !== id) return;
      embeddedStatus = t("No se pudieron leer las pistas integradas.", "Could not read embedded tracks.");
    } finally {
      if (embeddedRequest === id) { embeddedRequest = ""; syncEmbedded(); }
    }
  }

  async function loadStyled(track?: EmbeddedCaption) {
    if (importingStyled) return;
    const videoId = item?.id;
    if (!videoId) return;
    const request = Symbol();
    importingStyled = request;
    const control = find<HTMLButtonElement>("[data-stage-action='import-styled']");
    const picker = find<HTMLSelectElement>("#stage-caption-track");
    const keepFocus = document.activeElement === picker;
    if (control) control.disabled = true;
    if (picker) picker.disabled = true;
    setStyledStatus(t("Abriendo pista ASS/SSA…", "Opening ASS/SSA track…"));
    try {
      const loaded = await styled.load(track
        ? { kind: "embedded", video: videoId, index: track.index, title: embeddedLabel(track) }
        : { kind: "file" });
      if (!loaded || importingStyled !== request) return;
      const select = find<HTMLSelectElement>("#stage-caption-track");
      select?.querySelector('option[value="styled"]')?.remove();
      const title = styled.title();
      if (!track && title) select?.add(new Option(title, "styled"), select.querySelector("optgroup"));
      styledSelection = track ? `embedded-${track.index}` : "styled";
      selectCaption(styledSelection);
      setStyledStatus("");
    } catch {
      if (importingStyled === request) setStyledStatus(track
        ? t("No se pudo abrir esta pista integrada. Elige otra pista.", "Could not open this embedded track. Choose another track.")
        : t("No se pudo abrir la pista. Elige un archivo ASS o SSA en UTF-8.", "Could not open the track. Choose a UTF-8 ASS or SSA file."));
    } finally {
      if (importingStyled === request) {
        importingStyled = undefined;
        const next = find<HTMLButtonElement>("[data-stage-action='import-styled']");
        if (next) next.disabled = false;
        const select = find<HTMLSelectElement>("#stage-caption-track");
        if (select) { select.disabled = false; select.value = caption; }
        if (keepFocus && panel === "captions" && document.activeElement === document.body) select?.focus({ preventScroll: true });
        if (styledStatus === t("Abriendo pista ASS/SSA…", "Opening ASS/SSA track…")) setStyledStatus("");
      }
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (!active || state !== "playing" || panel || dragging || keyboard && controls.contains(document.activeElement)) return;
    timer = setTimeout(() => { host.dataset.controls = "hidden"; preview.leave(); }, hideDelay);
  }

  function reveal() {
    if (!active) return;
    host.dataset.controls = "visible";
    schedule();
  }

  function closePanel(restoreFocus = false) {
    const previous = panel;
    panel = null;
    for (const node of controls.querySelectorAll<HTMLElement>("[data-stage-panel]")) node.hidden = true;
    for (const node of controls.querySelectorAll("[aria-controls^='stage-panel']")) node.setAttribute("aria-expanded", "false");
    if (restoreFocus && previous) find(`[data-stage-action="${previous}"]`)?.focus({ preventScroll: true });
    reveal();
  }

  function syncTranslatedCaptions() {
    const select = find<HTMLSelectElement>("#stage-caption-track");
    if (!select || item?.kind !== "video") return;
    translatedCaptions.clear();
    const group = document.createElement("optgroup");
    group.label = t("Traducciones guardadas", "Saved translations");
    const outputs = hooks.translatedSubtitles(item.id).sort((a, b) => b.addedAt - a.addedAt);
    for (const output of outputs) {
      const track = output.details?.tracks?.[0];
      const translation = output.details?.translation;
      if (!track?.segments.length || !translation) continue;
      const value = translationPrefix + output.id;
      translatedCaptions.set(value, track);
      const format = output.name.split(".").at(-1)?.toUpperCase();
      const variant = translation.bilingual ? t("Bilingüe", "Bilingual") : "";
      const label = [track.language.toUpperCase(), variant, format, `${t("Revisión", "Revision")} ${translation.revision}`].filter(Boolean).join(" · ");
      const choice = new Option(label, value);
      choice.title = output.name;
      group.append(choice);
    }
    select.querySelector("#stage-translated-options")?.remove();
    if (group.childElementCount) {
      group.id = "stage-translated-options";
      select.insertBefore(group, select.querySelector("optgroup"));
    }
    if (lastCaption.startsWith(translationPrefix) && !translatedCaptions.has(lastCaption)) lastCaption = "";
    if (caption.startsWith(translationPrefix) && !translatedCaptions.has(caption)) selectCaption("");
    else select.value = caption;
  }

  function selectCaption(value: string) {
    caption = value;
    if (value) lastCaption = value;
    for (const [index, track] of nativeCaptions().entries()) track.mode = value === `native-${index}` ? "hidden" : "disabled";
    const select = find<HTMLSelectElement>("#stage-caption-track");
    if (select) select.value = value;
    const origin = find("#stage-caption-origin");
    if (origin) {
      origin.hidden = !value;
      origin.textContent = translatedCaptions.has(value) ? t("Traducción automática", "Machine translation")
        : value.startsWith("embedded-") || value.startsWith("native-") ? t("Integrada", "Embedded") : t("Local", "Local");
    }
    find("[data-stage-action='captions']")?.setAttribute("data-selected", String(Boolean(value)));
    paintCaption();
  }

  function paintCaption() {
    if (!active) return;
    const styledSelected = Boolean(styledSelection) && caption === styledSelection;
    styled.update(styledSelected, offset, captionSize);
    if (styledSelected) { captions.hidden = true; return; }
    const time = media.currentTime - offset;
    const segments = (translatedCaptions.get(caption) ?? localCaptions().find(track => track.id === caption))?.segments;
    const native = nativeCaptions()[Number(caption.replace("native-", ""))];
    if (segments !== captionIndex?.segments) captionIndex = segments ? indexCaptions(segments) : undefined;
    let text = captionIndex?.at(time) ?? "";
    if (caption.startsWith("native-") && native) {
      const cues = offset ? native.cues : native.activeCues;
      text = Array.from(cues ?? []).filter(cue => time >= cue.startTime && time < cue.endTime)
        .map(cue => (cue as VTTCue).text ?? "").join("\n");
    }
    const safe = text.replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    if (captions.textContent !== safe) captions.textContent = safe;
    captions.hidden = !safe;
  }

  function setFullscreen(value: boolean) {
    fullscreen = value;
    setButton(find("[data-stage-action='fullscreen']"),
      value ? t("Salir de pantalla completa", "Exit full screen") : t("Pantalla completa", "Full screen"),
      value ? "fullscreenExit" : "fullscreen");
  }

  function update(next: StageState, issue: string) {
    const changed = state !== next;
    state = next;
    if (!active) return;
    host.dataset.state = state;
    if (changed && state !== "playing") reveal();
    else if (changed) schedule();
    const total = Number.isFinite(media.duration) ? media.duration : 0;
    const time = Math.min(media.currentTime, total);
    const seek = find<HTMLInputElement>("#stage-seek");
    if (seek) {
      seek.disabled = total <= 0 || state === "error" || resumeAt > 0;
      seek.max = String(total);
      if (!dragging) seek.value = String(time);
      const position = dragging ? Number(seek.value) : time;
      const chapter = chapterAt(videoChapters(), position);
      const timestamp = durationLabel(position);
      seek.setAttribute("aria-valuetext", chapter ? `${timestamp} · ${chapter.title}` : timestamp);
      const markers = find(".stage-chapter-marks");
      if (markers && markers.dataset.duration !== seek.max) {
        markers.dataset.duration = seek.max;
        markers.innerHTML = videoChapters()
          .filter(chapter => chapter.start > 0 && chapter.start < total)
          .map(chapter => `<span class="stage-chapter-mark" style="left:${chapter.start / total * 100}%"></span>`).join("");
      }
      const ranges = media.buffered;
      const stops: string[] = [];
      if (total > 0 && state !== "error") {
        for (let index = 0; index < ranges.length; index++) {
          const start = 100 * ranges.start(index) / total;
          const end = 100 * ranges.end(index) / total;
          stops.push(`transparent ${start}%, var(--stage-buffer-color) ${start}% ${end}%, transparent ${end}%`);
        }
      }
      seek.style.setProperty("--played", `${total ? 100 * Number(seek.value) / total : 0}%`);
      const buffered = stops.length ? `linear-gradient(to right, ${stops.join(", ")})` : "none";
      if (seek.style.getPropertyValue("--buffered-ranges") !== buffered) seek.style.setProperty("--buffered-ranges", buffered);
    }
    const elapsed = find("[data-stage-elapsed]");
    const duration = find("[data-stage-action='remaining']");
    if (elapsed) elapsed.textContent = durationLabel(time);
    if (duration) duration.textContent = remaining && total ? `−${durationLabel(total - time)}` : durationLabel(total);
    const status = find(".stage-status");
    const message = state === "loading" ? t("Preparando archivo…", "Preparing media…")
      : state === "seeking" ? t("Buscando…", "Seeking…") : state === "ended" ? t("Reproducción finalizada", "Playback ended") : "";
    if (status && status.textContent !== message) status.textContent = message;
    const alert = find(".stage-error");
    if (alert) alert.hidden = !issue;
    const error = find(".stage-error p");
    if (error && error.textContent !== issue) error.textContent = issue;
    setButton(find("[data-stage-action='toggle']"), media.paused ? t("Reproducir", "Play") : t("Pausar", "Pause"), media.paused ? "play" : "pause");
    const sound = hooks.sound();
    const silent = sound.muted || sound.volume === 0;
    setButton(find("[data-stage-action='mute']"), silent ? t("Activar sonido", "Unmute") : t("Silenciar", "Mute"), silent ? "muted" : "volume");
    const volume = find<HTMLInputElement>("#stage-volume");
    if (volume) syncPlaybackVolume(volume, sound);
    paintCaption();
  }

  function render(current: LibraryItem, preferences: PlaybackPreferences, progress: number, issue: string) {
    preview.leave();
    const fresh = item?.id !== current.id;
    item = current;
    const music = current.kind === "audio";
    const title = music ? hooks.musicTitle(current) : current.name.replace(/\.[^.]+$/, "");
    host.dataset.kind = music ? "music" : "video";
    resumeAt = progress;
    if (fresh) {
      closeStyled(); caption = ""; lastCaption = ""; offset = 0; language = "und"; panel = null;
      alternateAudio = undefined; audioInspection = undefined; audioChanging = undefined; audioNotice = "";
    }
    const chapterOptions = (item.details?.chapters ?? []).map(chapter => option(String(chapter.start),
      `${durationLabel(chapter.start)} · ${chapter.title}`, ""));
    const captionOptions = localCaptions().map(track => option(track.id,
      `${track.language} · ${track.origin === "machineTranslation" ? t("Traducción automática", "Machine translation") : t("Local", "Local")}`, caption));
    const styledTitle = styledSelection === "styled" ? styled.title() : undefined;
    const chosen = document.activeElement instanceof HTMLElement ? document.activeElement.id : "";
    const elapsed = '<span data-stage-elapsed>0:00</span>';
    const duration = button("remaining", t("Alternar duración y tiempo restante", "Toggle duration and remaining time"));
    const volume = `<div class="stage-volume">${button("mute", t("Silenciar", "Mute"), "volume", 'id="stage-mute"')}
      <input id="stage-volume" class="playback-volume" type="range" min="0" max="1" step="0.01" aria-label="${t("Volumen", "Volume")}" value="${preferences.volume}"></div>`;
    const toggle = button("toggle", t("Reproducir", "Play"), "play", 'id="stage-toggle"');
    const fullscreenButton = button("fullscreen", t("Pantalla completa", "Full screen"), "fullscreen", 'id="stage-fullscreen"');
    controls.innerHTML = `
      <header class="stage-top">
        ${button("back", t("Atrás", "Back"), "back", 'id="stage-back"')}
        ${music ? `<div class="music-identity"><span class="audio-cover" aria-hidden="true"${current.details?.audioCover || current.details?.audio?.embeddedCover ? ` data-thumbnail-id="${h(current.id)}"` : ""}>${icon("audio")}</span><div>
          <h1 title="${h(title)}">${h(title)}</h1>${current.details?.audio?.artist ? `<p>${h(current.details.audio.artist)}</p>` : ""}</div></div>` : `<h1 title="${h(current.name)}">${h(title)}</h1>`}
        <div class="stage-top-actions">${music ? button("track", t("Información de la pista", "Track information"), "info", 'id="music-track" aria-expanded="false" aria-controls="stage-panel-track"') : ""}
        ${button("mini", t("Abrir minirreproductor", "Open mini player"), "miniPlayer", 'id="stage-mini"')}
        ${button("options", t("Opciones de reproducción", "Playback options"), "settings", 'id="stage-options" aria-expanded="false" aria-controls="stage-panel-options"')}</div>
      </header>
      ${music ? `<section class="stage-panel stage-options music-track" id="stage-panel-track" data-stage-panel="track" aria-label="${t("Información de la pista", "Track information")}" hidden></section>
        <section class="stage-panel music-queue" id="stage-panel-queue" data-stage-panel="queue" aria-label="${t("Cola de reproducción", "Playback queue")}" hidden></section>
        <section class="stage-panel music-scenes" id="stage-panel-scenes" data-stage-panel="scenes" aria-label="${t("Escenas", "Scenes")}" hidden><div id="music-scene-controls"></div></section>` : ""}
      <section class="stage-panel stage-options" id="stage-panel-options" data-stage-panel="options" aria-labelledby="stage-options-heading" hidden>
        <h2 class="stage-options-heading" id="stage-options-heading">${icon("settings")}${t("Opciones de reproducción", "Playback options")}</h2>
        <div class="stage-option-group" role="group" aria-labelledby="stage-current-heading">
          <h3 id="stage-current-heading">${music ? t("Pista actual", "Current track") : t("Vídeo actual", "Current video")}</h3>
          <label class="stage-option-row" for="stage-rate">${t("Velocidad", "Speed")}<select id="stage-rate">${playbackRates.map(rate => option(String(rate), `${rate}×`, String(preferences.rate))).join("")}</select></label>
          ${music ? "" : `<label class="stage-option-row" for="stage-fit">${t("Encuadre", "Framing")}<select id="stage-fit">${option("contain", t("Ajustar", "Fit"), preferences.fill ? "cover" : "contain")}${option("cover", t("Rellenar (recorta bordes)", "Fill (crops edges)"), preferences.fill ? "cover" : "contain")}</select></label>
            <div id="stage-audio-options" hidden></div>`}
          ${chapterOptions.length ? `<label class="stage-chapter-picker" for="stage-chapter">${t("Capítulos", "Chapters")}
            <select id="stage-chapter">${option("", t("Ir a un capítulo", "Go to a chapter"), "")}${chapterOptions.join("")}</select></label>` : ""}
        </div>
        <div class="stage-option-group" role="group" aria-labelledby="stage-continuity-heading">
          <h3 id="stage-continuity-heading">${t("Continuidad", "Playback continuity")}</h3>
          <label class="stage-option-row">${t("Reproducir el siguiente archivo", "Play next file")}<input type="checkbox" id="stage-autoplay" ${preferences.autoplay ? "checked" : ""}></label>
          ${music ? `<label class="stage-option-row">${t("Reanudar pistas de música", "Resume music tracks")}<input type="checkbox" id="audio-resume-music" ${preferences.resumeMusic ? "checked" : ""}></label>` : ""}
        </div>
      </section>
      ${progress ? `<section class="stage-prompt" aria-label="${t("Posición guardada", "Saved position")}">
        <strong>${t("Posición guardada", "Saved position")} · ${durationLabel(progress)}</strong><div class="button-group">
        ${button("resume", t("Continuar", "Continue"), undefined, 'id="stage-resume"')}
        ${button("restart", t("Desde el principio", "From the beginning"))}</div></section>` : ""}
      <section class="stage-error" role="alert" hidden><p></p><div class="button-group">
        ${button("convert", t("Convertir una copia", "Convert a copy"))}
        ${button("external", t("Abrir con el sistema", "Open with system"))}</div></section>
      <footer class="stage-bottom">
        <div class="stage-status" role="status"></div>
        <div class="stage-timeline">${music ? elapsed : ""}
          <div class="stage-scrub">
            <output id="stage-hover" aria-hidden="true" hidden><img alt="" hidden><span class="stage-hover-chapter" hidden></span><span data-stage-hover-time></span></output>
            <input id="stage-seek" type="range" min="0" max="0" step="0.01" value="0" aria-label="${t("Posición de reproducción", "Playback position")}" data-playback-position disabled>
            ${videoChapters().length ? '<div class="stage-chapter-marks" aria-hidden="true"></div>' : ""}
          </div>
          ${music ? duration : ""}
        </div>
        <div class="stage-toolbar">
          ${music ? `${volume}<div class="music-transport">
            ${button("previous", t("Pista anterior", "Previous track"), "previous")}${toggle}${button("next", t("Pista siguiente", "Next track"), "next")}
          </div><div class="music-tools">
            <button type="button" class="stage-button music-scenes-trigger" data-stage-action="scenes" id="music-scenes" aria-expanded="false" aria-controls="stage-panel-scenes" aria-label="${t("Escenas", "Scenes")}" title="${t("Escenas", "Scenes")}">${icon("wave")}<span>${t("Escenas", "Scenes")}</span></button>
            ${button("queue", t("Cola de reproducción", "Playback queue"), "list", 'id="music-queue" aria-expanded="false" aria-controls="stage-panel-queue"')}
            ${button("immerse", t("Ocultar controles", "Hide controls"), "image")}${fullscreenButton}
          </div>` : `${toggle}
            ${button("back-ten", t("Retroceder 10 segundos", "Back 10 seconds"), "seekBack")}
            ${button("forward-ten", t("Avanzar 10 segundos", "Forward 10 seconds"), "seekForward")}
            ${volume}<div class="stage-clock">${elapsed}<span aria-hidden="true">/</span>${duration}</div>
            <span class="stage-spacer"></span>
            ${button("captions", t("Subtítulos", "Subtitles"), "captions", 'id="stage-caption-button" aria-expanded="false" aria-controls="stage-panel-captions"')}
            ${fullscreenButton}`}
        </div>
        ${music ? "" : `<div class="stage-panel stage-caption-panel" id="stage-panel-captions" data-stage-panel="captions" role="group" aria-label="${t("Subtítulos", "Subtitles")}" hidden>
          <div class="stage-caption-heading"><span>${icon("captions")}</span><strong>${t("Subtítulos", "Subtitles")}</strong>
            <small id="stage-caption-origin" hidden></small></div>
          <label for="stage-caption-track">${t("Pista", "Track")}<select id="stage-caption-track" ${importingStyled ? "disabled" : ""}>${option("", t("Desactivados", "Off"), caption)}
            ${captionOptions.join("")}${styledTitle ? option("styled", styledTitle, caption) : ""}${nativeCaptions().map((track, index) => option(`native-${index}`, [track.label, track.language].filter(Boolean).join(" · ") || `${t("Integrada", "Embedded")} ${index + 1}`, caption)).join("")}</select></label>
          <p class="stage-caption-status" id="stage-embedded-status" role="status" hidden></p>
          <p class="stage-caption-status" id="stage-styled-status" role="status" ${styledStatus ? "" : "hidden"}>${h(styledStatus)}</p>
          <div class="stage-caption-grid"><label for="stage-caption-size">${t("Tamaño", "Size")}<select id="stage-caption-size">${["small", "normal", "large"].map((size, index) => option(size,
            [t("Pequeño", "Small"), "Normal", t("Grande", "Large")][index], preferences.captionSize)).join("")}</select></label>
          <label for="stage-caption-offset">${t("Desfase (s)", "Offset (s)")}<input id="stage-caption-offset" type="number" step="0.25" min="-120" max="120" value="${offset}"></label></div>
          <label class="stage-caption-contrast"><input id="stage-caption-contrast" type="checkbox" ${preferences.captionContrast ? "checked" : ""}>${t("Contraste reforzado", "Enhanced contrast")}</label>
          <div class="stage-caption-files"><strong>${t("Añadir desde el equipo", "Add from this device")}</strong>
            <div class="stage-caption-import"><label for="stage-caption-language">${t("Idioma SRT / VTT", "SRT / VTT language")}<input id="stage-caption-language" value="${h(language)}" maxlength="24"></label>
              ${button("import-caption", t("Cargar SRT o VTT", "Load SRT or VTT"), undefined, importingCaption ? "disabled" : "")}</div>
            ${button("import-styled", t("Cargar ASS o SSA con estilos", "Load ASS or SSA with styling"), undefined, importingStyled ? "disabled" : "")}
          </div>
        </div>`}
      </footer>`;
    host.dataset.fit = preferences.fill ? "cover" : "contain";
    captionSize = preferences.captionSize;
    host.dataset.captionSize = preferences.captionSize;
    host.dataset.captionContrast = String(preferences.captionContrast);
    syncTranslatedCaptions();
    syncEmbedded();
    syncAudioOptions();
    selectCaption(caption);
    if (music) { syncMusic(); hooks.sceneControls(); }
    setFullscreen(fullscreen);
    if (panel) showPanel(panel, false);
    if (chosen) find(`#${CSS.escape(chosen)}`)?.focus({ preventScroll: true });
    update(state, issue);
  }

  function showPanel(next: Exclude<Panel, null>, focus: boolean) {
    panel = next;
    for (const node of controls.querySelectorAll<HTMLElement>("[data-stage-panel]")) node.hidden = node.dataset.stagePanel !== panel;
    for (const node of controls.querySelectorAll<HTMLElement>("[aria-controls^='stage-panel']")) node.setAttribute("aria-expanded", String(node.dataset.stageAction === panel));
    if (focus) find(`[data-stage-panel="${panel}"] :is(select, button:not(:disabled), input:not(:disabled))`)?.focus({ preventScroll: true });
    if (next === "captions") {
      syncTranslatedCaptions();
      void inspectEmbedded();
    }
    if (next === "options") void inspectAudio();
    reveal();
  }

  function show(current: LibraryItem, preferences: PlaybackPreferences, progress: number, issue: string) {
    if (!active) previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const opening = !active;
    active = true;
    host.hidden = false;
    host.setAttribute("aria-label", current.kind === "audio" ? t("Reproductor de música", "Music player") : t("Reproductor de vídeo", "Video player"));
    document.documentElement.classList.add("has-playback-stage");
    for (const node of document.querySelectorAll<HTMLElement>(".app-shell, .titlebar")) node.inert = true;
    render(current, preferences, progress, issue);
    reveal();
    if (opening) host.focus({ preventScroll: true });
  }

  function hide() {
    if (!active) return;
    active = false;
    clearTimeout(timer);
    clearTimeout(feedbackTimer);
    preview.leave();
    closeStyled();
    captionIndex = undefined;
    translatedCaptions.clear();
    feedback.hidden = true;
    panel = null; keyboard = false; dragging = false;
    host.hidden = true;
    delete host.dataset.kind;
    delete host.dataset.fit;
    delete host.dataset.controls;
    document.documentElement.classList.remove("has-playback-stage");
    for (const node of document.querySelectorAll<HTMLElement>(".app-shell, .titlebar")) node.inert = false;
    if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
  }

  function toggleOnSurface() {
    if (resumeAt || state === "error") return;
    const playing = media.paused;
    hooks.toggle();
    showFeedback(icon(playing ? "play" : "pause"), "playback");
  }

  function showFeedback(markup: string, kind: "playback" | "volume") {
    feedback.dataset.kind = kind;
    feedback.innerHTML = markup;
    feedback.hidden = false;
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { feedback.hidden = true; }, kind === "volume" ? 680 : 420);
    reveal();
  }

  function toggleCaptions() {
    selectCaption(caption ? "" : lastCaption || localCaptions()[0]?.id || styledSelection || (nativeCaptions().length ? "native-0" : ""));
  }

  function syncMusic() {
    if (!active || item?.kind !== "audio") return;
    for (const [selector, markup] of [["#stage-panel-queue", hooks.queue()], ["#stage-panel-track", hooks.trackInfo(item)]] as const) {
      const target = find(selector);
      if (!target) continue;
      const focus = target.contains(document.activeElement) && document.activeElement instanceof HTMLElement ? document.activeElement.id : "";
      const scroll = target.scrollTop;
      target.innerHTML = markup;
      target.scrollTop = scroll;
      if (focus) target.querySelector<HTMLElement>(`#${CSS.escape(focus)}`)?.focus({ preventScroll: true });
    }
  }

  function key(event: KeyboardEvent): boolean {
    if (!active) return false;
    keyboard = true;
    reveal();
    if (event.key === "Escape") {
      if (panel) closePanel(true);
      else if (fullscreen) hooks.fullscreen();
      else hooks.back();
      return true;
    }
    const shortcut = playbackShortcut(event);
    switch (shortcut?.kind) {
      case "toggle": toggleOnSurface(); break;
      case "seek": hooks.seek(media.currentTime + shortcut.seconds); break;
      case "track": hooks.move(shortcut.direction); break;
      case "volume": {
        hooks.stepVolume(shortcut.direction);
        const sound = hooks.sound();
        const audibleVolume = sound.muted ? 0 : sound.volume;
        showFeedback(`${icon(audibleVolume === 0 ? "muted" : "volume")}<span>${Math.round(audibleVolume * 100)}%</span>`, "volume");
        break;
      }
      case "mute": hooks.mute(); break;
      case "fullscreen": hooks.fullscreen(); break;
      case "captions": if (item?.kind !== "video") return false; toggleCaptions(); break;
      default: return false;
    }
    return true;
  }

  function updateSeekHover(event: PointerEvent) {
    const seek = find<HTMLInputElement>("#stage-seek");
    const hover = find("#stage-hover");
    if (!seek || !hover) return;
    hover.hidden = event.target !== seek || !Number.isFinite(media.duration) || seek.disabled;
    if (!hover.hidden) {
      const bounds = seek.getBoundingClientRect();
      const thumbRadius = 5;
      const ratio = Math.max(0, Math.min(1, (event.clientX - bounds.left - thumbRadius) / Math.max(1, bounds.width - thumbRadius * 2)));
      const time = Math.max(0, Math.min(ratio * media.duration, media.duration - 0.01));
      const label = hover.querySelector("[data-stage-hover-time]");
      const chapterTitle = hover.querySelector<HTMLElement>(".stage-hover-chapter");
      const chapter = chapterAt(videoChapters(), time);
      const image = hover.querySelector("img");
      if (label) label.textContent = durationLabel(time);
      if (chapterTitle) {
        chapterTitle.textContent = chapter?.title ?? "";
        chapterTitle.hidden = !chapter?.title;
      }
      const margin = Math.min(chapter?.title ? 98 : 83, bounds.width / 2);
      hover.style.left = `${Math.min(bounds.width - margin, Math.max(margin, event.clientX - bounds.left))}px`;
      if (image && item?.kind === "video" && !dragging && event.pointerType !== "touch") preview.hover(image, item.id, time);
    } else preview.leave();
  }
  host.addEventListener("pointermove", event => {
    if (!active) return;
    if (event.movementX || event.movementY || host.dataset.controls === "hidden") reveal();
    updateSeekHover(event);
  });
  function hideSeekHover() {
    const hover = find("#stage-hover");
    if (hover) hover.hidden = true;
    preview.leave();
  }
  host.addEventListener("pointerleave", hideSeekHover);
  host.addEventListener("pointerdown", event => {
    if (!active) return;
    keyboard = false;
    dragging = event.target instanceof HTMLInputElement && event.target.id === "stage-seek";
    if (dragging) {
      preview.leave();
      updateSeekHover(event);
    }
    reveal();
  });
  const release = (event: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (event.type === "pointerup" && event.pointerType !== "touch" && document.elementFromPoint(event.clientX, event.clientY) === find("#stage-seek")) updateSeekHover(event);
    else hideSeekHover();
    reveal();
  };
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  host.addEventListener("focusin", reveal);
  host.addEventListener("focusout", () => queueMicrotask(schedule));
  host.addEventListener("click", event => {
    if (!active) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const action = target.closest<HTMLButtonElement>("[data-stage-action]")?.dataset.stageAction;
    if (!action) {
      if (target === media || target === host || target.closest(".music-surface")) { if (panel) closePanel(); else toggleOnSurface(); }
      return;
    }
    switch (action) {
      case "back": hooks.back(); break;
      case "mini": hooks.mini(); break;
      case "toggle": if (resumeAt) hooks.resume(false); else hooks.toggle(); break;
      case "back-ten": hooks.seek(media.currentTime - 10); break;
      case "forward-ten": hooks.seek(media.currentTime + 10); break;
      case "previous": case "next": hooks.move(action === "previous" ? -1 : 1); break;
      case "mute": hooks.mute(); break;
      case "fullscreen": hooks.fullscreen(); break;
      case "remaining": remaining = !remaining; update(state, find(".stage-error p")?.textContent ?? ""); break;
      case "options": case "captions": case "scenes": case "queue": case "track":
        if (panel === action) closePanel(); else showPanel(action, keyboard); break;
      case "immerse":
        closePanel(); clearTimeout(timer); host.focus({ preventScroll: true }); host.dataset.controls = "hidden"; return;
      case "resume": hooks.resume(false); break;
      case "restart": hooks.resume(true); break;
      case "convert": if (item) hooks.convert(item.id); break;
      case "external": if (item) hooks.external(item.id); break;
      case "import-caption":
        if (!importingCaption) {
          importingCaption = true;
          void hooks.importCaption(language).finally(() => { importingCaption = false; });
        }
        break;
      case "import-styled": void loadStyled(); break;
    }
    reveal();
  });
  host.addEventListener("input", event => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.id === "stage-seek") hooks.seek(Number(target.value));
    if (target.id === "stage-volume") hooks.volume(Number(target.value));
    if (target.id === "stage-caption-language") language = target.value;
  });
  host.addEventListener("change", event => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    switch (target.id) {
      case "stage-rate": hooks.rate(Number(target.value)); break;
      case "stage-fit": hooks.preference("fill", target.value === "cover"); host.dataset.fit = target.value; paintCaption(); break;
      case "stage-caption-track": {
        const track = embeddedCaptions?.find(candidate => target.value === `embedded-${candidate.index}`);
        if (track && target.value !== styledSelection) void loadStyled(track);
        else selectCaption(target.value);
        break;
      }
      case "stage-caption-size":
        if (target.value === "small" || target.value === "normal" || target.value === "large") {
          captionSize = target.value; hooks.captionSize(captionSize); host.dataset.captionSize = captionSize; paintCaption();
        }
        break;
      case "stage-caption-offset":
        if (!(target instanceof HTMLInputElement)) break;
        offset = Number.isFinite(target.valueAsNumber) ? Math.max(-120, Math.min(120, target.valueAsNumber)) : 0;
        target.value = String(offset); paintCaption(); break;
      case "stage-caption-contrast":
        hooks.preference("captionContrast", target instanceof HTMLInputElement && target.checked);
        host.dataset.captionContrast = String(target instanceof HTMLInputElement && target.checked); break;
      case "stage-audio-track": void chooseAudio(target.value); break;
      case "stage-chapter":
        if (target.value) {
          hooks.seek(Number(target.value));
          target.value = "";
          closePanel(true);
        }
        break;
      case "stage-autoplay": hooks.preference("autoplay", target instanceof HTMLInputElement && target.checked); break;
    }
  });

  return { show, render, hide, update, key, setFullscreen, selectCaption, syncMusic, clearPreview: preview.clear };
}
