import { selectedSource, toolChoice } from "./tool-preview";
import { escapeHtml as h, type Copy, type LibraryItem, type Snapshot } from "./contracts";
import { searchKey } from "./presentation";
import { action, option } from "./views-common";

interface Hooks {
  command<T>(name: string, args?: Record<string, unknown>): Promise<T>;
  snapshot(): Snapshot;
  refresh(): Promise<void>;
  render(): void;
  notify(message: string): void;
  t: Copy;
}

type Kind = "join" | "replaceAudio" | "burnSubtitles";
type Source = "video" | "audio";
type Options = { kind: "join"; mode: "copy" | "encode"; width: number; height: number; fps: number }
  | { kind: "replaceAudio" } | { kind: "burnSubtitles"; trackId: string };

let kind: Kind = "join";
let joinMode: "copy" | "encode" = "copy";
let selected: string[] = [];
const sourceIds = { video: "", audio: "" };
const queries = { video: "", audio: "" };
let trackId = "";
let width = 1280, height = 720, fps = 30;
let working = false;
let burnAvailable: boolean | null = null;

function value(id: string): string {
  const element = document.getElementById(id);
  return element instanceof HTMLSelectElement || element instanceof HTMLInputElement ? element.value : "";
}

function capture(): void {
  trackId = value("media-edit-track") || trackId;
  if (joinMode === "encode") {
    width = Number(value("media-edit-width")) || width;
    height = Number(value("media-edit-height")) || height;
    fps = Number(value("media-edit-fps")) || fps;
  }
}

function sourcePicker(source: Source, label: string, items: LibraryItem[], t: Copy): string {
  const id = "media-edit-" + source;
  const item = items.find(item => item.id === sourceIds[source]);
  if (!item) return `<p class="field-note">${t("No hay archivos disponibles en Biblioteca.", "No files are available in Library.")}</p>`;
  const needle = searchKey(queries[source].trim());
  const candidates = items.filter(candidate => searchKey(candidate.name).includes(needle));
  return `<section class="media-edit-source" aria-labelledby="${id}-heading">
    <h3 id="${id}-heading">${h(label)}</h3>
    ${selectedSource(item, t)}
    <details id="${id}-picker"><summary>${source === "video" ? t("Cambiar vídeo", "Change video") : t("Cambiar audio", "Change audio")}</summary>
      <div class="library-picker">
        <label for="${id}-query">${t("Buscar en Biblioteca", "Find in Library")}</label>
        <input id="${id}-query" data-media-edit-query="${source}" type="search" value="${h(queries[source])}" ${working ? "disabled" : ""}>
        ${candidates.length ? `<ul role="radiogroup" aria-labelledby="${id}-heading">${candidates.slice(0, 200).map(candidate => `
          <li><label><input id="${id}-choice-${h(candidate.id)}" type="radio" name="${id}" data-media-edit-source="${source}" value="${h(candidate.id)}"
            ${candidate.id === item.id ? "checked" : ""} ${working ? "disabled" : ""}>${toolChoice(candidate, t)}</label></li>`).join("")}</ul>`
          : `<p class="field-note" role="status">${t("No hay archivos para esta búsqueda.", "No files match this search.")}</p>`}
        ${candidates.length > 200 ? `<p class="field-note" role="status">${t("Se muestran los primeros 200 archivos. Acota la búsqueda.", "Showing the first 200 files. Narrow the search.")}</p>` : ""}
      </div>
    </details>
  </section>`;
}

