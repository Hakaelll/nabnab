import { selectedSource, toolChoice } from "./tool-preview";
import "./stems.css";
import { cancellableStates, escapeHtml as h, type Copy, type Job, type LibraryItem, type Snapshot } from "./contracts";
import { bytesLabel, durationLabel, isCancelled, searchKey } from "./presentation";
import { action, icon, option, stateLabel } from "./views-common";
import { isPlayable } from "./playback-preferences";

interface Component { id: string; installed: boolean; enabled: boolean; available: boolean; size: number; installedSize?: number }
interface Preview { previewId: number; seconds: number; channels: number; originalChannels: number }
type StemRole = "Vocals" | "Instrumental";
interface Hooks {
  snapshot(): Snapshot;
  command<T>(name: string, args?: Record<string, unknown>): Promise<T>;
  render(): void;
  refresh(): Promise<void>;
  notify(message: string): void;
  components(): void;
  compare(id: string, group: readonly string[]): void;
  comparison(): "queue" | "empty" | undefined;
  restoreComparison(): void;
  playingId(): string | undefined;
  pausePlayback(): void;
  share(ids: string[]): void;
  t: Copy;
}

const waveColumns = 88;
const sampleSeconds = 8;
const maximumStart = 30 * 60;
const sourceLimit = 24;

function sampleWaveforms(samples: AudioBuffer[]): string[] {
  const envelopes = samples.map(buffer => {
    const peaks = Array<number>(waveColumns).fill(0);
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const data = buffer.getChannelData(channel);
      for (let column = 0; column < waveColumns; column++) {
        const first = Math.floor(column * data.length / waveColumns);
        const end = Math.floor((column + 1) * data.length / waveColumns);
        let peak = peaks[column];
        for (let index = first; index < end; index++) peak = Math.max(peak, Math.abs(data[index]));
        peaks[column] = peak;
      }
    }
    return peaks;
  });
  const scale = Math.max(0.001, ...envelopes.flat());
  return envelopes.map(peaks => peaks.map((peak, column) => {
    const height = Math.max(0.15, 11 * peak / scale);
    return `M${column + 0.5},${(12 - height).toFixed(2)}V${(12 + height).toFixed(2)}`;
  }).join(" "));
}

