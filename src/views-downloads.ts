import { bytesLabel,durationLabel } from "./presentation";
import { activeStates, cancellableStates, escapeHtml as h, type Copy, type DownloadView, type Job, type Snapshot } from "./contracts";
import { action, icon, shelfIllustration, stateLabel } from "./views-common";
import { isPlayable } from "./playback-preferences";
import { toolName } from "./views-tools";
import {priorityLabel,scheduleLabel} from './scheduling-types';
import { nextImageAction, publishedImageOutput } from "./image-exports";

function sourceLabel(job:Job,t:Copy):string{switch(job.source.kind){case 'voice':case 'dubVoice':case 'dubVideo':return t('Voz local','Local voice');case 'capture':return t('Captura local','Local capture');case 'background':case 'upscale':case 'sticker':case 'imageAssets':case 'fileAnalysis':case 'fileRename':case 'fileUndo':case 'portableExport':case 'portableImport':return t('Archivos locales','Local files');case 'webArchive':return t('Archivo web','Web archive');case 'documentEdit':return t('PDF local','Local PDF');case 'ocr':case 'ocrText':return t('OCR local','Local OCR');case 'publicFile':return new URL(job.source.selection.sourceUrl).hostname;case 'cloudFile':return job.source.selection.provider;case 'personalFile':return t('Servidor personal','Personal server');case 'attribution':return 'Wikimedia Commons';case 'advancedFile':case 'providerExport':case 'download':case 'live':return new URL(job.source.url).hostname;case 'stems':case 'audioTagsCopy':return t('Audio local','Local audio');case 'audioPreview':case 'palette':case 'captionEdit':case 'captionTranslation':case 'captionTranslationExport':case 'mediaEdit':case 'transform':return t('Archivo local','Local file');case 'telegram':return 'Telegram';case 'torrent':return 'BitTorrent';case 'document':return 'PDF';case 'galleryExport':return t('Galería local','Local gallery');}}
function profileLabel(job:Job,t:Copy):string{switch(job.source.kind){case 'voice':return t('Narración WAV','WAV narration');case 'dubVoice':return t('Voz sincronizada WAV','Synchronized WAV voice');case 'dubVideo':return t('Copia con doblaje MKV','MKV dubbed copy');case 'capture':return t('Finalizar captura','Finalize capture');case 'imageAssets':return job.source.options.kind;case 'background':return `${t('Eliminar fondo','Remove background')} · ${job.source.selection.options.format.toUpperCase()}`;case 'upscale':return `${t('Ampliar','Upscale')} ×${job.source.selection.options.scale}`;case 'sticker':return job.source.selection.options.profile.startsWith('telegram')?'Telegram · Sticker':'WhatsApp · Sticker';case 'fileAnalysis':return t('Comparación de archivos','File comparison');case 'fileRename':return t('Renombrar','Rename');case 'fileUndo':return t('Deshacer renombrado','Undo rename');case 'portableExport':return t('Exportar ZIP','Export ZIP');case 'portableImport':return t('Importar colección','Import collection');case 'webArchive':return job.source.format.toUpperCase();case 'documentEdit':return job.source.options.kind;case 'ocr':return job.source.options.output;case 'ocrText':return t('Texto corregido','Corrected text');case 'publicFile':return job.source.selection.filename;case 'personalFile':return job.source.selection.path.at(-1)??t('Copia local','Local copy');case 'cloudFile':return job.source.selection.exportMime??t('Archivo original','Original file');case 'attribution':return t('Ficha de atribución','Attribution record');case 'advancedFile':return 'HTTP';case 'palette':return t('Paleta','Palette');case 'stems':return t('Separar pistas · FLAC','Separate stems · FLAC');case 'audioTagsCopy':return t('Copia con etiquetas','Tagged copy');case 'audioPreview':return t('Escucha previa · 20 s','Audio preview · 20 s');case 'captionEdit':return t('Editar subtítulos','Edit subtitles');case 'captionTranslation':return t('Traducir subtítulos','Translate subtitles');case 'captionTranslationExport':return t('Exportar traducción','Export translation');case 'mediaEdit':return job.source.options.kind;case 'providerExport':return job.source.operation;case 'download':return job.source.format;case 'transform':return toolName(job.source.options.kind,t);case 'live':return t('Grabación limitada','Limited recording');case 'telegram':return job.source.attachment.kind;case 'torrent':return 'BitTorrent';case 'document':return job.source.options.operation;case 'galleryExport':return t('Galería local','Local gallery');}}
function jobErrorLabel(job: Job, t: Copy): string {
  switch (job.error?.code) {
    case "disk_full": return t("Falta espacio en la carpeta de descargas. Libera espacio y vuelve a intentarlo.", "There is not enough free space in the download folder. Free up space and retry.");
    case "conversion_stalled": return t("La conversión local dejó de responder. Reintenta o revisa el perfil de descarga.", "Local conversion stopped reporting progress. Retry or review the download profile.");
    case "permission": return t("La carpeta de destino no permite escribir. Revisa sus permisos o elige otra carpeta.", "The destination folder is not writable. Check its permissions or choose another folder.");
    case "public_file_changed": return t("El archivo publicado cambió o ya no está disponible. Revisa el origen.", "The published file changed or is no longer available. Review the source.");
    case "published_size_mismatch": return t("El tamaño recibido difiere del publicado. El archivo no se guardó en Biblioteca.", "The received size differs from the published size. The file was not saved to Library.");
    case "partial_operation": return t("El renombrado quedó parcial. Revisa su historial para continuar o deshacer.", "The rename is partial. Review its history to resume or undo.");
    case "mounted_interrupted":
    case "webdav_interrupted": {
      const kept = job.progress?.downloaded;
      if (job.error.code === "mounted_interrupted") {
        return kept ? t(`Reconecta la carpeta · ${bytesLabel(kept)} guardados`, `Reconnect the folder · ${bytesLabel(kept)} saved`)
          : t("Reconecta la carpeta en Windows y vuelve a intentar la copia.", "Reconnect the folder in Windows and retry the copy.");
      }
      return kept ? t(`Copia interrumpida · ${bytesLabel(kept)} guardados`, `Copy interrupted · ${bytesLabel(kept)} saved`)
        : t("Copia interrumpida. No hay un parcial reanudable.", "Copy interrupted. No resumable partial was found.");
    }
    case "mounted_changed":
    case "webdav_changed": return t("El archivo cambió en el servidor. Revisa la versión actual para guardarla.", "The file changed on the server. Review the current version before saving it.");
    case "webdav_range": return t("El servidor devolvió un tramo incompatible. Reintenta para copiar desde el principio.", "The server returned an incompatible byte range. Retry to copy from the beginning.");
    case "sftp_disconnected": return t("La conexión SFTP se cortó. Reintenta para copiar desde el principio.", "The SFTP connection closed. Retry to copy from the beginning.");
    case "sftp_changed": return t("El archivo SFTP cambió o no se pudo verificar. Revisa la versión disponible.", "The SFTP file changed or could not be verified. Review the available version.");
    default: return job.error?.message ?? "";
  }
}
function interruptedCopy(job: Job): boolean {
  return job.state === "error" && job.source.kind === "personalFile"
    && (job.error?.code === "webdav_interrupted" || job.error?.code === "mounted_interrupted");
}
export function needsPersonalCopyReview(job: Job): job is Job & { source: Extract<Job["source"], { kind: "personalFile" }> } {
  const code = job.error?.code;
  return job.state === "error" && job.source.kind === "personalFile"
    && (code === "mounted_changed" || code === "webdav_changed" || code === "sftp_changed");
}
export function needsPublicFileReview(job: Job): job is Job & { source: Extract<Job["source"], { kind: "publicFile" }> } {
  return job.state === "error" && job.source.kind === "publicFile" && job.error?.code === "public_file_changed";
}
export function canRetryFailedJob(job: Job): boolean {
  return (job.state === "error" || job.state === "cancelled") && !needsPersonalCopyReview(job) && !needsPublicFileReview(job);
}
function savedPersonalBytes(job: Job): number {
  return job.state === "paused" && job.source.kind === "personalFile" ? job.progress?.downloaded ?? 0 : 0;
}
function savedDirectBytes(job: Job): number {
  return (job.state === "error" || job.state === "paused") && job.progress?.phase === "direct-partial"
    ? job.progress.downloaded ?? 0 : 0;
}
function personalCopyWithoutPartial(job: Job): boolean {
  return job.state === "paused" && job.source.kind === "personalFile" && job.runId > 0 && savedPersonalBytes(job) === 0;
}
function postprocessLabel(phase: string | undefined, t: Copy): string {
  switch (phase) {
    case "merging": return t("Uniendo pistas", "Merging tracks");
    case "extracting-audio": return t("Extrayendo audio", "Extracting audio");
    case "remuxing": return t("Cambiando contenedor", "Changing container");
    default: return "";
  }
}
function activityLabel(job:Job,t:Copy):string{
  if (job.state === "processing" && job.progress?.phase === "waiting-for-processing") return t("En espera de procesamiento", "Waiting to process");
  if (job.state === "processing" && job.progress?.phase === "converting") return t("Convirtiendo", "Converting");
  if (job.state === "processing") {
    const operation = postprocessLabel(job.progress?.phase, t);
    if (operation) return operation;
  }
  if (interruptedCopy(job)) return t("Interrumpida", "Interrupted");
  if (job.state === "paused" && job.source.kind === "personalFile") return t("En pausa", "Paused");
  return job.source.kind==='live'&&job.state==='downloading'?t('Grabando','Recording'):job.progress?.phase==='seeding'?t('Compartiendo','Seeding'):stateLabel(job.state,t);
}

