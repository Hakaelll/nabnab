import { activeStates, escapeHtml as h, type Copy, type Job, type Snapshot } from "./contracts";
import { action, option, stateLabel } from "./views-common";
import { publishedTranslationFile, translationOutput } from "./translation-output";
import { audioBlob, type VoiceSample, type VoiceSettings, type VoiceStatus } from "./voice-ui";
import { isCancelled } from "./presentation";

export interface DubSelection { draftId: string; revision: number; settings: VoiceSettings }
export interface DubVideoOptions {
  voiceJobId: string;
  videoId: string;
  mode: "alternate" | "replace" | "mix" | "instrumental";
  originalAudioId?: string;
  instrumentalId?: string;
}
interface OriginalAudio { id: string; title: string | null; language: string | null; codec: string | null }
interface TimedSample extends VoiceSample {
  speechSeconds: number;
  availableSeconds: number;
  fit: "fits" | "needsAcceleration" | "tooLong";
}
interface DraftContext { id: string; revision: number; pair: "es-en" | "en-es"; sourceId: string; count: number }
type LocalInspection = "dub_sample" | "inspect_dub_video_audio";
interface Hooks {
  draft(): DraftContext | null;
  hasEdits(): boolean;
  focusCue(index: number): Promise<void>;
  cueTiming(index: number): string;
  cueText(index: number): string;
  originalCue(index: number): { text: string; videoId?: string } | undefined;
  reviewOriginal(index: number, focusId: string): boolean;
  snapshot(): Snapshot;
  command<T>(name: string, args?: Record<string, unknown>): Promise<T>;
  render(): void;
  refresh(): Promise<void>;
  components(target: "voice"): void;
  t: Copy;
}

const pending = (job: Job | undefined) => job && (activeStates.includes(job.state) || job.state === "pending" || job.state === "paused");