export function createStemsTool(hooks: Hooks) {
  const { t } = hooks;
  let component: Component | null = null;
  let libraryId = "", query = "", start = 0;
  let picking = false;
  let publishedSetId = "";
  let preview: Preview | null = null;
  let exportPreviewId = 0;
  let busy = false, error = "", requestId = 0, revision = 0;
  let context: AudioContext | null = null;
  let buffers: AudioBuffer[] = [], gains: GainNode[] = [], nodes: AudioBufferSourceNode[] = [];
  let waveforms: string[] = [];
  let chosen = 0, position = 0, began = 0, frame = 0;
  let repeat = false, playbackEnd = 0;
  let playbackGeneration = 0;
  const labels = () => [t("Original", "Original"), t("Voz", "Vocals"), t("Instrumental", "Instrumental")];
  const sources = () => hooks.snapshot().library.filter(isPlayable);
  const selected = () => hooks.snapshot().library.find(item => item.id === libraryId && isPlayable(item));
  const ready = () => component?.installed && component.enabled && component.available;
  const disabled = () => busy ? "disabled" : "";
  const activeJob = (job: Job) => cancellableStates.includes(job.state);
  const matchesSource = (job: Job) => job.source.kind === "stems" && job.source.selection.libraryId === libraryId;

  function separationJob() {
    return hooks.snapshot().jobs.filter(matchesSource)
      .sort((left, right) => Number(activeJob(right)) - Number(activeJob(left)) || right.createdAt - left.createdAt)[0];
  }

  function sourceDuration() {
    const duration = selected()?.duration;
    return typeof duration === "number" && Number.isFinite(duration) && duration > 0 ? duration : null;
  }

  function sampleWindow(duration: number, seconds: number) {
    const span = Math.min(duration, maximumStart + sampleSeconds);
    const max = Math.max(0, Math.min(maximumStart, (Math.ceil(duration * 10) - 1) / 10));
    const value = Math.max(0, Math.min(max, Number.isFinite(seconds) ? seconds : 0));
    const end = Math.min(span, value + sampleSeconds);
    const time = (value: number) => {
      const tenths = Math.round(value * 10);
      return durationLabel(Math.floor(tenths / 10)) + (tenths % 10 ? t(",", ".") + tenths % 10 : "");
    };
    return { span: time(span), max, value, from: `${100 * value / span}%`, to: `${100 * end / span}%`,
      label: t(`De ${time(value)} a ${time(end)}`, `From ${time(value)} to ${time(end)}`),
      summary: value === seconds ? `${time(value)}–${time(end)}` : t("Inicio fuera de rango", "Start out of range") };
  }

  function syncSampleWindow(seconds: number) {
    const duration = sourceDuration();
    const slider = document.getElementById("stems-window");
    const summary = document.getElementById("stems-window-summary");
    if (!duration || !(slider instanceof HTMLInputElement) || !summary) return;
    const window = sampleWindow(duration, seconds);
    slider.value = String(window.value);
    slider.style.setProperty("--stems-window-from", window.from);
    slider.style.setProperty("--stems-window-to", window.to);
    slider.setAttribute("aria-valuetext", window.label);
    summary.textContent = window.summary;
  }

  function publishedSets() {
    if (!libraryId) return [];
    const { jobs, library } = hooks.snapshot();
    const completed = new Map(jobs.filter(job => matchesSource(job) && job.state === "completed").map(job => [job.id, job]));
    const groups = new Map<string, Map<StemRole, LibraryItem>>();
    for (const item of library) {
      const stem = item.details?.stems;
      if (!stem || item.missing || item.kind !== "audio" || item.parentId !== libraryId) continue;
      let group = groups.get(stem.setId);
      if (!group) {
        group = new Map();
        groups.set(stem.setId, group);
      }
      if (!group.has(stem.role) || completed.get(stem.setId)?.outputs.includes(item.path)) group.set(stem.role, item);
    }
    return [...groups].map(([id, group]) => {
      const job = completed.get(id);
      const files = (["Vocals", "Instrumental"] as const).flatMap(role => {
        const item = group.get(role);
        return item ? [{ role, item }] : [];
      });
      return {
        id, files,
        createdAt: job?.createdAt ?? Math.min(...files.map(({ item }) => item.addedAt || 0)),
        folder: job?.folder ?? files[0].item.path.replace(/[\\/][^\\/]+$/, ""),
      };
    }).sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
  }

  function publishedSet(sets = publishedSets()) {
    return sets.find(set => set.id === publishedSetId) ?? sets[0];
  }

  function choosePublishedSet(id: string) {
    const sets = publishedSets();
    const next = sets.find(set => set.id === id);
    const previous = publishedSet(sets);
    if (!next || next === previous) return;
    publishedSetId = id;
    const active = hooks.playingId();
    const role = previous?.files.find(({ item }) => item.id === active)?.role;
    const source = selected();
    if (active && role && hooks.comparison()) {
      const target = next.files.find(file => file.role === role)?.item.id ?? source?.id;
      if (target) hooks.compare(target, [active, target]);
    }
    hooks.render();
    document.getElementById("stems-published-set")?.focus({ preventScroll: true });
  }

  function results() {
    const sets = publishedSets();
    const set = publishedSet(sets);
    if (!set) return "";
    const { files } = set;
    const current = hooks.playingId();
    const listen = (id: string, label: string) => action("stems-compare", label, "audio", current === id ? "secondary" : "quiet",
      `id="stems-listen-${h(id)}" data-id="${h(id)}" aria-pressed="${current === id}"`);
    const source = selected();
    const comparison = hooks.comparison();
    const [original, vocals, instrumental] = labels();
    return `<section class="asset-review stems-output" aria-labelledby="stems-output-title">
      <div class="section-heading"><h3 id="stems-output-title">${t("Pistas completas", "Full-length stems")}</h3><span>FLAC · ${bytesLabel(files.reduce((total, { item }) => total + item.size, 0))}</span></div>
      ${sets.length > 1 ? `<label class="stems-set-picker" for="stems-published-set">${t("Exportación", "Export")}
        <select id="stems-published-set">${sets.map(entry =>
          option(entry.id, `${new Date(entry.createdAt).toLocaleString(hooks.snapshot().settings.language)} · ${entry.folder}`, set.id)).join("")}</select></label>` : ""}
      <div class="button-group stems-tracks" role="group" aria-label="${t("Comparar pistas completas", "Compare full-length stems")}">
        ${source ? listen(source.id, original) : ""}${files.map(({ role, item }) => listen(item.id, role === "Vocals" ? vocals : instrumental)).join("")}
      </div>
      <p class="field-note">${t("Cambia de pista en el mismo punto. Usa la barra inferior para pausar o buscar.", "Switch tracks at the same position. Use the player below to pause or seek.")}</p>
      ${files.length === 1 ? `<p class="field-note">${t("Solo queda una pista disponible de esta exportación.", "One stem from this export is available.")}</p>` : ""}
      <div class="button-group stems-tracks stems-result-actions">
        ${comparison ? action("stems-restore", comparison === "queue" ? t("Volver a mi cola", "Return to my queue")
          : t("Terminar comparación", "End comparison"), comparison === "queue" ? "list" : "close", "secondary") : ""}
        ${action("stems-share", files.length === 2 ? t("Enviar las dos pistas", "Send both stems")
          : t("Enviar pista disponible", "Send available stem"), "arrow", comparison ? "quiet" : "secondary")}
      </div>
    </section>`;
  }

  async function load() {
    try { component = (await hooks.command<Component[]>("optional_components")).find(entry => entry.id === "stems") ?? null; }
    catch (cause) { error = String(cause); }
    hooks.render();
  }

  function clock() {
    if (!context || !nodes.length) return position;
    const elapsed = Math.max(0, context.currentTime - began);
    return repeat && playbackEnd > 0 ? elapsed % playbackEnd : Math.min(playbackEnd, elapsed);
  }

  const progress = (time: number) => `${100 * time / (preview?.seconds || 1)}%`;

  function drawTime() {
    const time = clock();
    const range = document.getElementById("stems-position");
    if (range instanceof HTMLInputElement) range.value = String(time);
    const label = document.getElementById("stems-position-label");
    const timeLabel = durationLabel(time);
    if (label && label.textContent !== timeLabel) label.textContent = timeLabel;
    document.getElementById("stems-lanes")?.style.setProperty("--stems-progress", progress(time));
    if (nodes.length) frame = requestAnimationFrame(drawTime);
  }

  function stop() {
    playbackGeneration++;
    position = clock();
    cancelAnimationFrame(frame);
    for (const node of nodes) {
      node.onended = null;
      node.stop();
      node.disconnect();
    }
    for (const gain of gains) gain.disconnect();
    nodes = []; gains = [];
  }

  function pauseSample() {
    const wasPlaying = nodes.length > 0;
    stop();
    if (wasPlaying) hooks.render();
  }

  function play() {
    if (!context || !preview || !buffers.length) return;
    playbackEnd = repeat ? Math.min(preview.seconds, ...buffers.map(buffer => buffer.duration)) : preview.seconds;
    if (position >= playbackEnd - 0.01) position = 0;
    const audio = context;
    const when = audio.currentTime + 0.02;
    began = when - position;
    gains = buffers.map((_, index) => {
      const gain = audio.createGain();
      gain.gain.value = index === chosen ? 1 : 0;
      gain.connect(audio.destination);
      return gain;
    });
    nodes = buffers.map((buffer, index) => {
      const node = audio.createBufferSource();
      node.buffer = buffer;
      node.loop = repeat;
      node.loopEnd = playbackEnd;
      node.connect(gains[index]);
      node.start(when, position);
      return node;
    });
    nodes[0].onended = () => { stop(); hooks.render(); };
    drawTime();
  }

  function discard() {
    stop();
    if (exportPreviewId) void hooks.command("stems_release", { previewId: exportPreviewId }).catch(() => {});
    exportPreviewId = 0;
    if (context) void context.close();
    preview = null; context = null; buffers = []; waveforms = []; position = 0; chosen = 0;
  }

  function leave() {
    revision++;
    if (requestId) cancelSampleRequest(requestId);
    busy = false; requestId = 0; error = ""; picking = false;
    discard();
    hooks.restoreComparison();
  }

  function cancelSampleRequest(id: number) {
    void hooks.command("cancel_file_source_inspection", { requestId: id }).catch(() => {});
    void hooks.command("stems_release", { previewId: id }).catch(() => {});
  }

  function trackButtons() {
    return labels().map((label, index) => `<button type="button" class="stems-lane" data-action="stems-track" data-index="${index}" aria-pressed="${chosen === index}">
      <span class="stems-lane-label">${icon("audio")}${h(label)}</span>
      <span class="stems-wave" aria-hidden="true"><svg viewBox="0 0 ${waveColumns} 24" preserveAspectRatio="none" focusable="false">
        <path d="${waveforms[index]}" vector-effect="non-scaling-stroke"></path>
      </svg><span class="stems-playhead"></span></span>
    </button>`).join("");
  }

  function review() {
    if (!preview) return `<p class="field-note stems-empty">${t("Genera una muestra de hasta 8 segundos para comparar la mezcla y las pistas.", "Generate a sample of up to 8 seconds to compare the mix and the stems.")}</p>`;
    const time = clock();
    return `<div class="stems-review">
      <div id="stems-lanes" class="stems-lanes" role="group" aria-label="${t("Pista de escucha", "Track to listen to")}" style="--stems-progress:${progress(time)}">${trackButtons()}</div>
      <div class="stems-transport">
        ${action("stems-play", nodes.length ? t("Pausar", "Pause") : t("Reproducir", "Play"), nodes.length ? "pause" : "play", "secondary", 'id="stems-play"')}
        <label class="stems-timeline"><span class="stems-timeline-heading"><span>${t("Posición en la muestra", "Sample position")}</span>
          <span class="stems-time" aria-hidden="true"><span id="stems-position-label">${durationLabel(time)}</span> / ${durationLabel(preview.seconds)}</span></span>
          <input id="stems-position" type="range" min="0" max="${preview.seconds}" step="0.01" value="${time}"></label>
      </div>
      <div class="stems-review-actions"><p class="field-note">${t("Las pistas comparten la misma posición.", "Tracks share one position.")}</p>
        ${action("stems-repeat", t("Repetir muestra", "Repeat sample"), "retry", "quiet", `id="stems-repeat" aria-pressed="${repeat}"`)}</div>
      ${preview.originalChannels > preview.channels ? `<p class="field-note">${t("La entrada multicanal se mezcla a estéreo.", "The multichannel input is downmixed to stereo.")}</p>` : ""}
    </div>`;
  }

  function sourcePicker() {
    const source = selected();
    const needle = searchKey(query.trim());
    const matches = picking ? sources().filter(item => searchKey(item.name).includes(needle)) : [];
    return `<fieldset class="stems-fields" ${disabled()}><legend>${t("Entrada", "Input")}</legend>
      ${action("stems-picker", picking ? t("Cerrar lista", "Close list") : source ? t("Cambiar archivo", "Change file") : t("Elegir audio o vídeo", "Choose audio or video"),
        "folder", "secondary", `id="stems-picker-toggle" aria-expanded="${picking}" aria-controls="stems-picker"`)}
      ${action("import-files", t("Importar", "Import"), "add", "quiet")}
      <div id="stems-picker" class="stems-picker" ${picking ? "" : "hidden"}>
        ${picking ? `<label for="stems-query">${t("Buscar en Biblioteca", "Find in Library")}
          <input id="stems-query" type="search" value="${h(query)}"></label>
          ${matches.length ? `<div class="library-picker"><ul aria-label="${t("Archivos de audio y vídeo", "Audio and video files")}">
            ${matches.slice(0, sourceLimit).map(item => `<li><button type="button" class="tool-choice" data-action="stems-source"
              data-id="${h(item.id)}" aria-pressed="${item.id === libraryId}">${toolChoice(item, t)}</button></li>`).join("")}</ul></div>`
            : `<p class="field-note">${t("Importa un archivo o cambia la búsqueda.", "Import a file or change the search.")}</p>`}
          ${matches.length > sourceLimit ? `<p class="field-note">${t(`Se muestran ${sourceLimit} de ${matches.length} archivos. Acota la búsqueda.`,
            `Showing ${sourceLimit} of ${matches.length} files. Narrow the search.`)}</p>` : ""}` : ""}
      </div>
    </fieldset>${selectedSource(source, t)}`;
  }

  function render() {
    const duration = sourceDuration();
    const window = duration ? sampleWindow(duration, start) : null;
    const job = separationJob();
    const mib = (bytes: number) => `${new Intl.NumberFormat(t("es", "en"), { maximumFractionDigits: 1 }).format(bytes / 1048576)} MiB`;
    const status = ready() ? "" : `<div class="upscale-component"><div><strong>Spleeter · sherpa-onnx</strong>
      <p class="field-note">${t("Instala y activa el componente en Ajustes. El audio se procesa en CPU en este equipo.", "Install and enable the component in Settings. Audio is processed on this device’s CPU.")}</p>
      ${component ? `<small>${mib(component.size)} ${t("de descarga", "download")} · ${mib(component.installedSize ?? 0)} ${t("en disco", "on disk")}</small>` : ""}</div>
      ${action("stems-component", t("Ver componentes", "View components"), "settings", "secondary")}</div>`;
    return `<section class="tool-section image-assets-panel stems-tool">
      <header class="asset-panel-heading"><span>${icon("audio")}</span><div><h2>${t("Separar pistas", "Separate stems")}</h2>
        <p>${t("Escucha voz e instrumental por separado antes de exportar.", "Listen to vocals and instrumental separately before exporting.")}</p></div></header>
      ${status}${sourcePicker()}<form id="stems-form">
        <section class="asset-review" aria-labelledby="stems-review-title">
          <div class="section-heading"><h3 id="stems-review-title">${t("Muestra sincronizada", "Synchronized sample")}</h3></div>
          ${window ? `<div class="stems-window">
            <div class="stems-window-heading"><label for="stems-window">${t("Inicio en la línea de tiempo", "Start on timeline")}</label><output id="stems-window-summary" aria-live="off">${h(window.summary)}</output></div>
            <input id="stems-window" type="range" min="0" max="${window.max}" step="0.1" value="${window.value}" aria-valuetext="${h(window.label)}" ${busy || !window.max ? "disabled" : ""} style="--stems-window-from:${window.from};--stems-window-to:${window.to}">
            <div class="stems-window-heading" aria-hidden="true"><span>0:00</span><span>${h(window.span)}</span></div>
          </div>` : selected() ? `<p class="field-note">${t("Duración desconocida. Indica el segundo de inicio.", "Duration unknown. Enter the start time in seconds.")}</p>` : ""}
          <div class="stems-sample-controls">
            <label for="stems-start">${t("Inicio (segundos)", "Start (seconds)")}<input id="stems-start" type="number" min="0" max="${window?.max ?? maximumStart}" step="0.1" required value="${Number.isFinite(start) ? start : ""}" ${disabled()}></label>
            ${action("stems-preview", t("Generar muestra", "Generate sample"), "audio", "secondary", !ready() || !selected() || busy ? "disabled" : "")}
            ${requestId ? action("stems-cancel", t("Cancelar muestra", "Cancel sample"), "close", "quiet") : ""}
          </div>
          ${review()}
          ${busy ? `<p role="status" class="field-note">${requestId ? t("Separando la muestra en este equipo…", "Separating the sample on this device…") : t("Añadiendo a la cola…", "Adding to the queue…")}</p>` : ""}
          ${error ? `<p role="alert" class="asset-error">${h(error)}</p>` : ""}
        </section>
        <div class="asset-destination"><span>${t("Destino", "Destination")}<span class="path">${h(hooks.snapshot().settings.folder)}</span></span>
          ${action("choose-folder", t("Cambiar carpeta", "Change folder"), "folder", "quiet", disabled())}</div>
        <div class="asset-submit"><p class="field-note">${t("Dos pistas FLAC vinculadas al original · hasta 30 min por archivo. La separación es estimada y puede dejar filtraciones o artefactos.", "Two FLAC stems linked to the original · up to 30 min per file. Separation is estimated and may leave bleed or artifacts.")}</p>
          <button id="stems-export" type="submit" class="button primary" ${!exportPreviewId || busy || !ready() || !selected() || job && activeJob(job) ? "disabled" : ""}>${t("Exportar pistas", "Export stems")}</button></div>
        ${preview && !exportPreviewId && (!job || !activeJob(job)) ? `<p class="field-note">${t("Para otra exportación, genera una nueva muestra.", "Generate a new sample to export again.")}</p>` : ""}
        ${job && job.state !== "completed" ? `<div class="stems-job">
          <div><p class="field-note">${t("Trabajo de separación", "Separation job")} · ${h(job.folder)}</p>
            <strong role="status">${stateLabel(job.state, t)}</strong>
            ${job.error ? `<p class="field-note">${h(job.error.message)}</p>` : ""}</div>
          <div class="button-group stems-job-actions">
            ${activeJob(job) ? action("cancel-job", t("Cancelar exportación", "Cancel export"), "close", "quiet",
              `id="stems-cancel-export" data-id="${h(job.id)}"`) : ""}
            ${action("inspect-job", t("Ver en Descargas", "View in Downloads"), "arrow", "secondary",
              `id="stems-export-job" data-id="${h(job.id)}" data-focus-inspector`)}
          </div>
        </div>` : ""}
      </form>${results()}
    </section>`;
  }

  async function run(task: (revision: number) => Promise<void>) {
    if (busy) return;
    const active = ++revision;
    busy = true; error = ""; hooks.render();
    try { await task(active); }
    catch (cause) {
      if (revision === active && !isCancelled(cause)) error = String(cause).slice(0, 500);
    } finally {
      if (revision === active) { busy = false; requestId = 0; hooks.render(); }
    }
  }

  async function click(kind: string, button: HTMLElement) {
    switch (kind) {
      case "stems-component": hooks.components(); return true;
      case "stems-picker":
        if (busy) return true;
        picking = !picking;
        hooks.render();
        document.getElementById(picking ? "stems-query" : "stems-picker-toggle")?.focus({ preventScroll: true });
        return true;
      case "stems-source": {
        const id = button.dataset.id;
        if (busy || !id || !sources().some(item => item.id === id)) return true;
        picking = false;
        if (id !== libraryId) {
          libraryId = id;
          start = 0;
          publishedSetId = "";
          discard();
          error = "";
          hooks.restoreComparison();
        }
        hooks.render();
        document.getElementById("stems-picker-toggle")?.focus({ preventScroll: true });
        return true;
      }
      case "stems-preview": {
        if (!ready() || !selected()) return true;
        const field = document.getElementById("stems-start");
        if (!(field instanceof HTMLInputElement) || !field.reportValidity()) return true;
        await run(async active => {
          discard(); requestId = Date.now() * 1000 + 719;
          const id = requestId;
          hooks.render();
          const prepared = await hooks.command<Preview>("stems_preview", { libraryId, start, requestId: id });
          let audio: AudioContext | undefined;
          try {
            if (revision !== active) return;
            const decoder = new AudioContext({ sampleRate: 44100 });
            audio = decoder;
            const samples = await Promise.all(labels().map(async (_, track) =>
              decoder.decodeAudioData(await hooks.command<ArrayBuffer>("stems_sample", { previewId: prepared.previewId, track }))));
            if (revision !== active) return;
            waveforms = sampleWaveforms(samples);
            context = audio; buffers = samples; preview = prepared;
            exportPreviewId = prepared.previewId;
          } finally {
            if (!audio || context !== audio) {
              if (audio) void audio.close();
              void hooks.command("stems_release", { previewId: prepared.previewId }).catch(() => {});
            }
          }
        });
        return true;
      }
      case "stems-cancel":
        if (requestId) {
          cancelSampleRequest(requestId);
          revision++;
          busy = false;
          requestId = 0;
          hooks.render();
          document.querySelector<HTMLElement>('[data-action="stems-preview"]')?.focus({ preventScroll: true });
        }
        return true;
      case "stems-track": {
        const next = Number(button.dataset.index);
        if (!buffers[next] || next === chosen) return true;
        chosen = next;
        if (context && gains.length) {
          const now = context.currentTime;
          for (const [index, gain] of gains.entries()) {
            gain.gain.setTargetAtTime(index === chosen ? 1 : 0, now, 0.005);
          }
        }
        for (const lane of document.querySelectorAll<HTMLButtonElement>("#stems-lanes .stems-lane")) {
          lane.setAttribute("aria-pressed", String(Number(lane.dataset.index) === chosen));
        }
        return true;
      }
      case "stems-play":
        if (nodes.length) stop();
        else if (context) {
          const audio = context;
          const generation = ++playbackGeneration;
          try { await audio.resume(); }
          catch (cause) {
            if (generation !== playbackGeneration) return true;
            throw cause;
          }
          if (generation !== playbackGeneration) return true;
          hooks.pausePlayback();
          play();
        }
        hooks.render();
        document.getElementById("stems-play")?.focus({ preventScroll: true });
        return true;
      case "stems-repeat": {
        if (!preview) return true;
        const playing = nodes.length > 0;
        if (playing) stop();
        repeat = !repeat;
        if (playing) play();
        button.setAttribute("aria-pressed", String(repeat));
        return true;
      }
      case "stems-compare": {
        const id = button.dataset.id;
        const set = publishedSet();
        const group = [libraryId, ...(set?.files.map(({ item }) => item.id) ?? [])];
        if (id && group.includes(id)) {
          publishedSetId = set?.id ?? "";
          const stoppedSample = nodes.length > 0;
          stop();
          hooks.compare(id, group);
          if (stoppedSample) hooks.render();
          document.getElementById(`stems-listen-${id}`)?.focus({ preventScroll: true });
        }
        return true;
      }
      case "stems-restore":
        stop();
        hooks.restoreComparison();
        document.getElementById(`stems-listen-${libraryId}`)?.focus({ preventScroll: true });
        return true;
      case "stems-share": {
        const ids = publishedSet()?.files.map(({ item }) => item.id);
        if (ids?.length) hooks.share(ids);
        return true;
      }
      default: return false;
    }
  }

  function input(target: HTMLElement) {
    if (target.id === "stems-query" && target instanceof HTMLInputElement) {
      query = target.value; hooks.render(); return true;
    }
    if (target.id === "stems-position" && target instanceof HTMLInputElement) {
      const playing = nodes.length > 0;
      stop(); position = Number(target.value);
      if (playing) play();
      else drawTime();
      return true;
    }
    if (target.id === "stems-window" && target instanceof HTMLInputElement) {
      const number = document.getElementById("stems-start");
      if (number instanceof HTMLInputElement) number.value = target.value;
      syncSampleWindow(target.valueAsNumber);
      return true;
    }
    if (target.id === "stems-start" && target instanceof HTMLInputElement) {
      start = target.valueAsNumber;
      if (!preview && !error) { syncSampleWindow(start); return true; }
    } else return false;
    discard(); error = ""; hooks.render();
    return true;
  }

  function change(target: HTMLElement) {
    if (target.id === "stems-published-set" && target instanceof HTMLSelectElement) {
      choosePublishedSet(target.value);
      return true;
    }
    if (target.id !== "stems-window") return false;
    const number = document.getElementById("stems-start");
    return number instanceof HTMLInputElement && input(number);
  }

  async function submit(form: HTMLFormElement) {
    if (form.id !== "stems-form") return false;
    if (exportPreviewId && selected() && ready() && !hooks.snapshot().jobs.some(job => matchesSource(job) && activeJob(job))) {
      const focused = document.activeElement?.id === "stems-export";
      const previewId = exportPreviewId;
      await run(async () => {
        await hooks.command("queue_stems", { previewId, clientRequest: crypto.randomUUID() });
        if (exportPreviewId === previewId) {
          exportPreviewId = 0;
          void hooks.command("stems_release", { previewId }).catch(() => {});
        }
        await hooks.refresh();
        hooks.notify(t("Separación añadida a Descargas.", "Separation added to Downloads."));
      });
      if (focused && document.activeElement === document.body) {
        (document.getElementById("stems-export-job") ?? document.getElementById("stems-export"))?.focus({ preventScroll: true });
      }
    }
    return true;
  }

  return { render, load, leave, click, input, change, submit, pauseSample,
    observe: (job: Job) => { if (matchesSource(job)) hooks.render(); } };
}