function jobProgress(job: Job, t: Copy) {
  const reported = job.progress?.percent;
  const percent = typeof reported === "number" && reported >= 0 && reported <= 100 ? reported : null;
  if (job.state === "downloading") return { percent, label: job.title };
  if (job.state !== "processing") return null;
  if (job.progress?.phase === "converting") return { percent, label: t("Conversión · ", "Conversion · ") + job.title };
  const operation = postprocessLabel(job.progress?.phase, t);
  if (operation) return { percent: null, label: operation + " · " + job.title };
  if (job.progress?.phase === "processing" && percent !== null) {
    return { percent, label: t("Procesamiento · ", "Processing · ") + job.title };
  }
  return null;
}

function progressRail({ percent, label }: NonNullable<ReturnType<typeof jobProgress>>): string {
  return `<div class="progress-rail ${percent === null ? "indeterminate" : ""}" role="progressbar" aria-label="${h(label)}" aria-valuemin="0" aria-valuemax="100" ${percent !== null ? `aria-valuenow="${percent.toFixed(1)}"` : ""}><span style="width:${percent ?? 35}%"></span></div>`;
}
function jobActions(job: Job, t: Copy): string {
  const id = `data-id="${h(job.id)}"`;
  const interruptedPartial = interruptedCopy(job) && (job.progress?.downloaded ?? 0) > 0;
  const stamp = job.source.kind === "personalFile" ? job.source.selection.stamp : null;
  const tag = stamp?.etag ?? "";
  const canPauseCopy = (stamp?.size ?? 0) > 0 && (/^nas-[\da-f]{64}$/.test(tag)
    || tag.length <= 512 && (stamp?.size ?? 0) <= 128 * 1024 ** 3 && /^"[\x21\x23-\x7e]*"$/.test(tag));
  const retry = (job.state === "paused" && !personalCopyWithoutPartial(job)) || interruptedPartial ? t("Reanudar", "Resume") : t("Reintentar", "Retry");
  const discard = t("Descartar parcial", "Discard partial");
  const hasPartial = interruptedPartial || savedPersonalBytes(job) > 0;
  const cancel = hasPartial ? discard : t("Cancelar", "Cancel");
  const canPauseTransfer = job.source.kind === "torrent"
    || job.progress?.phase === "downloading-resumable";
  return `${job.source.kind==="captionTranslation"&&job.state==="completed"?action("translation-open-draft",t("Abrir borrador","Open draft"),"document","icon-button",id):""}${job.source.kind==='live'&&job.state==='downloading'&&job.progress?.phase.startsWith('recording:')?action("stop-recording",t("Detener y guardar","Stop and save"),"check","secondary",id):""}${(job.state === "pending"||job.source.kind==='voice'&&activeStates.includes(job.state)||(canPauseTransfer || canPauseCopy)&&job.state==='downloading') ? action("pause-job", t("Pausar", "Pause"), "pause", "icon-button", id + ` title="${t("Pausar trabajo", "Pause job")}"`) : ""}
    ${needsPersonalCopyReview(job) ? action("review-personal-copy", t("Revisar versión", "Review version"), "file", "secondary", id)
      : needsPublicFileReview(job) ? action("review-public-file", t("Revisar origen", "Review source"), "file", "icon-button", id + ` title="${t("Revisar origen", "Review source")}"`)
      : ["error", "cancelled", "paused"].includes(job.state) ? action("retry-job", retry, "retry", "icon-button", id + ` title="${retry}"`) : ""}
    ${savedDirectBytes(job) > 0 ? action("discard-direct-partial", discard, "close", "icon-button", id + ` title="${discard}"`)
      : cancellableStates.includes(job.state) || hasPartial ? action("cancel-job", cancel, "close", "icon-button", id + ` title="${cancel}"`) : ""}`;
}
export function filteredJobs(snapshot: Snapshot, view: DownloadView): Job[] {
  const query = view.query.toLocaleLowerCase();
  return snapshot.jobs.filter(job => {
    const match = view.filter === "all" || (view.filter === "activity" && activeStates.includes(job.state)) || (view.filter === "pending" && ["pending", "paused"].includes(job.state)) || (view.filter === "completed" && job.state === "completed") || (view.filter === "error" && ["error", "cancelled"].includes(job.state));
    return match && `${job.title} ${job.provider}`.toLocaleLowerCase().includes(query);
  }).sort((a,b) => {
    const category=(job:Job)=>activeStates.includes(job.state)?0:job.state==='pending'?1:2;
    const difference=category(a)-category(b);if(difference)return difference;
    if(a.state==='pending'&&b.state==='pending'){
      const rank=(job:Job)=>(job.priority==='high'?4:job.priority==='low'?0:2)+Math.floor(Math.max(0,Date.now()-job.createdAt)/(15*60_000));
      return Number(Boolean(b.runNext))-Number(Boolean(a.runNext))||rank(b)-rank(a)||(a.manualOrder??0)-(b.manualOrder??0)||a.createdAt-b.createdAt;
    }
    return b.createdAt-a.createdAt;
  });
}