export function createDubbing(hooks: Hooks) {
  const { t } = hooks;
  let status: VoiceStatus | null = null, error = "";
  let operation: symbol | null = null;
  let voiceId = "", rate = 0, volume = 100, videoId = "", sampleCue = 0;
  let mode: DubVideoOptions["mode"] = "alternate";
  let audioReview: { videoId: string; tracks: OriginalAudio[]; reviewedFailure?: { id: string; runId: number } } | null = null;
  let originalAudioId = "";
  let instrumentalId = "";
  let player: HTMLAudioElement | null = null, sampleUrl = "", sampleText = "";
  let inspection: { id: number; command: LocalInspection } | null = null;
  let lastInspectionId = 0;
  let sampleTiming: Omit<TimedSample, "wav" | "segmentText"> | null = null;
  let focusControl: "dub-play-sample" | "dub-review-audio" | "dub-original-audio" | null = null;
  let observed = "";

  const voices = () => status?.voices.filter(voice => voice.enabled && voice.language.split("-")[0] === hooks.draft()?.pair.split("-")[1]) ?? [];
  const videos = () => hooks.snapshot().library.filter(item => item.kind === "video" && !item.missing);
  const videoChoice = () => videos().find(item => item.id === (videoId || hooks.draft()?.sourceId))?.id ?? "";
  const reviewedTracks = () => audioReview?.videoId === videoChoice() ? audioReview.tracks : undefined;
  const mixAudio = () => reviewedTracks()?.find(track => track.id === originalAudioId);

  function instrumentals() {
    const video = videoChoice();
    if (!video) return [];
    const { jobs, library } = hooks.snapshot();
    const sets = new Map(jobs.filter(job => job.source.kind === "stems"
      && job.source.selection.libraryId === video && job.state === "completed").map(job => [job.id, job.outputs]));
    return library.filter(item => {
      const stem = item.details?.stems;
      return !item.missing && item.kind === "audio" && item.parentId === video
        && stem?.role === "Instrumental" && sets.get(stem.setId)?.includes(item.path);
    });
  }

  const instrumentalChoice = () => instrumentals().find(item => item.id === instrumentalId);

  function selection(): DubSelection | null {
    const draft = hooks.draft();
    const voice = voices().find(value => value.id === voiceId) ?? voices()[0];
    return draft && voice && status?.enabled && status.available ? { draftId: draft.id, revision: draft.revision, settings: { voiceId: voice.id, rate, volume } } : null;
  }

  function matchingVoices() {
    const choice = selection();
    if (!choice) return [];
    return hooks.snapshot().jobs.filter(job => {
      if (job.source.kind !== "dubVoice") return false;
      const { draftId, revision, settings } = job.source.selection;
      return draftId === choice.draftId && revision === choice.revision && settings.voiceId === choice.settings.voiceId && settings.rate === rate && settings.volume === volume;
    }).sort((left, right) => right.createdAt - left.createdAt);
  }

  function completedVoice() {
    const { library } = hooks.snapshot();
    return matchingVoices().find(job => publishedTranslationFile(job, library));
  }

  function videoJob() {
    const wav = completedVoice();
    const track = mode === "mix" ? mixAudio() : undefined;
    const instrumental = mode === "instrumental" ? instrumentalChoice() : undefined;
    const first = reviewedTracks()?.[0];
    return hooks.snapshot().jobs.filter(job => {
      if (job.source.kind !== "dubVideo") return false;
      const options = job.source.options;
      return options.voiceJobId === wav?.id && options.videoId === videoChoice() && options.mode === mode
        && options.instrumentalId === instrumental?.id
        && (options.originalAudioId === track?.id || !options.originalAudioId && track?.id === first?.id
          && (job.state === "completed" || pending(job) && job.state !== "paused"));
    }).sort((left, right) => right.createdAt - left.createdAt)[0];
  }

  function reviewedFailedTrack(job: Job | undefined) {
    const reviewed = audioReview?.reviewedFailure;
    return job?.error?.code === "dubbing_audio_changed" && reviewed?.id === job.id && reviewed.runId === job.runId;
  }

  function copyCorrection(job: Job | undefined) {
    const code = job?.state === "error" ? job.error?.code : null;
    switch (code) {
      case "dubbing_no_original":
        return { message: t("Este vídeo carece de audio original.", "This video has no original audio."),
          button: action("dub-voice-only", t("Usar solo voz traducida", "Use translated voice only"), "audio", "secondary") };
      case "dubbing_audio_changed":
        return reviewedFailedTrack(job) ? null : {
          message: t("La pista elegida cambió. Revisa el audio del vídeo.", "The selected track changed. Review the video's audio."),
          button: action("dub-review-audio", t("Revisar pistas del vídeo", "Review video tracks"), "list", "secondary", 'id="dub-review-audio"') };
      case "dubbing_instrumental_changed":
        return { message: t("El vídeo o el instrumental cambiaron. Exporta un nuevo instrumental para este vídeo.", "The video or instrumental changed. Export a fresh instrumental for this video."),
          button: action("tool-module", t("Abrir Separar pistas", "Open Separate stems"), "arrow", "secondary", 'data-id="stems"') };
      case "dubbing_duration":
        return { message: t("El WAV dura más que el vídeo elegido.", "The WAV is longer than the selected video."),
          button: action("dub-focus-video", t("Elegir otro vídeo", "Choose another video"), "video", "secondary") };
      default:
        return null;
    }
  }

  function timingIssues(job = matchingVoices()[0]): number[] {
    const error = job?.state === "error" ? job.error : null;
    if (error?.code !== "dubbing_timing" || !/^DUB_TIMING \d+(, \d+)*$/.test(error.technical)) return [];
    const count = hooks.draft()?.count ?? 0;
    const indices = error.technical.slice(11).split(", ").map(value => Number(value) - 1);
    return [...new Set(indices.filter(index => Number.isSafeInteger(index) && index >= 0 && index < count))];
  }

  function timingReview(issues: number[]): string {
    const heading = issues.length === 1 ? t("1 segmento no cabe", "1 cue does not fit")
      : t(`${issues.length} segmentos no caben`, `${issues.length} cues do not fit`);
    return `<section class="dub-result dub-timing" aria-labelledby="dub-timing-title">
      <div class="dub-timing-head"><h3 id="dub-timing-title">${heading}</h3><span class="field-note">WAV</span></div>
      <p class="field-note">${t("Comprueba la duración de la voz o acorta el texto del segmento.", "Check the speech duration or shorten the cue text.")}</p>
      <ol>${issues.map(index => `<li>
        <strong>${t("Segmento", "Cue")} ${index + 1}</strong>
        <time id="dub-time-${index}">${h(hooks.cueTiming(index))}</time>
        <div class="button-group">
          ${action("dub-sample-cue", t("Ir a la muestra", "Go to sample"), "play", "secondary",
            `data-index="${index}" aria-label="${t(`Ir a la muestra del segmento ${index + 1}`, `Go to sample for cue ${index + 1}`)}" aria-describedby="dub-time-${index}" ${operation || hooks.hasEdits() ? "disabled" : ""}`)}
          ${action("dub-edit-cue", t("Editar texto", "Edit text"), "document", "quiet",
            `data-index="${index}" aria-label="${t(`Editar segmento ${index + 1}`, `Edit cue ${index + 1}`)}" aria-describedby="dub-time-${index}" ${operation ? "disabled" : ""}`)}
        </div>
      </li>`).join("")}</ol>
    </section>`;
  }

  function stopSample() {
    focusControl = null;
    player?.pause(); player?.remove(); player = null;
    if (sampleUrl) URL.revokeObjectURL(sampleUrl);
    sampleUrl = ""; sampleText = ""; sampleTiming = null;
    if (inspection) {
      const { id } = inspection;
      inspection = null;
      operation = null;
      void hooks.command("cancel_voice_request", { requestId: id }).catch(() => {});
    }
  }

  async function inspectLocal<T>(command: LocalInspection, args: Record<string, unknown>, apply: (result: T) => void) {
    lastInspectionId = Math.max(Date.now() * 1000 + 917, lastInspectionId + 1000);
    const request = { command, id: lastInspectionId };
    inspection = request;
    hooks.render();
    try {
      const result = await hooks.command<T>(command, { ...args, requestId: request.id });
      if (inspection === request) apply(result);
    } catch (cause) {
      if (inspection === request) throw cause;
    } finally {
      if (inspection === request) inspection = null;
    }
  }

  function sampleResult(): string {
    if (!sampleTiming) return "";
    const { fit, speechSeconds, availableSeconds, duration, truncated } = sampleTiming;
    const seconds = new Intl.NumberFormat(hooks.snapshot().settings.language, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const label = fit === "tooLong" ? t("Supera el tiempo disponible", "Exceeds the available time")
      : fit === "needsAcceleration" ? t("Muestra con voz acelerada", "Preview with faster speech")
        : t("Cabe en el intervalo", "Fits the cue");
    const adjusted = fit === "needsAcceleration" && !truncated;
    const scale = Math.max(speechSeconds, availableSeconds, adjusted ? duration : 0, 0.01);
    const timingRow = (name: string, value: number, kind: string) => {
      const width = Math.max(0, Math.min(100, 100 * value / scale));
      return `<div class="dub-duration-row" data-duration-kind="${kind}">
        <dt>${name}</dt><dd><span class="dub-duration-track" aria-hidden="true"><i style="width:${width.toFixed(2)}%"></i></span>
        <span class="dub-duration-value">${seconds.format(value)} s</span></dd></div>`;
    };
    return `<div class="dub-sample-feedback"><div data-fit="${fit}">
      <strong role="status">${label}</strong>
      <dl class="dub-duration">
        ${timingRow(t("Intervalo disponible", "Available interval"), availableSeconds, "interval")}
        ${timingRow(t("Voz original", "Original speech"), speechSeconds, "original")}
        ${adjusted ? timingRow(t("Voz ajustada", "Adjusted speech"), duration, "adjusted") : ""}
      </dl>
      ${truncated ? `<small>${t("La escucha incluye los primeros 12 segundos.", "The preview plays the first 12 seconds.")}</small>` : ""}
      </div>${fit === "tooLong" ? action("dub-edit-sample", t("Editar este segmento", "Edit this cue"), "document", "quiet") : ""}</div>`;
  }

  function resetDraft() {
    stopSample();
    videoId = "";
    audioReview = null;
    originalAudioId = "";
    instrumentalId = "";
    sampleCue = 0;
    error = "";
  }

  function selectSampleCue(index: number) {
    stopSample();
    sampleCue = index;
    focusControl = "dub-play-sample";
  }

  function bind() {
    const slot = document.getElementById("dub-sample-slot");
    if (slot && player && player.parentElement !== slot) slot.append(player);
    if (focusControl) requestAnimationFrame(() => {
      const control = focusControl && document.querySelector<HTMLElement>(`#${focusControl}:enabled`);
      if (!control) return;
      focusControl = null;
      control.focus();
    });
  }

  function originalAudioControls(showReview: boolean) {
    const tracks = reviewedTracks();
    const refresh = showReview ? action("dub-review-audio", tracks ? t("Volver a revisar", "Review again") : t("Revisar pistas", "Review tracks"), "list", "quiet", 'id="dub-review-audio"') : "";
    if (!tracks?.length) return `<div class="dub-mix-tracks">${refresh}<p class="field-note" role="status">${tracks
      ? t("Este vídeo no tiene pistas de audio.", "This video has no audio tracks.")
      : t("Revisa el vídeo para elegir el audio que se mezclará con la voz.", "Review the video to choose the audio to mix with the voice.")}</p></div>`;
    const labels = tracks.map((track, index) => [t(`Pista ${index + 1}`, `Track ${index + 1}`), track.title, track.language, track.codec?.toUpperCase()].filter(Boolean).join(" · "));
    return `<div class="dub-mix-tracks">
      <div class="dub-track-field"><label for="dub-original-audio">${t("Pista original", "Original track")}</label>
        <select id="dub-original-audio" title="${h(labels[tracks.findIndex(track => track.id === originalAudioId)] ?? "")}">
          ${tracks.length > 1 ? option("", t("Elige una pista de audio", "Choose an audio track"), originalAudioId) : ""}
          ${tracks.map((track, index) => option(track.id, labels[index], originalAudioId)).join("")}
        </select></div>${refresh}
    </div>`;
  }

  function instrumentalControls() {
    const tracks = instrumentals();
    const selected = tracks.find(item => item.id === instrumentalId);
    return `<div class="dub-mix-tracks">
      ${tracks.length ? `<div class="dub-track-field"><label for="dub-instrumental">${t("Instrumental de Biblioteca", "Library instrumental")}</label>
        <select id="dub-instrumental">
          ${option("", t("Elige una exportación instrumental", "Choose an instrumental export"), selected?.id ?? "")}
          ${tracks.map(item => option(item.id, item.name, selected?.id ?? "")).join("")}
        </select></div>
        ${selected ? action("play-media", t("Escuchar instrumental", "Play instrumental"), "play", "quiet", `data-id="${h(selected.id)}"`) : ""}
        <p class="field-note dub-instrumental-note">${t("Fondo al 20 % desde Separar pistas. La separación puede dejar restos de voz o artefactos.", "Background at 20% from Separate stems. Separation may leave vocal bleed or artifacts.")}</p>`
      : `<p class="field-note">${t("Exporta el instrumental de este vídeo desde Separar pistas.", "Export the instrumental for this video in Separate stems.")}</p>
        ${action("tool-module", t("Abrir Separar pistas", "Open Separate stems"), "arrow", "quiet", 'data-id="stems"')}`}
    </div>`;
  }

  function render() {
    const draft = hooks.draft();
    if (!draft) return "";
    const choice = selection();
    const job = matchingVoices()[0];
    const wav = completedVoice();
    const mux = videoJob();
    const correction = copyCorrection(mux);
    const { library } = hooks.snapshot();
    const audio = publishedTranslationFile(wav, library);
    const video = publishedTranslationFile(mux, library);
    const issues = timingIssues(job);
    const busy = operation !== null;
    const disabled = busy || hooks.hasEdits();
    const paused = job?.state === "paused";
    const voiceInProgress = !audio && job && pending(job);
    const cue = Math.min(sampleCue, draft.count - 1);
    const original = hooks.originalCue(cue);
    const progressLabel = inspection?.command === "dub_sample" ? t("Preparando muestra de voz…", "Preparing voice sample…")
      : inspection ? t("Revisando pistas del vídeo…", "Checking video tracks…")
        : t("Preparando operación local…", "Preparing local operation…");
    return `<section class="dub-expanded" aria-label="${t("Preparar la voz y el vídeo", "Prepare voice and video")}">
      ${!status ? `<p class="field-note" role="status">${busy ? t("Buscando voces locales…", "Finding local voices…") : t("Actualiza la lista de voces instaladas.", "Refresh installed voices.")}</p>` : !status.enabled || !status.available ? `<p class="field-note">${t("Activa Voz local en Ajustes y comprueba las voces de Windows.", "Enable Local voice in Settings and check Windows voices.")}</p>` : !choice ? `<p class="field-note">${t("Windows no tiene una voz local instalada para el idioma de destino.", "Windows has no installed local voice for the target language.")}</p>` : ""}
      ${!choice ? `<div class="button-group">${action("dub-settings", t("Ver componentes", "View components"), "settings", "secondary")}${action("dub-refresh", t("Actualizar voces", "Refresh voices"), "retry", "quiet", busy ? "disabled" : "")}</div>` : `
      <fieldset id="dub-controls" class="translation-fields" ${disabled ? "disabled" : ""}><legend>${t("1. Voz y muestra", "1. Voice and sample")}</legend>
        <label for="dub-voice">${t("Voz instalada", "Installed voice")}<select id="dub-voice">${voices().map(voice => option(voice.id, voice.name, choice.settings.voiceId)).join("")}</select></label>
        <label for="dub-rate">${t("Ritmo de voz", "Voice rate")}<select id="dub-rate">${[-3,-2,-1,0,1,2,3].map(value => option(String(value), value > 0 ? `+${value}` : String(value), String(rate))).join("")}</select></label>
        <label for="dub-volume">${t("Volumen (%)", "Volume (%)")}<input id="dub-volume" type="number" min="1" max="100" value="${volume}"></label>
        <label for="dub-cue">${t("Segmento de muestra", "Sample cue")}<input id="dub-cue" type="number" min="1" max="${draft.count}" value="${cue + 1}"></label>
        ${action("dub-sample", t("Escuchar muestra", "Play sample"), "play", "secondary", `id="dub-play-sample"`)}
      </fieldset>
      ${cue >= 0 ? `<div class="dub-sample"${sampleText ? "" : ' data-preview="true"'}>
        <div class="dub-sample-cue"><div class="dub-sample-context"><time>${h(hooks.cueTiming(cue))}</time>
          ${original?.videoId ? action("dub-review-original", t("Ver original en vídeo", "View original video"), "play", "quiet",
            `id="dub-review-original" data-index="${cue}" ${busy ? "disabled" : ""}`) : ""}</div>
          <div class="translation-columns">
            <div><small>${t("Original", "Original")}</small><p>${h(original?.text ?? "")}</p></div>
            <div><small>${t("Texto de la voz", "Voice text")}</small><p>${h(sampleText || hooks.cueText(cue))}</p></div>
          </div></div>
        ${sampleText ? `<div id="dub-sample-slot"></div>${sampleResult()}` : ""}</div>` : ""}
      ${job && job.id !== wav?.id ? issues.length ? timingReview(issues)
        : `<div class="dub-result" role="status"><span>${stateLabel(job.state, t)} · WAV</span>${job.error ? `<p>${h(job.error.message)}</p>` : ""}</div>` : ""}
      <div class="asset-destination dub-export"><span>${t("Destino", "Destination")}<span class="path field-note">${h(voiceInProgress ? job.folder : hooks.snapshot().settings.folder)}</span></span>${voiceInProgress ? "" : action("choose-folder", t("Cambiar carpeta", "Change folder"), "folder", "quiet", busy ? "disabled" : "")}
        ${audio ? "" : action("dub-queue-voice", paused ? t("Reanudar WAV", "Resume WAV") : t("Generar WAV sincronizado", "Generate synchronized WAV"), paused ? "retry" : "audio", "primary", `id="dub-queue-voice" ${disabled || pending(job) && !paused ? "disabled" : ""}`)}</div>
      ${audio ? translationOutput(audio, t("Voz sincronizada · WAV", "Synchronized voice · WAV"), t, t("Escuchar WAV", "Play WAV")) : ""}
      ${wav ? `<fieldset id="dub-video-controls" class="translation-fields" ${disabled ? "disabled" : ""}><legend>${t("2. Copia de vídeo", "2. Video copy")}</legend>
        <label for="dub-video">${t("Vídeo de Biblioteca", "Library video")}<select id="dub-video">${option("", t("Selecciona el vídeo correspondiente", "Select the matching video"), videoChoice())}${videos().map(item => option(item.id, item.name, videoChoice())).join("")}</select></label>
        <label for="dub-mode">${t("Audio en la copia MKV", "Audio in the MKV copy")}<select id="dub-mode">${option("alternate", t("Pista alternativa", "Alternate track"), mode)}${option("replace", t("Solo voz traducida", "Translated voice only"), mode)}${option("mix", t("Voz + original al 20 %", "Voice + original at 20%"), mode)}${option("instrumental", t("Voz + instrumental", "Voice + instrumental"), mode)}</select></label>
        ${mode === "mix" && videoChoice() ? originalAudioControls(!correction || mux?.error?.code !== "dubbing_audio_changed") : ""}
        ${mode === "instrumental" && videoChoice() ? instrumentalControls() : ""}
        ${correction ? `<section class="dub-result dub-copy-recovery" aria-labelledby="dub-copy-recovery-title">
          <div role="status"><h3 id="dub-copy-recovery-title">${t("La copia necesita un cambio", "Change the copy settings")}</h3>
            <p>${h(correction.message)}</p><p class="field-note">${t("El WAV sincronizado sigue disponible.", "The synchronized WAV is still available.")}</p></div>
          ${correction.button}</section>`
        : action("dub-queue-video", mux?.state === "error" || mux?.state === "cancelled" || mux?.state === "paused" ? t("Reintentar copia", "Retry copy") : t("Crear copia de vídeo", "Create video copy"), "video", "secondary", `id="dub-copy" ${!videoChoice() || mode === "mix" && !mixAudio() || mode === "instrumental" && !instrumentalChoice() || pending(mux) && mux?.state !== "paused" ? "disabled" : ""}`)}
      </fieldset>${video ? translationOutput(video, mode === "instrumental" ? t("Copia con instrumental · MKV", "Copy with instrumental · MKV") : t("Copia de vídeo · MKV", "Video copy · MKV"), t, t("Reproducir copia", "Play copy")) : mux && !correction ? `<p class="field-note" role="status">${stateLabel(mux.state, t)} · MKV ${mux.error ? `· ${h(reviewedFailedTrack(mux) ? t("La pista revisada está disponible para reintentar la copia.", "The reviewed track is available for a retry.") : mux.error.message)}` : ""}</p>` : ""}` : ""}`}
      ${busy ? `<div class="button-group"><p class="field-note" role="status">${progressLabel}</p>
        ${inspection ? action("dub-cancel", t("Cancelar", "Cancel"), "close", "quiet") : ""}</div>` : ""}
      ${error ? `<p class="asset-error" role="alert">${h(error)}</p>` : ""}
      <p class="field-note">${t("El WAV respeta las pausas y avisa si una frase no cabe.", "The WAV preserves pauses and flags speech that does not fit.")}${mode === "mix" ? " " + t("La mezcla conserva el diálogo presente en la pista original.", "The mix keeps any dialogue in the original track.") : ""}</p>
    </section>`;
  }

  async function run(task: () => Promise<void>) {
    if (operation) return;
    const current = Symbol();
    operation = current;
    error = "";
    hooks.render();
    try { await task(); }
    catch (cause) { if (operation === current && !isCancelled(cause)) error = String(cause).slice(0, 600); }
    finally {
      if (operation === current) {
        operation = null;
        hooks.render();
      }
    }
  }

  async function load() {
    await run(async () => { status = await hooks.command<VoiceStatus>("voice_status"); });
  }

  async function click(actionName: string, button: HTMLElement): Promise<boolean> {
    if (actionName === "dub-refresh") {
      await load();
      requestAnimationFrame(() => document.getElementById("dub-voice")?.focus());
      return true;
    }
    if (actionName === "dub-settings") { hooks.components("voice"); return true; }
    if (actionName === "dub-cancel") {
      const command = inspection?.command;
      stopSample();
      if (command) focusControl = command === "dub_sample" ? "dub-play-sample" : "dub-review-audio";
      hooks.render();
      return true;
    }
    if (actionName === "dub-voice-only") {
      mode = "replace";
      stopSample();
      hooks.render();
      document.getElementById("dub-copy")?.focus();
      return true;
    }
    if (actionName === "dub-focus-video") {
      document.getElementById("dub-video")?.focus();
      return true;
    }
    if (actionName === "dub-edit-cue") {
      const index = Number(button.dataset.index);
      if (!operation && timingIssues().includes(index)) await hooks.focusCue(index);
      return true;
    }
    if (actionName === "dub-sample-cue") {
      const index = Number(button.dataset.index);
      if (!operation && !hooks.hasEdits() && timingIssues().includes(index)) {
        selectSampleCue(index);
        hooks.render();
      }
      return true;
    }
    if (actionName === "dub-edit-sample") {
      if (!operation && sampleTiming?.fit === "tooLong") await hooks.focusCue(sampleCue);
      return true;
    }
    if (actionName === "dub-review-original") {
      if (!operation && hooks.reviewOriginal(Number(button.dataset.index), button.id)) player?.pause();
      return true;
    }
    if (actionName === "dub-review-audio") {
      const videoId = videoChoice();
      if (!videoId || mode !== "mix" || operation || hooks.hasEdits()) return true;
      const previousId = originalAudioId;
      const previousJob = videoJob();
      await run(async () => {
        audioReview = null;
        originalAudioId = "";
        focusControl = "dub-review-audio";
        await inspectLocal<OriginalAudio[]>("inspect_dub_video_audio", { videoId }, tracks => {
          if (videoChoice() !== videoId) return;
          audioReview = { videoId, tracks };
          originalAudioId = tracks.some(track => track.id === previousId) ? previousId : tracks.length === 1 ? tracks[0].id : "";
          if (originalAudioId === previousId && previousJob?.error?.code === "dubbing_audio_changed") {
            audioReview.reviewedFailure = { id: previousJob.id, runId: previousJob.runId };
          }
          focusControl = tracks.length ? "dub-original-audio" : "dub-review-audio";
        });
      });
      return true;
    }
    if (actionName !== "dub-sample" && actionName !== "dub-queue-voice" && actionName !== "dub-queue-video") return false;
    const choice = selection(), draft = hooks.draft();
    if (!choice || !draft || hooks.hasEdits() || operation) return true;
    await run(async () => {
      if (actionName === "dub-sample") {
        stopSample();
        await inspectLocal<TimedSample>("dub_sample", { selection: choice, index: Math.min(sampleCue, draft.count - 1) }, sample => {
          sampleUrl = URL.createObjectURL(audioBlob(sample.wav)); sampleText = sample.segmentText;
          const { fit, speechSeconds, availableSeconds, duration, truncated } = sample;
          sampleTiming = { fit, speechSeconds, availableSeconds, duration, truncated };
          const samplePlayer = document.createElement("audio");
          samplePlayer.controls = true;
          samplePlayer.src = sampleUrl;
          samplePlayer.setAttribute("aria-label", t("Muestra de la voz traducida", "Translated voice sample"));
          player = samplePlayer;
          hooks.render();
          requestAnimationFrame(() => { if (player === samplePlayer) void samplePlayer.play().catch(() => {}); });
        });
      } else if (actionName === "dub-queue-voice") {
        const previous = matchingVoices()[0];
        if (completedVoice() || pending(previous) && previous?.state !== "paused") return;
        if (previous?.state === "paused") {
          await hooks.command("job_action", { ids: [previous.id], action: "retry" });
        } else {
          await hooks.command("queue_dub_voice", { selection: choice, clientRequest: crypto.randomUUID() });
        }
        await hooks.refresh();
      } else {
        const voiceJobId = completedVoice()?.id;
        const videoId = videoChoice(), previous = videoJob();
        const track = mode === "mix" ? mixAudio() : undefined;
        const instrumental = mode === "instrumental" ? instrumentalChoice() : undefined;
        if (!voiceJobId || !videoId || mode === "mix" && !track || mode === "instrumental" && !instrumental || copyCorrection(previous)) return;
        if (previous && ["error", "cancelled", "paused"].includes(previous.state)) {
          await hooks.command("job_action", { ids: [previous.id], action: "retry" });
        } else {
          const options: DubVideoOptions = { voiceJobId, videoId, mode, ...(track ? { originalAudioId: track.id } : {}),
            ...(instrumental ? { instrumentalId: instrumental.id } : {}) };
          await hooks.command("queue_dub_video", { options, clientRequest: crypto.randomUUID() });
        }
        await hooks.refresh();
      }
    });
    return true;
  }

  function change(target: HTMLElement) {
    if (!(target instanceof HTMLSelectElement || target instanceof HTMLInputElement)) return false;
    switch (target.id) {
      case "dub-voice": voiceId = target.value; break;
      case "dub-rate": rate = Number(target.value); break;
      case "dub-volume": volume = Math.round(Math.max(1, Math.min(100, Number(target.value) || 100))); break;
      case "dub-cue": sampleCue = Math.max(0, Math.min((hooks.draft()?.count ?? 1) - 1, Math.floor(Number(target.value) || 1) - 1)); break;
      case "dub-video":
        videoId = target.value;
        audioReview = null;
        originalAudioId = "";
        instrumentalId = "";
        break;
      case "dub-mode": if (target.value === "replace" || target.value === "mix" || target.value === "alternate" || target.value === "instrumental") mode = target.value; break;
      case "dub-original-audio": originalAudioId = target.value; break;
      case "dub-instrumental": instrumentalId = target.value; break;
      default: return false;
    }
    stopSample(); hooks.render();
    requestAnimationFrame(() => document.getElementById(target.id)?.focus());
    return true;
  }

  function observe(job: Job) {
    if (job.source.kind !== "dubVoice" && job.source.kind !== "dubVideo") return;
    const change = `${job.id}:${job.state}`;
    if (change !== observed && (matchingVoices()[0]?.id === job.id || videoJob()?.id === job.id)) { observed = change; hooks.render(); }
  }

  return { bind, change, click, load, observe, render, resetDraft, selectSampleCue, stopSample, timingIssues };
}
