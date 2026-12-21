import { durationLabel } from "./presentation";
import { escapeHtml as h, sourceUrls, type Copy, type HomeState, type Snapshot } from "./contracts";
import { action, icon, option, unknownDuration } from "./views-common";
import { isFullColor } from "./graphics-color";
import { researchIdentifier } from "./research-origin";
import type { WorkOptions } from "./options";

export function homeSourceHint(input: string, links = sourceUrls(input)) {
  const research = researchIdentifier(input);
  if (research) return `${research.provider} · ${research.identifier}`;
  if (!links.invalid && links.urls.length === 1) return new URL(links.urls[0]).hostname;
  return "";
}

function outputProfiles(home: HomeState, batch: boolean, t: Copy): string {
  const video = batch || Boolean(home.media?.hasVideo);
  const audio = batch || Boolean(home.media?.hasAudio);
  const profiles = [
    ["mp4", "video", t("Vídeo compatible", "Compatible video"), "MP4 · H.264 / AAC", video],
    ["source", "file", t("Vídeo original", "Original video"), t("Sin recodificar", "No re-encoding"), video],
    ["mp3", "audio", t("Audio compatible", "Compatible audio"), "MP3", audio],
    ["m4a", "record", t("Audio compatible", "Compatible audio"), "M4A · AAC", audio],
    ["opus", "wave", t("Audio comprimido", "Compressed audio"), "Opus", audio],
    ["audio", "wave", t("Audio original", "Original audio"), t("Códec de origen", "Source codec"), audio],
  ] as const;
  return profiles.map(([value, glyph, title, detail, enabled]) => {
    const label = `${title} · ${detail}`;
    return `<option value="${value}" aria-label="${h(label)}" ${home.format === value ? "selected" : ""} ${enabled ? "" : "disabled"}>
      ${icon(glyph)}<span>${title} <small>${detail}</small></span></option>`;
  }).join("");
}

function videoSubtitleOptions(home: HomeState, preset: WorkOptions | null, t: Copy): string {
  const tracks = home.media?.subtitleLanguages ?? [];
  const presetMode = preset?.subtitleMode ?? "none";
  if (!tracks.length && presetMode === "none") return "";
  const languages = preset?.subtitleLanguages ?? [];
  const manual = presetMode === "embed" && !preset?.automaticSubtitles && languages.length === 1 && tracks.includes(languages[0]);
  const advanced = presetMode !== "none" && !manual;
  const presetLabel = presetMode === "only" ? t("Solo subtítulos", "Subtitles only")
    : presetMode === "sidecar" ? t("Archivos junto al vídeo", "Files beside video") : t("Dentro del contenedor", "Inside container");
  const selected = advanced ? "preset-summary" : preset ? manual ? languages[0] : "" : home.subtitleLanguage;
  const description = [presetLabel, languages.join(", "), preset?.automaticSubtitles ? t("Automáticos incluidos", "Automatic tracks included") : ""].filter(Boolean).join(" · ");
  return `<label class="full-width">${t("Subtítulos", "Subtitles")}<select id="subtitles" title="${h(advanced ? description :
    t("Integrar una pista manual en el archivo", "Embed a manual subtitle track in the file"))}">
    ${advanced ? '<option value="preset-summary" selected disabled>' + h(description) + '</option>' : ""}
    ${option("", t("Sin subtítulos", "No subtitles"), selected)}
    ${tracks.map(language => option(language, language, selected)).join("")}
  </select></label>`;
}