function receivingDownload(job: Job): boolean {
  return job.state === "downloading" && job.source.kind !== "live" && job.progress?.phase !== "seeding";
}

function reportedDownloadSpeed(progress: Job["progress"]): number | null {
  const speed = progress?.speed;
  return typeof speed === "number" && Number.isFinite(speed) && speed >= 0 ? speed : null;
}

function receivedDownloadLabel(progress: Job["progress"], t: Copy): string {
  const received = progress?.downloaded;
  const total = progress?.total;
  if (typeof received !== "number" || !Number.isFinite(received) || received < 0) return "";
  const bytes = bytesLabel(received);
  return typeof total === "number" && Number.isFinite(total) && total > 0 && total >= received
    ? `${bytes} / ${bytesLabel(total)}`
    : t(`${bytes} recibidos`, `${bytes} received`);
}

export function downloadsView(snapshot: Snapshot, view: DownloadView, t: Copy): string {
  const jobs = filteredJobs(snapshot, view);
  const receiving = jobs.filter(receivingDownload);
  const measured = receiving.map(job => reportedDownloadSpeed(job.progress)).filter(speed => speed !== null);
  const rate = measured.reduce((sum, speed) => sum + speed, 0);
  const rateLabel = measured.length === receiving.length
    ? t("Velocidad total", "Total speed") : t("Velocidad medida", "Measured speed");
  const speedSummary = measured.length && Number.isFinite(rate)
    ? `<span class="queue-download-speed">${rateLabel} <strong>${bytesLabel(rate)}/s</strong></span>` : "";
  const section = (job: Job) => activeStates.includes(job.state) ? 0 : ["pending", "paused"].includes(job.state) ? 1 : 2;
  const labels = [t("En curso", "In progress"), t("En espera", "Waiting"), t("Finalizadas", "Finished")];
  const ordered = labels.flatMap((_, index) => {
    const groups = new Map<string, Job[]>();
    for (const job of jobs) {
      if (section(job) !== index) continue;
      const key = job.groupId ?? job.id;
      const group = groups.get(key) ?? [];
      group.push(job);
      groups.set(key, group);
    }
    return [...groups.values()].flat();
  });
  const playablePaths = new Set(snapshot.library.filter(isPlayable).map(item => item.path));
  const previewItems = new Map(snapshot.library.filter(item => !item.missing && (item.kind === "image" || item.kind === "video")).map(item => [item.path, item.id]));
  const filters: [DownloadView["filter"],string][] = [["all",t("Todas", "All")],["activity",t("Actividad", "Activity")],["pending",t("Pendientes", "Pending")],["completed",t("Completadas", "Completed")],["error",t("Errores", "Errors")]];
  const canRetrySelected = snapshot.jobs.some(job => view.selected.has(job.id) && canRetryFailedJob(job));
  const filterIcons = {all: "layers", activity: "wave", pending: "clock", completed: "check", error: "error"} as const;
  const counts = { all: snapshot.jobs.length, activity: 0, pending: 0, completed: 0, error: 0 };
  for (const job of snapshot.jobs) {
    if (activeStates.includes(job.state)) counts.activity++;
    else if (["pending", "paused"].includes(job.state)) counts.pending++;
    else if (job.state === "completed") counts.completed++;
    else if (["error", "cancelled"].includes(job.state)) counts.error++;
  }
  return `<div class="page-heading"><div><h1>${t("Descargas", "Downloads")}</h1><p>${t("Descargas y operaciones locales en una misma cola.", "Downloads and local operations in one queue.")}</p></div>${action("go-home", t("Añadir enlace", "Add link"), "add", "primary")}</div>
    <div class="view-toolbar queue-view-toolbar"><div class="filter-tabs" role="group" aria-label="${t("Estado de los trabajos", "Job status")}">${filters.map(([filter,label]) => `<button data-action="job-filter" data-filter="${filter}" aria-pressed="${view.filter === filter}">${icon(filterIcons[filter])}${label}<span>${counts[filter]}</span></button>`).join("")}</div><label class="search-control">${icon("search")}<input id="job-search" type="search" placeholder="${t("Buscar trabajos", "Search jobs")}" aria-label="${t("Buscar trabajos", "Search jobs")}" value="${h(view.query)}"></label></div>
    ${view.selected.size ? `<div class="selection-toolbar"><span>${view.selected.size} ${t("seleccionados", "selected")}</span>${action("cancel-selected", t("Cancelar compatibles", "Cancel eligible"), "close", "quiet")}${action("retry-selected", t("Reintentar errores", "Retry errors"), "retry", "quiet", canRetrySelected ? "" : "disabled")}${action("clear-job-selection",t("Quitar selección", "Clear selection"),undefined,"quiet")}</div>` : ""}
    ${jobs.length ? `<ul class="job-list" aria-label="${t("Cola de trabajos", "Job queue")}">${ordered.slice(0,200).map((job,index) => {
      const progress = jobProgress(job, t);
      const percent = progress?.percent ?? null;
      const selected = view.detailId === job.id;
      const size = job.state === "completed" || interruptedCopy(job) ? null : job.progress?.total;
      const saved = savedPersonalBytes(job);
      const directSaved = savedDirectBytes(job);
      const receiving = receivingDownload(job);
      const speed = receiving ? reportedDownloadSpeed(job.progress) : null;
      const received = receiving ? receivedDownloadLabel(job.progress, t) : "";
      const metric = received || (size ? bytesLabel(size)
        : job.state !== "completed" ? ""
        : job.source.kind === "captionTranslation" ? t("Borrador", "Draft")
        : `${job.outputs.length} ${t("archivo(s)", "file(s)")}`);
      const preview = job.outputs.map(output => previewItems.get(output)).find(Boolean);
      const startsSection = index === 0 || section(job) !== section(ordered[index - 1]);
      const sectionHeading = startsSection && (view.filter === "all" || view.filter === "activity")
        ? `<li class="job-section-heading"><h2>${labels[section(job)]}</h2>${section(job) === 0 ? speedSummary : ""}</li>` : "";
      const members=job.groupId?snapshot.jobs.filter(item=>item.groupId===job.groupId):[];
      const finished=members.filter(item=>item.state==='completed').length;const errors=members.filter(item=>item.state==='error'||item.state==='cancelled').length;
      const source=snapshot.sources?.find(source=>source.id===job.sourceId);
      const origin = sourceLabel(job,t);
      const originLabel = job.source.kind === "personalFile"
        ? origin + (saved ? t(` · ${bytesLabel(saved)} guardados`, ` · ${bytesLabel(saved)} saved`)
          : personalCopyWithoutPartial(job) ? t(" · Sin parcial reanudable", " · No resumable partial") : "")
        : `${job.provider} · ${origin}${directSaved ? ` · ${t(`${bytesLabel(directSaved)} en el parcial`, `${bytesLabel(directSaved)} in partial file`)}` : ""}`;
      const heading=job.groupId&&(startsSection||ordered[index-1].groupId!==job.groupId)?`<li class="job-group-summary">${h(source?.name??t('Lote de operaciones','Operations batch'))} · ${finished}/${members.length} ${t('salidas terminadas','outputs complete')}${finished&&errors?` · ${t('Éxito parcial. Puedes reintentar las salidas fallidas.','Partial success. Failed outputs can be retried.')}`:errors?` · ${errors} ${t('con incidencias','with issues')}`:''}</li>`:'';
      return `${sectionHeading}${heading}<li class="job-row ${selected ? "is-selected" : ""} ${progress ? "is-transferring" : ""}" data-state="${job.state}"><input type="checkbox" data-select-job="${h(job.id)}" aria-label="${h(t("Seleccionar ", "Select ") + job.title)}" ${view.selected.has(job.id) ? "checked" : ""}>
        <div class="row-thumbnail" data-job-thumbnail="${h(job.id)}"${!job.thumbnail && preview ? ` data-thumbnail-id="${h(preview)}"` : ""}>${job.thumbnail ? `<img src="${h(job.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : icon(job.source.kind === "transform" ? "tools" : job.source.kind === "cloudFile" || job.source.kind === "personalFile" || job.source.kind === "publicFile" || job.source.kind === "attribution" ? "document" : "video")}</div>
        <button class="row-content" data-action="inspect-job" data-id="${h(job.id)}" aria-pressed="${selected}"><strong>${h(job.title)}</strong><span>${h(originLabel)}${job.priority&&job.priority!=='normal'?` · ${priorityLabel(job.priority,t)}`:''}${job.schedule&&job.schedule.kind!=='immediate'?` · ${h(scheduleLabel(job.schedule,t))}`:''}${job.options?.values.subtitleMode==='only'?` · ${t('Solo subtítulos','Subtitles only')}`:''}</span>${job.error?`<small class="row-error">${h(jobErrorLabel(job,t))}</small>`:""}</button>
        <div class="job-state"><span class="state-label state-${job.state}">${job.state === "completed" ? icon("check") : job.state === "error" ? icon("error") : ""}${activityLabel(job,t)}</span></div>
        <div class="job-metrics">${job.source.kind==='live'&&job.progress?.phase.startsWith('recording:')?`<strong>${durationLabel(Number(job.progress.phase.slice(10)))}</strong><small>${bytesLabel(job.progress.downloaded??0)}</small>`:""}${percent !== null ? `<strong>${percent.toFixed(1)}%</strong>` : ""}${metric ? `<small>${metric}</small>` : ""}${speed !== null ? `<small>${bytesLabel(speed)}/s</small>` : ""}</div><div class="row-actions">${job.state==="completed"&&job.outputs.some(file=>playablePaths.has(file))?action("play-job",t("Reproducir","Play"),"play","icon-button",`data-id="${h(job.id)}" title="${t("Reproducir","Play")}"`):""}${jobActions(job,t)}</div>
        ${progress ? progressRail(progress) : ""}</li>`;
    }).join("")}</ul>${jobs.length>200 ? `<p class="field-note">${t("Se muestran los 200 trabajos más recientes. Usa la búsqueda para acotar.", "Showing the 200 most recent jobs. Use search to narrow the list.")}</p>` : ""}` : `<div class="empty-state">${view.query ? icon("search") : view.filter === "error" ? icon("check") : shelfIllustration("downloads")}<h2>${view.query ? t("No hay coincidencias", "No matches") : view.filter === "error" ? t("Sin errores en esta vista", "No errors in this view") : t("Tu cola está despejada", "Your queue is clear")}</h2><p>${view.query ? t("Prueba con otro título u origen.", "Try another title or source.") : t("Pega un enlace en Inicio o envía un archivo desde Herramientas.", "Paste a link in Home or send a file from Tools.")}</p></div>`}`;
}

const networkDownloadKinds = new Set<Job["source"]["kind"]>([
  "download", "torrent", "telegram", "live", "providerExport", "advancedFile", "publicFile", "cloudFile", "personalFile",
]);

export function canChangeJobDestination(job: Job): boolean {
  return !job.automation && job.runId === 0 && (job.state === "pending" || job.state === "paused")
    && networkDownloadKinds.has(job.source.kind);
}

export function jobInspector(job: Job, snapshot: Snapshot, t: Copy): string {
  const outputs = snapshot.library.filter(item=>job.outputs.includes(item.path));
  const progress=job.progress;
  const currentProgress = jobProgress(job, t);
  const destinationAction = canChangeJobDestination(job)
    ? `<div class="button-group">${action("choose-job-folder", t("Cambiar carpeta", "Change folder"), "folder", "quiet", `data-id="${h(job.id)}"`)}</div>` : "";
  const reviewLink = job.state === "error" && job.source.kind === "download"
    ? action("review-download-link", t("Revisar enlace", "Review link"), "search", "secondary", `data-id="${h(job.id)}"`) : "";
    return `<div class="inspector-heading"><span class="eyebrow">${t("Detalles del trabajo", "Job details")}</span>${action("close-inspector",t("Cerrar detalles", "Close details"),"close","icon-button")}</div><h2>${h(job.title)}</h2>
    <div class="job-inspector-status"><p class="state-label state-${job.state}">${activityLabel(job,t)}</p>${currentProgress && currentProgress.percent !== null ? `<strong aria-hidden="true">${currentProgress.percent.toFixed(1)}%</strong>` : ""}</div>
    ${currentProgress ? progressRail(currentProgress) : ""}<dl class="metadata-list"><div><dt>${t("Origen", "Source")}</dt><dd>${h(job.provider)}</dd></div><div><dt>${t("Perfil", "Profile")}</dt><dd>${h(profileLabel(job,t))}</dd></div>${job.source.kind==='download'&&job.source.subtitleLanguage?`<div><dt>${t("Subtítulos", "Subtitles")}</dt><dd>${h(job.source.subtitleLanguage)}</dd></div>`:""}<div><dt>${t("Destino", "Destination")}</dt><dd class="job-destination"><span class="path">${h(job.folder)}</span>${destinationAction}</dd></div><div><dt>${t("Creado", "Created")}</dt><dd>${h(new Date(job.createdAt).toLocaleString(snapshot.settings.language))}</dd></div><div><dt>${t("Intento", "Attempt")}</dt><dd>${job.attempt}</dd></div>${progress?.downloaded ? `<div><dt>${savedDirectBytes(job) > 0 ? t("Parcial en disco", "Partial on disk") : t("Transferido", "Transferred")}</dt><dd>${bytesLabel(progress.downloaded)}${progress.total?' / '+bytesLabel(progress.total):''}</dd></div>`:""}</dl>
    ${job.error?`<div class="notice error">${icon("error")}<div><strong>${h(jobErrorLabel(job,t))}</strong>${job.error.retryAfter?`<p>${t("Espera al menos", "Wait at least")} ${job.error.retryAfter} s.</p>`:""}</div></div><details class="diagnostic"><summary>${t("Diagnóstico técnico", "Technical diagnostic")}</summary><pre>${h(job.error.technical)}</pre>${action("copy-job-error",t("Copiar diagnóstico", "Copy diagnostic"),"copy","quiet",`data-id="${h(job.id)}"`)}</details>`:""}
    ${outputs.length?`<h3>${t("Resultados", "Outputs")}</h3><ul class="output-files">${outputs.map(item=>`<li><span>${h(item.name)}</span>${isPlayable(item)?action("play-media",t("Reproducir","Play"),"play","icon-button",`data-id="${h(item.id)}"`):""}${action("inspect-media",t("Ver archivo", "View file"),"arrow","icon-button",`data-id="${h(item.id)}"`)}</li>`).join("")}</ul>`:job.outputs.length?`<h3>${t("Resultados", "Outputs")}</h3>${job.outputs.map(file=>`<p class="path">${h(file)}</p>`).join("")}`:""}
    <div class="inspector-actions">${reviewLink}${nextImageAction(job,publishedImageOutput(job,outputs),t)}${job.state==="completed"&&outputs.some(item=>!item.missing)?action("share-job",t("Enviar a dispositivo","Send to device"),"arrow","secondary",`data-id="${h(job.id)}"`):""}${jobActions(job,t)}</div>`;
}