function joinControls(videos: LibraryItem[], t: Copy): string {
  return `<label>${t("Método", "Method")}<select id="media-edit-join-mode">${option("copy", t("Copiar streams compatibles", "Copy compatible streams"), joinMode)}${option("encode", t("Recodificar y normalizar", "Re-encode and normalize"), joinMode)}</select></label>
    ${joinMode === "encode" ? `<div class="tool-options">
        <label>${t("Ancho", "Width")}<input id="media-edit-width" type="number" min="16" max="8192" step="2" required value="${width}"></label>
        <label>${t("Alto", "Height")}<input id="media-edit-height" type="number" min="16" max="8192" step="2" required value="${height}"></label>
        <label>FPS<input id="media-edit-fps" type="number" min="1" max="120" required value="${fps}"></label>
      </div>` : ""}
    <p class="field-note">${joinMode === "copy"
      ? t("Copiar conserva los streams y exige códecs, resolución, FPS y audio compatibles. El resultado es MKV.", "Copying preserves streams and requires compatible codecs, resolution, FPS and audio. Output is MKV.")
      : t("Recodifica H.264/AAC. Ajusta la imagen a las dimensiones y FPS elegidos, con márgenes para conservar proporciones. Normaliza audio a estéreo de 48 kHz y añade silencio donde falte audio.", "Re-encodes H.264/AAC. Fits video to the selected dimensions and FPS, padding to keep proportions. Normalizes audio to stereo at 48 kHz and adds silence where audio is missing.")}</p>
    <div class="library-picker"><ul>${videos.slice(0, 200).map(item => `<li><label><input type="checkbox" data-media-edit-input="${h(item.id)}" ${selected.includes(item.id) ? "checked" : ""}>${toolChoice(item, t)}</label></li>`).join("")}</ul></div>
    <ol class="document-order">${selected.map((id, index) => `<li><span>${h(videos.find(item => item.id === id)?.name ?? id)}</span><div class="button-group">
      ${action("media-edit-up", t("Subir", "Move up"), undefined, "quiet", `data-id="${h(id)}" ${index === 0 ? "disabled" : ""}`)}
      ${action("media-edit-down", t("Bajar", "Move down"), undefined, "quiet", `data-id="${h(id)}" ${index === selected.length - 1 ? "disabled" : ""}`)}
    </div></li>`).join("")}</ol>`;
}

export function mediaEditsPanel(snapshot: Snapshot, t: Copy): string {
  const audio = snapshot.library.filter(item => !item.missing && (item.kind === "audio" || item.kind === "video"));
  const videos = audio.filter(item => item.kind === "video");
  selected = selected.filter(id => videos.some(item => item.id === id));
  if (!videos.some(item => item.id === sourceIds.video)) sourceIds.video = videos[0]?.id ?? "";
  if (!audio.some(item => item.id === sourceIds.audio)) sourceIds.audio = audio.find(item => item.id !== sourceIds.video)?.id ?? audio[0]?.id ?? "";
  const tracks = videos.find(item => item.id === sourceIds.video)?.details?.tracks ?? [];
  if (!tracks.some(track => track.id === trackId)) trackId = tracks[0]?.id ?? "";
  const canSubmit = kind === "join" ? selected.length >= 2
    : Boolean(sourceIds.video && (kind === "replaceAudio" ? sourceIds.audio : burnAvailable && trackId));

  return `<details class="tool-section media-edit-tools" id="media-edit-tools"><summary>${t("Unir clips, sustituir audio y subtítulos", "Join clips, replace audio and subtitles")}</summary>
    <p class="field-note">${t("Crea una copia en la cola. Conserva todos los originales.", "Creates a copy through the queue. Preserves all originals.")}</p>
    <form id="media-edit-form"><label>${t("Operación", "Operation")}<select id="media-edit-kind">
      ${option("join", t("Unir clips en orden", "Join clips in order"), kind)}
      ${option("replaceAudio", t("Sustituir audio de un vídeo", "Replace video audio"), kind)}
      <option value="burnSubtitles" ${kind === "burnSubtitles" ? "selected" : ""} ${burnAvailable ? "" : "disabled"}>
        ${t("Incrustar subtítulos en la imagen", "Burn subtitles into video")}${burnAvailable ? "" : t(" · requiere filtro libass", " · requires libass filter")}</option>
    </select></label>
    ${kind === "join" ? joinControls(videos, t) : `
      <div class="media-edit-sources">
        ${sourcePicker("video", t("Vídeo original", "Original video"), videos, t)}
        ${kind === "replaceAudio" ? sourcePicker("audio", t("Nueva fuente de audio", "New audio source"), audio, t) : ""}
      </div>
      ${kind === "replaceAudio" ? `
        <p class="field-note">${t("Copia el stream de vídeo a MKV y codifica el audio como AAC. El audio más corto se completa con silencio y el más largo se recorta a la duración del vídeo.", "Copies the video stream into MKV and encodes audio as AAC. Shorter audio is padded with silence, and longer audio is trimmed to the video duration.")}</p>`
        : `<label>${t("Pista local", "Local track")}<select id="media-edit-track" required>${tracks.map(track => option(track.id, `${track.language} · ${track.origin}`, trackId)).join("")}</select></label>
          <p class="field-note">${t("Recodifica el vídeo como H.264/AAC a MP4, con los subtítulos visibles en la imagen. Este cambio no se puede deshacer en la copia.", "Re-encodes video as H.264/AAC into MP4, with subtitles visible in the image. This change cannot be undone in the copy.")}</p>`}`}
    ${burnAvailable === false ? `<p class="field-note">${t("El componente FFmpeg instalado no incluye el filtro libass. Puedes unir clips y sustituir audio; quemar subtítulos necesita un componente con ese filtro.", "The installed FFmpeg component has no libass filter. Clip joining and audio replacement are available. Burning subtitles requires a component with that filter.")}</p>` : ""}
    <button type="submit" class="button primary" ${working || !canSubmit ? "disabled" : ""}>${working ? t("Preparando…", "Preparing…") : t("Añadir a la cola", "Add to queue")}</button></form></details>`;
}