export function homeView(home: HomeState, snapshot: Snapshot, ready: boolean, desktop: boolean, t: Copy, preset: WorkOptions | null = null): string {
  const parsed = sourceUrls(home.input);
  const hint = homeSourceHint(home.input, parsed);
  const research = researchIdentifier(home.input);
  const openLabel = research ? t("Abrir ficha", "Open record") : t("Analizar enlace", "Analyze link");
  const media = home.media;
  const entries = media?.entries.length ? media.entries : parsed.urls.length > 1 ? parsed.urls.map(url => ({ id: url, url, title: new URL(url).hostname, thumbnail: null, duration: null })) : [];
  const batch = entries.length > 0;
  const videoOutput = !batch && media?.hasVideo && (home.format === "mp4" || home.format === "source");
  const subtitlesOnly = preset?.subtitleMode === "only";
  const extraHeight = videoOutput && home.quality && !media.heights.includes(Number(home.quality))
    ? option(home.quality, t(`${home.quality}p · No detectada`, `${home.quality}p · Not detected`), home.quality, "video") : "";
  const canSubmit = ready && !home.loading && !home.submitting && !parsed.invalid && (batch ? home.selectedUrls.size > 0 : media !== null);
  return `<div class="home-identity"><button type="button" id="emblem-activate" class="emblem-control" data-action="emblem-activate" aria-pressed="${isFullColor()}" aria-label="${t("Emblema nabnab. Pulsa diez veces para cambiar el color.","nabnab emblem. Activate ten times to change the color.")}"><canvas id="emblem" aria-hidden="true"></canvas></button></div>
    <div class="home-workspace">
      <form id="source-form" autocomplete="off" aria-busy="${home.loading}" class="source-form ${home.loading ? "is-loading" : ""}">
        <label class="sr-only" for="url">${t("Enlaces", "Links")}</label>
        <div class="url-control"><span class="source-emblem" aria-hidden="true"></span><textarea id="url" rows="1" maxlength="24000" placeholder="${t("Pega un enlace o arrastra un archivo", "Paste a link or drop a file")}" aria-describedby="source-origin-value" spellcheck="false">${h(home.input)}</textarea><button type="button" class="icon-button source-clear" data-action="source-clear" title="${t("Borrar entrada", "Clear input")}" aria-label="${t("Borrar entrada", "Clear input")}">${icon("close")}</button><button type="submit" id="load" class="icon-button" title="${openLabel}" aria-label="${openLabel}" ${!desktop || home.loading ? "disabled" : ""}>${icon("arrow")}</button></div>
      </form>
      <span id="source-status" class="sr-only" role="status" aria-live="polite" aria-atomic="true">${home.loading ? t("Analizando el enlace.", "Analyzing the link.") : batch ? `${entries.length} ${t("elementos disponibles.", "items available.")}` : media ? t("Contenido listo. Revisa las opciones para descargar.", "Content ready. Review the download options.") : ""}</span>
      <div class="source-actions">${action("url-file", t("Importar enlaces", "Import links"), "add", "quiet", !desktop ? "disabled" : "")}
        <span class="source-origin" id="source-origin" ${hint ? "" : "hidden"}><span id="source-origin-value" class="path">${h(hint)}</span><kbd aria-hidden="true">↵</kbd></span>
        <span class="source-hint" id="source-shortcut" ${hint ? "hidden" : ""}><kbd>Shift</kbd><kbd>↵</kbd> ${t("Nueva línea", "New line")}</span>
      </div>
      ${!desktop ? `<div class="notice">${icon("info")}<p>${t("Abre la aplicación de escritorio nabnab para descargar o trabajar con tus archivos.", "Open the nabnab desktop app to download or work with your files.")}</p></div>` : !ready ? `<div class="notice">${icon("info")}<div><strong>${t("Prepara los motores para empezar", "Prepare engines to get started")}</strong><p>${t("Puedes usar la biblioteca y revisar los ajustes mientras tanto.", "You can use the library and review settings in the meantime.")}</p>${action("prepare-engines", t("Revisar motores", "Review engines"), undefined, "quiet")}</div></div>` : ""}
      ${parsed.invalid && !research ? `<p class="inline-error" id="source-input-error">${icon("error")}${t("Usa enlaces HTTP o HTTPS completos, sin credenciales, o un identificador de arXiv o Zenodo.", "Use complete HTTP or HTTPS links without credentials, or an arXiv or Zenodo identifier.")}</p>` : ""}
      ${parsed.truncated ? `<p class="inline-error">${t("El límite es de 100 enlaces por lote. Divide el archivo antes de continuar.", "The limit is 100 links per batch. Split the file before continuing.")}</p>` : ""}
      ${media || batch ? `<section class="source-preview" aria-label="${t("Contenido y opciones", "Content and options")}">
        ${batch ? `<div class="section-heading"><div><h2>${h(media?.title ?? t("Lote de enlaces", "Link batch"))}</h2><p>${entries.length} ${t("elementos", "items")} · ${t("Las calidades se comprueban al iniciar cada elemento.", "Qualities are checked when each item starts.")}</p></div><label class="check-label"><input id="select-all-sources" type="checkbox" ${home.selectedUrls.size === entries.length ? "checked" : ""}>${t("Todos", "All")}</label></div>
          <ul class="source-batch">${entries.map(entry => `<li><label><input type="checkbox" data-source-url="${h(entry.url)}" ${home.selectedUrls.has(entry.url) ? "checked" : ""}><span><strong>${h(entry.title)}</strong><small>${h(new URL(entry.url).hostname)}${entry.duration !== null ? " · " + durationLabel(entry.duration) : ""}</small></span></label></li>`).join("")}</ul>` : media ? `<div class="preview-heading ${media.thumbnail?"with-thumbnail":"is-fallback"}">${media.thumbnail ? `<div class="preview-media"><img class="preview-image" src="${h(media.thumbnail)}" alt="" referrerpolicy="no-referrer">${media.duration!==null?`<span class="preview-duration">${durationLabel(media.duration)}</span>`:""}</div>` : `<div class="preview-placeholder">${icon(media.hasVideo ? "video" : "audio")}</div>`}<div class="video-heading"><h2 id="video-title">${h(media.title)}</h2><p>${h(media.uploader ?? t("Origen", "Source"))}${!media.thumbnail?" · "+unknownDuration(media.duration,t):""} · ${t("Tamaño desconocido", "Size unknown")}</p></div></div>` : ""}
        <div class="output-options"><label>${t("Perfil de salida", "Output profile")}<select id="output-format">${outputProfiles(home, batch, t)}</select></label>
        ${videoOutput && !subtitlesOnly ? `<label>${t("Calidad", "Quality")}<select id="quality">
          ${option("", t("Mejor disponible", "Best available"), home.quality, "layers")}${extraHeight}
          ${media.heights.map(height => option(String(height), `${height}p`, home.quality, "video")).join("")}</select></label>` : home.format === "mp3" ? `<label>${t("Bitrate", "Bitrate")}<select id="audio-bitrate">${[128,192,256,320].map(rate => option(String(rate), `${rate} kbps`, home.audioBitrate, "wave")).join("")}</select></label>` : ""}${videoOutput ? videoSubtitleOptions(home, preset, t) : ""}</div>
        ${subtitlesOnly ? "" : `<p class="field-note">${home.format === "mp4" ? t("Prioriza H.264/AAC. Los streams incompatibles se recodificarán antes de guardar.", "Prefers H.264/AAC. Incompatible streams will be re-encoded before saving.") : home.format === "source" ? t("Conserva los códecs de origen. El contenedor puede ser MP4, WebM o MKV.", "Keeps source codecs. The container may be MP4, WebM or MKV.") : home.format === "audio" ? t("Extrae la pista sin mejorar ni cambiar su códec. La extensión dependerá del original.", "Extracts the track without improving or changing its codec. The extension depends on the source.") : t("Convertir con pérdida no mejora el audio original.", "Lossy conversion does not improve the original audio.")}</p>`}
        <div class="destination-row"><span>${icon("folder")}<span><small>${t("Destino", "Destination")}</small><span title="${h(snapshot.settings.folder)}">${h(snapshot.settings.folder || t("Elige una carpeta", "Choose a folder"))}</span></span></span>${action("choose-folder", t("Cambiar", "Change"), undefined, "quiet")}</div>
        <div class="preview-submit">${action("queue-download", home.submitting ? t("Añadiendo…", "Adding…") : batch ? t("Añadir a la cola", "Add to queue") : subtitlesOnly ? t("Descargar subtítulos", "Download subtitles") : t("Descargar", "Download"), "downloads", "primary", `id="download" ${!canSubmit || parsed.truncated ? "disabled" : ""}`)}</div>
      </section>` : ""}
    </div>`;
}