export function createMediaEdits(hooks: Hooks) {
  async function load(): Promise<void> {
    try {
      const result = await hooks.command<{ burnSubtitles: boolean }>("media_edit_capabilities");
      burnAvailable = result.burnSubtitles;
    } catch { burnAvailable = false; }
    hooks.render();
  }

  function input(target: HTMLInputElement): boolean {
    const source = target.dataset.mediaEditQuery;
    if (source !== "video" && source !== "audio") return false;
    capture();
    queries[source] = target.value;
    hooks.render();
    return true;
  }

  function change(target: HTMLInputElement | HTMLSelectElement): boolean {
    if (target instanceof HTMLInputElement && target.dataset.mediaEditInput) {
      capture();
      const id = target.dataset.mediaEditInput;
      if (target.checked && !selected.includes(id)) selected.push(id);
      else if (!target.checked) selected = selected.filter(value => value !== id);
    } else if (target instanceof HTMLInputElement && target.dataset.mediaEditSource) {
      const source = target.dataset.mediaEditSource;
      if (!target.checked || (source !== "video" && source !== "audio")) return true;
      capture();
      sourceIds[source] = target.value;
      if (source === "video") trackId = "";
    } else if (target.id === "media-edit-kind") {
      capture();
      const next = target.value;
      if (next === "join" || next === "replaceAudio" || next === "burnSubtitles") kind = next;
    } else if (target.id === "media-edit-join-mode") {
      capture();
      const next = target.value;
      if (next === "copy" || next === "encode") joinMode = next;
    } else if (target.id === "media-edit-track") {
      trackId = target.value;
      return true;
    } else return false;
    hooks.render();
    return true;
  }

  async function click(name: string, button: HTMLButtonElement): Promise<boolean> {
    if (name !== "media-edit-up" && name !== "media-edit-down") return false;
    capture();
    const from = selected.indexOf(button.dataset.id ?? "");
    const to = from + (name === "media-edit-up" ? -1 : 1);
    if (from >= 0 && to >= 0 && to < selected.length) {
      [selected[from], selected[to]] = [selected[to], selected[from]];
      hooks.render();
    }
    return true;
  }

  async function submit(form: HTMLFormElement): Promise<boolean> {
    if (form.id !== "media-edit-form") return false;
    if (working || document.activeElement?.matches("[data-media-edit-query]")) return true;
    capture();
    let options: Options;
    let ids: string[];
    if (kind === "join") {
      if (selected.length < 2) return true;
      options = { kind, mode: joinMode, width, height, fps };
      ids = [...selected];
    } else if (kind === "replaceAudio") {
      if (!sourceIds.video || !sourceIds.audio) return true;
      options = { kind };
      ids = [sourceIds.video, sourceIds.audio];
    } else {
      if (!burnAvailable || !sourceIds.video || !trackId) return true;
      options = { kind, trackId };
      ids = [sourceIds.video];
    }
    working = true;
    hooks.render();
    try {
      await hooks.command("queue_media_edit", { ids, options, clientRequest: crypto.randomUUID() });
      await hooks.refresh();
      hooks.notify(hooks.t("Edición añadida a la cola.", "Edit added to the queue."));
    } finally { working = false; hooks.render(); }
    return true;
  }
  return { load, input, change, click, submit };
}
