import "./personal-archives.css";
import type { ImportPreview } from "./audio-library-ui";
import { escapeHtml as h, type Copy } from "./contracts";
import { bytesLabel, durationLabel, isCancelled } from "./presentation";
import { action, icon, option, type Icon } from "./views-common";

const providers = {
  instagram: "Instagram", facebook: "Facebook", x: "X", spotify: "Spotify", linkedin: "LinkedIn",
};
type Provider = keyof typeof providers;
type Category = "posts" | "saved" | "media" | "likes" | "bookmarks" | "listening" | "playlists" | "contacts" | "messages";
const categoryIcons: Record<Category, Icon> = {
  posts: "document", saved: "folder", media: "image", likes: "heart", bookmarks: "link",
  listening: "wave", playlists: "list", contacts: "lock", messages: "lock",
};
const categoryKeys = Object.keys(categoryIcons) as Category[];
type Availability = "absent" | "unsupported" | "empty" | "overLimit" | "available" | "requiresSelection";
type Format = "json" | "csv" | "html" | "media" | "xAssignment" | "unsupported";
interface CategoryPreview {
  category: Category;
  sensitive: boolean;
  availability: Availability;
  files: number;
  bytes: number;
  incompatibleFiles?: number;
  overLimitFiles?: number;
  records: number | null;
  start: number | null;
  end: number | null;
  formats: Format[];
}
interface Preview { source: string; fingerprint: string; bytes: number; categories: CategoryPreview[]; datedPostMedia?: boolean }
interface RangeReview {
  records: Partial<Record<Category, number>>;
  attachments: number;
  attachmentBytes: number;
  skippedFiles: number;
}
interface Archive {
  id: string;
  provider: Provider;
  account: string;
  destination: string;
  source: string;
  fingerprint: string;
  categories: Partial<Record<Category, number>>;
  formats: Partial<Record<Category, Format[]>>;
  coverage?: Partial<Record<Category, Availability>>;
  mediaBytes: number;
  pendingRemoval: boolean;
}
interface Row {
  id: string;
  source: string;
  title: string;
  text: string;
  time: number | null;
  link: string | null;
  author: string | null;
  threadParent: string | null;
  hasThread: boolean;
  attachmentCount: number;
  playedMs: number | null;
  completed?: boolean | null;
  reachedEnd?: boolean | null;
  trackCount: number;
  media: string | null;
}
interface RecordPage {
  rows: Row[];
  total: number;
  start: number | null;
  end: number | null;
  playedMs: number | null;
  completions: number | null;
  completionKnown: number;
  ended: number | null;
  listeningGroups: { groups: ListeningGroup[]; total: number } | null;
}
type ListeningView = "events" | "creators" | "items";
const listeningViews: ListeningView[] = ["events", "creators", "items"];
interface ListeningGroup {
  key: string;
  title: string;
  creator: string | null;
  album: string | null;
  episode: boolean;
  identified: boolean;
  events: number;
  playedMs: number | null;
  completions: number | null;
  completionKnown: number;
}
interface ThreadPage {
  posts: { row: Row; replyTo: number | null }[];
  offset: number;
  total: number;
  incomplete: boolean;
}
interface AttachmentPage { rows: Row[]; total: number; offset: number }
interface ArchiveSearch { query: string; from: string; to: string }
type MediaPreview = { row: Row } & (
  { kind: "loading"; request: string } | { kind: "ready"; src: string } | { kind: "unavailable" }
);
interface Hooks {
  command<T>(name: string, args?: Record<string, unknown>): Promise<T>;
  render(): void;
  notify(message: string, kind: "success" | "info"): void;
  prepareLinks(links: string[]): Promise<void>;
  openPlaylist(preview: ImportPreview, record: string): void;
  returnToHeading(): void;
  t: Copy;
}

const PAGE = 50;
const privateCategory = (category: Category) => category === "contacts" || category === "messages";
const selectable = (item: CategoryPreview) => item.availability === "available" || item.availability === "requiresSelection";
const formatName = (format: Format) => format === "xAssignment" ? "X · JS/JSON" : format.toUpperCase();
const visualMedia = /\.(?:jpe?g|png|webp|gif|mp4|mov|webm)$/i;
const videoMedia = /\.(?:mp4|mov|webm)$/i;

export function createPersonalArchives(hooks: Hooks) {
  const { t } = hooks;
  let provider: Provider = "instagram";
  let archives: Archive[] = [];
  let preview: Preview | null = null;
  let rangeReview: RangeReview | null = null;
  let archiveId = "";
  let category: Category | null = null;
  let result: RecordPage | null = null;
  let thread: { anchor: string; page: ThreadPage } | null = null;
  let postAttachments: { post: Row; page: AttachmentPage } | null = null;
  let mediaPreview: MediaPreview | null = null;
  let listeningView: ListeningView = "events";
  let listeningSelection: { group: ListeningGroup; offset: number; search: ArchiveSearch; applied: ArchiveSearch } | null = null;
  let search: ArchiveSearch = { query: "", from: "", to: "" }, appliedSearch = search;
  let offset = 0, requestId = 0;
  let privateOpen = false, confirming = false;
  let privateExport: { selectedOnlyBeforeReview: boolean } | null = null;
  let loaded = false, busy = false, visible = false, adding = false;
  let continuing: Archive | null = null;
  let error = "";
  let draft = { account: "", destination: "", from: "", to: "" };
  const included = new Set<Category>();
  const selected = new Map<string, Row>();
  let selectedOnly = false;
  const visibleRows = () => selectedOnly ? [...selected.values()] : result?.rows ?? [];
  const name = (value: Category) => ({
    posts: t("Publicaciones", "Posts"), saved: t("Guardados", "Saved"), media: t("Multimedia", "Media"),
    likes: t("Me gusta", "Likes"), bookmarks: t("Marcadores", "Bookmarks"), listening: t("Escuchas", "Listening"),
    playlists: t("Listas", "Playlists"), contacts: t("Contactos", "Contacts"), messages: t("Mensajes", "Messages"),
  })[value];
  const availability = (value: Availability) => ({
    absent: t("No incluido", "Not included"), unsupported: t("Formato no compatible", "Unsupported format"),
    empty: t("Vacío", "Empty"), available: t("Disponible", "Available"),
    overLimit: t("Supera el límite", "Over the size limit"),
    requiresSelection: t("Se lee al importar", "Read on import"),
  })[value];
  const current = () => archives.find(item => item.id === archiveId);
  const disabled = () => busy ? "disabled" : "";
  const number = (value: number, digits = 0) => new Intl.NumberFormat(t("es", "en"), { maximumFractionDigits: digits }).format(value);
  const day = (value: number) => new Intl.DateTimeFormat(t("es", "en"), { dateStyle: "medium", timeZone: "UTC" }).format(value);
  const dates = (start: number | null, end: number | null) => start === null || end === null ? "" : start === end ? day(start) : `${day(start)} – ${day(end)}`;

  function resetRecords(next: Category | null) {
    discardMediaPreview();
    category = next;
    search = { query: "", from: "", to: "" };
    appliedSearch = search;
    offset = 0;
    result = null;
    thread = null;
    postAttachments = null;
    listeningView = "events";
    listeningSelection = null;
    privateOpen = false;
    privateExport = null;
    selected.clear();
    selectedOnly = false;
  }

  async function run(task: () => Promise<void>) {
    if (busy) return;
    error = "";
    busy = true;
    hooks.render();
    try { await task(); }
    catch (cause) { if (!isCancelled(cause)) error = (cause instanceof Error ? cause.message : String(cause)).slice(0, 500); }
    finally { busy = false; requestId = 0; hooks.render(); }
  }

  async function refreshList() {
    archives = await hooks.command<Archive[]>("personal_archive_list");
    loaded = true;
  }

  async function load() {
    visible = true;
    if (!loaded) await run(refreshList);
  }

  function leave() {
    visible = false;
    if (category && privateCategory(category)) resetRecords(category);
    else {
      discardMediaPreview();
      postAttachments = null;
    }
  }

  async function read(filters = appliedSearch, position = offset) {
    if (!archiveId || !category || (privateCategory(category) && !privateOpen)) return false;
    const readingPrivate = privateCategory(category);
    const page = await hooks.command<RecordPage>("personal_archive_records", {
      id: archiveId, category, consent: privateOpen, query: filters.query, offset: position,
      dates: filters.from || filters.to ? { from: filters.from || null, to: filters.to || null } : null,
      listening: category === "listening" && listeningView !== "events"
        ? { by: listeningView, key: listeningSelection?.group.key ?? null } : null,
    }).catch(cause => {
      if (readingPrivate && !privateOpen) return null;
      throw cause;
    });
    if (!page || !visible || (readingPrivate && !privateOpen)) return false;
    result = page;
    return true;
  }

  async function choose() {
    await run(async () => {
      requestId = Date.now() * 1000 + 401;
      hooks.render();
      const file = await hooks.command<Preview | null>("personal_archive_choose", { provider, requestId });
      if (!file) return;
      if (continuing && file.fingerprint !== continuing.fingerprint) {
        preview = null;
        rangeReview = null;
        included.clear();
        throw new Error(t("El archivo elegido pertenece a otra exportación. Selecciona el paquete original.", "The selected file belongs to a different export. Choose the original package."));
      }
      preview = file;
      rangeReview = null;
      included.clear();
      for (const item of file.categories) {
        if (!item.sensitive && !privateCategory(item.category) && selectable(item) && !continuing?.categories[item.category]) included.add(item.category);
      }
    });
  }

  const publicSelection = () => [...included].filter(category => !privateCategory(category));
  const canReviewRange = () => Boolean(preview && (draft.from || draft.to) && publicSelection().length);

  function resetRangeReview() {
    rangeReview = null;
    document.getElementById("archive-range-review-result")?.replaceChildren();
    const button = document.getElementById("archive-review-range");
    if (button instanceof HTMLButtonElement) button.disabled = busy || !canReviewRange();
  }

  async function reviewRange() {
    if (!preview || !canReviewRange()) return;
    if (draft.from && draft.to && draft.from > draft.to) {
      error = t("La fecha inicial debe ser anterior o igual a la final.", "The start date must be on or before the end date.");
      hooks.render();
      document.getElementById("archive-from")?.focus();
      return;
    }
    const fingerprint = preview.fingerprint;
    await run(async () => {
      rangeReview = null;
      requestId = Date.now() * 1000 + 401;
      hooks.render();
      rangeReview = await hooks.command<RangeReview>("personal_archive_review_range", {
        fingerprint, categories: publicSelection(), from: draft.from || null, to: draft.to || null, requestId,
      });
    });
    if (visible) document.getElementById(rangeReview ? "archive-range-review-result" : "archive-review-range")?.focus();
  }

  function categoryRow(item: CategoryPreview) {
    const info = [availability(item.availability)];
    if (!item.sensitive && continuing?.categories[item.category]) info.push(t("Ya importada", "Already imported"));
    if (item.files) info.push(`${number(item.files)} ${item.files === 1 ? t("archivo", "file") : t("archivos", "files")}`, bytesLabel(item.bytes));
    if (item.records !== null) info.push(`${number(item.records)} ${item.records === 1 ? t("registro", "record") : t("registros", "records")}`);
    const range = dates(item.start, item.end);
    if (range) info.push(range);
    if (item.formats.length && selectable(item)) info.push(item.formats.filter(format => format !== "unsupported").map(formatName).join(", "));
    const incompatible = item.incompatibleFiles ?? 0;
    const oversized = item.overLimitFiles ?? 0;
    const note = oversized ? oversized === 1 ? t("1 archivo de datos supera 8 MiB.", "1 data file exceeds 8 MiB.")
      : t(`${number(oversized)} archivos de datos superan 8 MiB.`, `${number(oversized)} data files exceed 8 MiB.`)
      : incompatible && selectable(item) ? omittedFiles(incompatible)
      : incompatible === 1 ? t("1 archivo incompatible.", "1 unsupported file.")
      : incompatible ? t(`${number(incompatible)} archivos incompatibles.`, `${number(incompatible)} unsupported files.`)
      : "";
    return `<label class="archive-option">
      <input type="checkbox" name="archive-category" value="${item.category}" ${included.has(item.category) ? "checked" : ""} ${!selectable(item) || busy ? "disabled" : ""}>
      <span><strong>${name(item.category)}</strong><small>${h(info.join(" · "))}</small>${note ? `<small class="archive-option-note">${h(note)}</small>` : ""}</span>
    </label>`;
  }

  function omittedFiles(count: number): string {
    return count === 1 ? t("Se omitirá 1 archivo incompatible.", "1 incompatible file will be skipped.")
      : t(`Se omitirán ${number(count)} archivos incompatibles.`, `${number(count)} incompatible files will be skipped.`);
  }

  function selectionSummary() {
    const items = preview?.categories.filter(item => included.has(item.category)) ?? [];
    if (!items.length) return t("Elige al menos una categoría.", "Choose at least one category.");
    const privateCount = items.filter(item => item.sensitive).length;
    const files = items.reduce((total, item) => total + item.files, 0);
    const bytes = items.reduce((total, item) => total + item.bytes, 0);
    return [
      `${number(items.length)} ${items.length === 1 ? t("categoría", "category") : t("categorías", "categories")}`,
      privateCount ? `${number(privateCount)} ${t("con datos privados", "with private data")}` : "",
      `${number(files)} ${files === 1 ? t("archivo", "file") : t("archivos", "files")}`,
      bytesLabel(bytes),
    ].filter(Boolean).join(" · ");
  }

  function selectionOmissions() {
    const count = preview?.categories.reduce((total, item) =>
      total + (included.has(item.category) ? item.incompatibleFiles ?? 0 : 0), 0) ?? 0;
    return count ? omittedFiles(count) : "";
  }

  function syncImportSelection() {
    const output = document.getElementById("archive-selection-summary");
    if (output) output.textContent = selectionSummary();
    const skipped = document.getElementById("archive-selection-skipped");
    if (skipped) {
      const message = selectionOmissions();
      skipped.textContent = message;
      skipped.hidden = !message;
    }
    const submit = document.getElementById("archive-import-submit");
    if (submit instanceof HTMLButtonElement) submit.disabled = busy || !included.size;
  }

  function rangeSummary(review: RangeReview) {
    const recordCounts = categoryKeys.map(category => {
      const count = review.records[category];
      if (count === undefined) return "";
      return `<div><dt>${h(name(category))}</dt><dd>${number(count)} ${count === 1 ? t("registro", "record") : t("registros", "records")}</dd></div>`;
    }).join("");
    const attachments = included.has("media")
      ? `<div><dt>${h(name("media"))}</dt><dd>${number(review.attachments)} ${review.attachments === 1 ? t("adjunto en el intervalo", "attachment in range") : t("adjuntos en el intervalo", "attachments in range")} · ${bytesLabel(review.attachmentBytes)}</dd></div>`
      : "";
    return `<strong>${t("Registros públicos en el intervalo", "Public records in range")}</strong>
      <dl>${recordCounts}${attachments}</dl>
      ${review.skippedFiles ? `<small>${h(omittedFiles(review.skippedFiles))}</small>` : ""}`;
  }

  function importForm() {
    const omissions = selectionOmissions();
    return `<section class="archive-panel" aria-labelledby="archive-import-title">
      <div class="archive-heading"><h2 id="archive-import-title">${continuing ? t("Ampliar importación", "Extend import") : t("Importar exportación", "Import an export")}</h2>
        ${action("archive-close-form", t("Cerrar formulario", "Close form"), undefined, "secondary", disabled())}</div>
      ${continuing ? `<p class="field-note">${providers[continuing.provider]} · ${h(continuing.account)} · ${h(continuing.destination)}</p>
        ${preview ? "" : `<p>${t("Elige de nuevo el paquete original", "Choose the original package again")} <strong>${h(continuing.source)}</strong>.</p>`}`
        : `<p>${t("Elige una exportación oficial guardada en este equipo.", "Choose an official export saved on this device.")}</p>`}
      <div class="archive-choose">
        ${continuing ? "" : `<label for="archive-provider">${t("Proveedor", "Provider")}
          <select id="archive-provider" ${disabled()}>${Object.entries(providers).map(([id, label]) => option(id, label, provider)).join("")}</select>
        </label>`}
        ${action("archive-choose", preview ? t("Cambiar archivo", "Change file") : t("Elegir archivo", "Choose file"), "folder", preview ? "secondary" : "primary", `id="archive-choose" ${disabled()}`)}
      </div>
      ${preview ? `<form id="archive-import-form">
        <p class="archive-file"><strong>${h(preview.source)}</strong> <span>${bytesLabel(preview.bytes)}</span></p>
        <fieldset class="archive-categories"><legend>${t("Categorías", "Categories")}</legend>
          ${preview.categories.filter(item => !item.sensitive).map(categoryRow).join("")}
        </fieldset>
        ${preview.categories.some(item => item.sensitive) ? `<fieldset class="archive-categories archive-private"><legend>${t("Datos privados · selección independiente", "Private data · separate selection")}</legend>
          ${preview.categories.filter(item => item.sensitive).map(categoryRow).join("")}
        </fieldset>` : ""}
        <div class="archive-fields">
          ${continuing ? "" : `<label for="archive-account">${t("Cuenta", "Account")}<input id="archive-account" name="account" maxlength="72" required value="${h(draft.account)}" ${disabled()}></label>
          <label for="archive-destination">${t("Carpeta lógica", "Archive group")}<input id="archive-destination" name="destination" maxlength="72" required value="${h(draft.destination)}" ${disabled()}></label>`}
          <label for="archive-from">${t("Desde (opcional)", "From (optional)")}<input id="archive-from" name="from" type="date" value="${h(draft.from)}" ${disabled()}></label>
          <label for="archive-to">${t("Hasta (opcional)", "To (optional)")}<input id="archive-to" name="to" type="date" value="${h(draft.to)}" ${disabled()}></label>
        </div>
        <p class="muted">${t("El intervalo usa UTC y omite los registros sin fecha.", "The date range uses UTC and skips undated records.")}
          ${preview.datedPostMedia
            ? t("Marca Publicaciones y Multimedia para incluir los adjuntos vinculados del intervalo. Los tamaños de arriba corresponden al archivo completo.", "Select Posts and Media to include linked attachments in the date range. The sizes above are for the entire archive.")
            : t("Si aplicas un intervalo, se omite el contenido multimedia sin fecha.", "Applying a date range skips undated media.")}</p>
        <div id="archive-range-review-result" role="status" tabindex="-1">${rangeReview ? rangeSummary(rangeReview) : ""}</div>
        <footer class="archive-import-footer">
          <div class="archive-import-summary"><strong>${t("Selección de importación", "Import selection")}</strong>
            <output id="archive-selection-summary" aria-atomic="true">${h(selectionSummary())}</output>
            <small id="archive-selection-skipped" role="status" ${omissions ? "" : "hidden"}>${h(omissions)}</small>
            <small>${t("Tamaño de origen sin comprimir, antes de aplicar fechas.", "Uncompressed source size before applying dates.")}</small></div>
          <div class="archive-actions">
            ${action("archive-review-range", t("Revisar intervalo", "Review date range"), "list", "secondary", `id="archive-review-range" ${busy || !canReviewRange() ? "disabled" : ""}`)}
            <button type="submit" id="archive-import-submit" class="button primary" ${busy || !included.size ? "disabled" : ""}>${t("Importar selección", "Import selection")}</button>
          </div>
        </footer>
      </form>` : ""}
    </section>`;
  }

  function listening(page: RecordPage) {
    return `<dl class="archive-metrics">
      <div><dt>${t("Eventos", "Events")}</dt><dd>${number(page.total)}</dd></div>
      <div><dt>${t("Minutos escuchados", "Minutes listened")}</dt><dd>${page.playedMs === null ? "—" : number(page.playedMs / 60_000, 1)}</dd></div>
      <div><dt>${t("Reproducciones completas", "Complete plays")}</dt><dd>${page.completions === null ? t("Sin datos", "Unavailable") : number(page.completions)}</dd></div>
      ${page.ended === null ? "" : `<div><dt>${t("Llegaron al final", "Reached the end")}</dt><dd>${number(page.ended)}</dd></div>`}
    </dl>
    ${page.completionKnown > 0 && page.completionKnown < page.total ? `<p class="muted">${t("Eventos con estado completo verificable", "Events with verifiable completion")} · ${number(page.completionKnown)} / ${number(page.total)}</p>` : ""}`;
  }

  const listeningLabel = (view: ListeningView) => ({
    events: t("Historial", "History"),
    creators: t("Artistas y programas", "Artists and shows"),
    items: t("Pistas y episodios", "Tracks and episodes"),
  })[view];
  const listeningMetadata = (group: ListeningGroup) =>
    [group.creator, group.album === group.creator ? null : group.album];

  function listeningControls() {
    if (listeningSelection) {
      const subtitle = listeningMetadata(listeningSelection.group).filter(Boolean).join(" · ");
      return `<div class="archive-listening-detail">
        ${action("archive-listening-back", t("Volver al resumen", "Back to summary"), "back", "quiet", disabled())}
        <h3 id="archive-listening-title" tabindex="-1">${h(listeningSelection.group.title)}</h3>
        ${subtitle ? `<p>${h(subtitle)}</p>` : ""}
      </div>`;
    }
    return `<nav class="archive-listening-tabs" aria-label="${t("Vistas del historial", "Listening views")}">
      ${listeningViews.map(view => `<button type="button" class="button quiet" data-action="archive-listening-view"
        data-id="${view}" aria-pressed="${view === listeningView}" ${disabled()}>${listeningLabel(view)}</button>`).join("")}
    </nav>`;
  }

  function pageControls(total: number, position = offset, scope: "thread" | "attachments" | null = null) {
    const prefix = scope ? `archive-${scope}` : "archive";
    return total > PAGE ? `<div class="archive-actions">
      ${action(`${prefix}-previous`, t("Anterior", "Previous"), undefined, "secondary", position > 0 ? disabled() : "disabled")}
      <span>${number(position + 1)}–${number(Math.min(position + PAGE, total))} / ${number(total)}</span>
      ${action(`${prefix}-next`, t("Siguiente", "Next"), undefined, "secondary", position + PAGE < total ? disabled() : "disabled")}
    </div>` : "";
  }

  function listeningGroups(groups: NonNullable<RecordPage["listeningGroups"]>) {
    return `<section class="archive-listening-groups" aria-label="${listeningLabel(listeningView)}">
      <p class="muted">${t("Ordenado por tiempo escuchado.", "Sorted by time listened.")} ${listeningView === "items"
        ? t("Sin identificador, se agrupa por las etiquetas del archivo.", "Items without an identifier are grouped by the export’s labels.") : ""}</p>
      ${groups.groups.length ? `<ul class="archive-listening-list">${groups.groups.map(group => {
        const subtitle = [group.episode ? t("Episodio", "Episode") : null, ...listeningMetadata(group),
          listeningView === "items" && group.identified ? `Ref. ${group.key.slice(0, 6).toUpperCase()}` : null].filter(Boolean).join(" · ");
        const played = group.playedMs === null ? t("Sin tiempo registrado", "Time unavailable") : `${number(group.playedMs / 60_000, 1)} min`;
        return `<li><button type="button" data-action="archive-listening-group" data-id="${h(group.key)}" ${disabled()}>
          <span class="archive-listening-name"><strong>${h(group.title)}</strong>${subtitle ? `<small>${h(subtitle)}</small>` : ""}</span>
          <span class="archive-listening-counts"><strong>${played}</strong>
            <small>${number(group.events)} ${group.events === 1 ? t("evento", "event") : t("eventos", "events")}${group.completions === null ? "" : t(
              ` · ${number(group.completions)} ${group.completions === 1 ? "completa" : "completas"} (${number(group.completionKnown)} con dato)`,
              ` · ${number(group.completions)} complete (${number(group.completionKnown)} known)`)} </small></span>
          ${icon("arrow")}
        </button></li>`;
      }).join("")}</ul>` : `<p>${t("No hay elementos con nombre para esta búsqueda.", "No named items match this search.")}</p>`}
      ${pageControls(groups.total)}
    </section>`;
  }

  function listeningOutcome(row: Row) {
    if (row.completed === true) return t("Reproducción completa", "Complete play");
    if (row.completed === false) return row.reachedEnd === true
      ? t("Parcial, llegó al final", "Partial play, reached the end")
      : t("Reproducción parcial", "Partial play");
    if (row.reachedEnd === true) return t("Llegó al final", "Reached the end");
    if (row.reachedEnd === false) return t("Terminó antes del final", "Stopped before the end");
    return "";
  }

  function recordRow(row: Row) {
    const played = row.playedMs == null ? "" : row.playedMs < 60_000
      ? `${number(row.playedMs / 1000, 1)} s` : durationLabel(row.playedMs / 1000);
    const outcome = category === "listening" ? listeningOutcome(row) : "";
    const metadata = [row.author, row.time === null ? null : day(row.time), played].filter(Boolean).join(" · ");
    const id = `data-id="${h(row.id)}" ${disabled()}`;
    return `<li class="archive-record">
      <label class="archive-record-name"><input type="checkbox" name="archive-record" value="${h(row.id)}" ${selected.has(row.id) ? "checked" : ""} ${disabled()}>
        <span><strong${row.attachmentCount ? ` id="archive-post-label-${h(row.id)}"` : ""}>${h(row.title)}</strong>${metadata ? `<small>${h(metadata)}</small>` : ""}</span>
      </label>
      ${outcome ? `<span class="archive-listening-outcome">${h(outcome)}</span>` : ""}
      ${row.media && visualMedia.test(row.media) ? action("archive-media-preview", t("Vista previa", "Preview"), "image", "secondary", id) : ""}
      ${row.media ? action("archive-copy", t("Guardar copia", "Save copy"), undefined, "secondary", id) : ""}
      ${row.trackCount ? action("archive-match", t("Buscar en Audio", "Match in Audio"), undefined, "secondary", id) : ""}
      ${attachmentButton(row)}
      ${row.hasThread ? action("archive-thread", t("Ver hilo", "View thread"), "list", "quiet", id) : ""}
      <details class="archive-details"><summary>${t("Ver registro", "View record")}</summary>
        ${row.text ? `<p class="archive-text">${h(row.text)}</p>` : ""}
        ${row.link ? `<p>${h(row.link)}</p>` : ""}
        ${row.threadParent ? `<p>${t("Responde a", "Replies to")} · ${h(row.threadParent)}</p>` : ""}
        <small>${t("Archivo de origen", "Source file")} · ${h(row.source)}</small>
      </details>
    </li>`;
  }

  function attachmentButton(row: Row) {
    if (!row.attachmentCount) return "";
    const count = number(row.attachmentCount);
    const label = row.attachmentCount === 1 ? t("1 adjunto", "1 attachment") : t(`${count} adjuntos`, `${count} attachments`);
    return action("archive-attachments", label, "image", "quiet", `data-id="${h(row.id)}" aria-describedby="archive-post-label-${h(row.id)}" ${disabled()}`);
  }

  function attachmentName(row: Row) {
    return current()?.provider === "x" ? row.title.replace(/^\d{1,20}-/, "") : row.title;
  }

  function attachmentView(post: Row, page: AttachmentPage) {
    const back = thread ? t("Volver al hilo", "Back to thread") : t("Volver a publicaciones", "Back to posts");
    return `<section class="archive-attachments" aria-labelledby="archive-attachments-title">
      <header class="archive-thread-heading">
        ${action("archive-attachments-back", back, "back", "quiet", disabled())}
        <h3 id="archive-attachments-title" tabindex="-1">${t("Adjuntos de la publicación", "Post attachments")}</h3>
        <p class="archive-attachment-post">${h(post.title)}</p>
      </header>
      ${page.rows.length ? `<ul class="archive-attachment-list">${page.rows.map(row => {
        const id = `data-id="${h(row.id)}" aria-describedby="archive-attachment-label-${h(row.id)}" ${disabled()}`;
        const file = attachmentName(row);
        const extension = file.split(".").at(-1)?.toUpperCase() ?? "";
        const symbol = videoMedia.test(file) ? "video" : visualMedia.test(file) ? "image" : "wave";
        return `<li><span class="archive-attachment-icon">${icon(symbol)}</span>
          <span class="archive-attachment-name"><strong id="archive-attachment-label-${h(row.id)}">${h(file)}</strong><small>${h(extension)}</small></span>
          <div class="archive-attachment-actions">
            ${row.media && visualMedia.test(row.media) ? action("archive-media-preview", t("Vista previa", "Preview"), "image", "secondary", id) : ""}
            ${action("archive-copy", t("Guardar copia", "Save copy"), undefined, "quiet", id)}
          </div></li>`;
      }).join("")}</ul>` : `<p>${t("Esta publicación no tiene adjuntos importados.", "This post has no imported attachments.")}</p>`}
      ${pageControls(page.total, page.offset, "attachments")}
    </section>`;
  }

  async function openAttachments(post: Row, position = 0) {
    const id = archiveId;
    await run(async () => {
      const page = await hooks.command<AttachmentPage>("personal_archive_attachments", { id, post: post.id, offset: position });
      if (visible && archiveId === id) postAttachments = { post, page };
    });
    if (postAttachments?.post === post) {
      const title = document.getElementById("archive-attachments-title");
      title?.focus({ preventScroll: true });
      title?.closest(".archive-attachments")?.scrollIntoView({ block: "nearest" });
    }
  }

  function backFromAttachments() {
    const id = postAttachments?.post.id;
    postAttachments = null;
    error = "";
    hooks.render();
    if (id) document.querySelector<HTMLElement>(`[data-action="archive-attachments"][data-id="${CSS.escape(id)}"]`)?.focus();
  }

  function discardMediaPreview() {
    if (mediaPreview?.kind === "loading") {
      void hooks.command("personal_archive_preview_cancel", { request: mediaPreview.request }).catch(() => {});
    }
    mediaPreview = null;
  }

  function backFromMedia() {
    const id = mediaPreview?.row.id;
    discardMediaPreview();
    hooks.render();
    if (id) document.querySelector<HTMLElement>(`[data-action="archive-media-preview"][data-id="${CSS.escape(id)}"]`)?.focus();
  }

  function focusMediaTitle() {
    const title = document.getElementById("archive-media-title");
    title?.focus({ preventScroll: true });
    title?.closest(".archive-media-preview")?.scrollIntoView({ block: "start" });
  }

  async function openMedia(row: Row) {
    const pending: MediaPreview = { row, kind: "loading", request: crypto.randomUUID() };
    mediaPreview = pending;
    hooks.render();
    focusMediaTitle();
    try {
      const bytes = await hooks.command<ArrayBuffer>("personal_archive_preview_media", {
        id: archiveId, category: postAttachments ? "media" : category, record: row.id, consent: privateOpen, request: pending.request,
      });
      if (mediaPreview !== pending) return;
      if (!(bytes instanceof ArrayBuffer) || bytes.byteLength === 0 || bytes.byteLength > 256 * 1024) throw Error("Invalid preview response.");
      const data = new Uint8Array(bytes);
      let binary = "";
      for (let index = 0; index < data.length; index += 8192) binary += String.fromCharCode(...data.subarray(index, index + 8192));
      mediaPreview = { row, kind: "ready", src: `data:image/jpeg;base64,${btoa(binary)}` };
    } catch {
      if (mediaPreview !== pending) return;
      mediaPreview = { row, kind: "unavailable" };
    }
    const restoreHeading = document.activeElement?.id === "archive-media-title";
    const displayed = mediaPreview;
    hooks.render();
    if (!restoreHeading) return;
    document.getElementById("archive-media-title")?.focus({ preventScroll: true });
    const image = document.querySelector<HTMLImageElement>(".archive-media-stage img");
    await image?.decode().catch(() => {});
    if (mediaPreview === displayed && document.activeElement?.id === "archive-media-title") focusMediaTitle();
  }

  function mediaView(preview: MediaPreview) {
    const { row } = preview;
    const label = videoMedia.test(row.media ?? "")
      ? t("Primer fotograma", "First frame") : t("Imagen del archivo", "Archived image");
    return `<section class="archive-media-preview" aria-labelledby="archive-media-title">
      <header class="archive-heading">
        ${action("archive-media-back", postAttachments ? t("Volver a adjuntos", "Back to attachments") : t("Volver a los registros", "Back to records"), "back", "quiet", disabled())}
        ${action("archive-copy", t("Guardar copia", "Save copy"), undefined, "secondary", `data-id="${h(row.id)}" ${disabled()}`)}
      </header>
      <div><p class="archive-media-caption">${h(label)}</p><h3 id="archive-media-title" tabindex="-1">${h(row.title)}</h3></div>
      ${preview.kind === "ready" ? `<figure class="archive-media-stage"><img alt="${h(row.title)}" src="${h(preview.src)}"></figure>` :
        `<div class="archive-media-stage archive-media-status" role="${preview.kind === "loading" ? "status" : "alert"}">
          ${icon("image")}<p>${preview.kind === "loading" ? t("Preparando vista previa…", "Preparing preview…") :
            t("No se pudo mostrar la vista previa. Puedes guardar una copia del archivo.", "The preview could not be shown. You can save a copy of the file.")}</p>
        </div>`}
      <details class="archive-details"><summary>${t("Archivo de origen", "Source file")}</summary><p>${h(row.source)}</p></details>
    </section>`;
  }

  function threadView(anchor: string, page: ThreadPage) {
    return `<section class="archive-thread" aria-labelledby="archive-thread-title">
      <header class="archive-thread-heading">
        ${action("archive-thread-back", t("Volver a publicaciones", "Back to posts"), "back", "quiet", disabled())}
        <h3 id="archive-thread-title" tabindex="-1">${t("Hilo en esta exportación", "Thread in this export")}</h3>
        <p>${number(page.total)} ${page.total === 1 ? t("publicación", "post") : t("publicaciones", "posts")}</p>
        ${page.incomplete ? `<p class="archive-thread-gap">${icon("info")}${t("La cadena de respuestas está incompleta en esta exportación.", "The reply chain is incomplete in this export.")}</p>` : ""}
      </header>
      <ol class="archive-thread-posts" start="${page.offset + 1}">${page.posts.map(({ row, replyTo }, index) => {
        const selected = row.id === anchor;
        const metadata = [row.author, row.time === null ? null : day(row.time)].filter(Boolean).join(" · ");
        return `<li ${selected ? 'aria-current="true"' : ""}>
          <div class="archive-thread-meta">
            <span>${t("Publicación", "Post")} ${number(page.offset + index + 1)}</span>
            ${replyTo === null ? "" : `<span>${t(`Responde a la publicación ${number(replyTo)}`, `Replies to post ${number(replyTo)}`)}</span>`}
            ${selected ? `<strong>${t("Seleccionada", "Selected")}</strong>` : ""}
          </div>
          ${metadata ? `<p class="archive-thread-byline">${h(metadata)}</p>` : ""}
          <p class="archive-text"${row.attachmentCount ? ` id="archive-post-label-${h(row.id)}"` : ""}>${h(row.text || row.title)}</p>
          ${row.attachmentCount ? `<div class="archive-thread-actions">${attachmentButton(row)}</div>` : ""}
        </li>`;
      }).join("")}</ol>
      ${pageControls(page.total, page.offset, "thread")}
    </section>`;
  }

  async function openThread(anchor: string, offset: number | null = null) {
    await run(async () => {
      const page = await hooks.command<ThreadPage>("personal_archive_thread", { id: archiveId, record: anchor, offset });
      if (visible) thread = { anchor, page };
    });
    if (visible && thread) document.getElementById("archive-thread-title")?.focus();
  }

  function recordList() {
    if (!category) return "";
    if (privateCategory(category) && !privateOpen) return `<div class="archive-empty archive-locked">
      <span class="archive-mark">${icon("lock")}</span>
      <div><h3 id="archive-private-title" tabindex="-1">${t("Categoría privada", "Private category")}</h3>
        <p>${t("Los registros permanecen ocultos hasta que abras esta categoría.", "Records stay hidden until you open this category.")}</p></div>
      ${action("archive-reveal", t("Mostrar categoría privada", "Show private category"), undefined, "secondary", disabled())}
    </div>`;
    const page = result;
    const linkCount = [...selected.values()].filter(row => row.link).length;
    const range = page ? dates(page.start, page.end) : "";
    const context = [range ? `${range} · UTC` : "", page?.listeningGroups
      ? `${number(page.total)} ${page.total === 1 ? t("evento", "event") : t("eventos", "events")}` : ""].filter(Boolean).join(" · ");
    const formatSearchDay = (value: string) => day(Date.parse(`${value}T00:00:00Z`));
    const period = appliedSearch.from && appliedSearch.from === appliedSearch.to ? formatSearchDay(appliedSearch.from) : [
      appliedSearch.from ? `${t("Desde", "From")} ${formatSearchDay(appliedSearch.from)}` : "",
      appliedSearch.to ? `${t("Hasta", "Through")} ${formatSearchDay(appliedSearch.to)}` : "",
    ].filter(Boolean).join(" · ");
    return `${category === "listening" ? listeningControls() : ""}<form id="archive-search-form" class="archive-search">
      <label for="archive-query">${t("Buscar en esta categoría", "Search this category")}
        <input id="archive-query" name="query" type="search" maxlength="120" value="${h(search.query)}" ${disabled()}>
      </label>
      <details id="archive-browse-dates" class="archive-search-dates">
        <summary>${t("Fechas (UTC)", "Dates (UTC)")}${period ? `<small>${h(period)}</small>` : ""}</summary>
        <div class="archive-browse-date-fields">
          <label for="archive-search-from">${t("Desde (UTC)", "From (UTC)")}<input id="archive-search-from" name="from" type="date" value="${h(search.from)}" ${disabled()}></label>
          <label for="archive-search-to">${t("Hasta (UTC)", "Through (UTC)")}<input id="archive-search-to" name="to" type="date" value="${h(search.to)}" ${disabled()}></label>
        </div>
        <p class="field-note">${t("Incluye ambos días. Los registros sin fecha se omiten al filtrar.", "Both dates are inclusive. Filtering omits undated records.")}</p>
      </details>
      <button type="submit" class="button secondary" ${disabled()}>${icon("search")}${t("Buscar", "Search")}</button>
    </form>
    ${page ? `${context ? `<p class="muted">${h(context)}</p>` : ""}
      ${category === "listening" && !page.listeningGroups ? listening(page) : ""}
      ${page.listeningGroups ? listeningGroups(page.listeningGroups) : `
      <div class="archive-actions">
        <span role="status">${number(selected.size)} ${t("seleccionados", "selected")}</span>
        ${selected.size || selectedOnly ? action("archive-selected", t("Solo seleccionados", "Selected only"), "list", "quiet",
          `id="archive-selected" aria-pressed="${selectedOnly}" ${disabled()}`) : ""}
        ${action("archive-export", t("Exportar CSV", "Export CSV"), undefined, "secondary", `id="archive-export" ${selected.size ? disabled() : "disabled"}`)}
        ${privateCategory(category) ? "" : action("archive-links", t("Preparar enlaces", "Prepare links"), undefined, "secondary", linkCount && linkCount <= 100 ? disabled() : "disabled")}
      </div>
      ${privateExport ? `<section class="archive-confirm" aria-labelledby="archive-export-title">
        <h3 id="archive-export-title" tabindex="-1">${t("Revisar CSV privado", "Review private CSV")}</h3>
        <p><strong>${h(name(category))} · ${number(selected.size)} ${selected.size === 1 ? t("registro", "record") : t("registros", "records")}</strong></p>
        <p>${t("El CSV guardará los registros de esta lista como texto legible.", "The CSV will store the records in this list as readable text.")}</p>
        ${action("archive-export-confirm", t("Guardar CSV privado", "Save private CSV"), undefined, "primary", disabled())}
        ${action("archive-cancel-confirm", t("Cancelar", "Cancel"), undefined, "secondary", disabled())}</section>` : ""}
      ${visibleRows().length ? `<ul class="archive-records">${visibleRows().map(recordRow).join("")}</ul>`
        : `<p>${selectedOnly ? t("No hay registros seleccionados.", "No records are selected.")
          : t("No hay registros para esta búsqueda.", "No records match this search.")}</p>`}
      ${selectedOnly ? "" : pageControls(page.total)}`}` : ""}`;
  }

  function accountIndex() {
    const accounts = new Map<string, Archive[]>();
    for (const archive of archives) {
      const key = JSON.stringify([archive.provider, archive.account.toLowerCase()]);
      const group = accounts.get(key);
      if (group) group.push(archive);
      else accounts.set(key, [archive]);
    }
    return `<nav class="archive-index" aria-labelledby="archive-index-title">
      <h2 id="archive-index-title">${t("Cuentas", "Accounts")} <span>${number(accounts.size)}</span></h2>
      ${[...accounts.values()].map((group, index) => {
        const { account, provider } = group[0];
        return `<section class="archive-account-group" aria-labelledby="archive-account-${index}-title">
          <header><span class="archive-provider">${providers[provider]}</span><h3 id="archive-account-${index}-title">${h(account)}</h3></header>
          <ul>${group.map(item => `<li><button type="button" class="archive-package" data-action="archive-open" data-id="${h(item.id)}"
            aria-current="${item.id === archiveId ? "true" : "false"}" aria-disabled="${busy}">
            ${icon("document")}<span><strong>${h(item.source)}</strong><small>${h(item.destination)}</small></span>
          </button></li>`).join("")}</ul>
        </section>`;
      }).join("")}
    </nav>`;
  }

  function archiveCoverage(archive: Archive) {
    const rows = categoryKeys.flatMap(key => {
      const state = archive.coverage?.[key];
      if (privateCategory(key) || !state) return [];
      const count = archive.categories[key] ?? 0;
      const label = count
        ? count === 1 ? t("1 registro guardado", "1 saved record")
          : t(`${number(count)} registros guardados`, `${number(count)} saved records`)
        : state === "available" ? t("Disponible para importar", "Available to import") : availability(state);
      return [`<div><dt>${h(name(key))}</dt>
        <dd>${h(label)}</dd></div>`];
    });
    return `<details class="archive-details archive-coverage" id="archive-coverage-${h(archive.id)}">
      <summary id="archive-coverage-heading-${h(archive.id)}">${t("Contenido de la exportación", "Export contents")}</summary>
      ${rows.length ? `<p class="field-note">${t("Categorías públicas del paquete original.", "Public categories in the original package.")}</p><dl>${rows.join("")}</dl>`
        : `<p class="field-note">${t("Revisa el archivo original para conocer todas sus categorías.", "Review the original file to see all its categories.")}</p>`}
      ${archive.fingerprint ? action("archive-continue", t("Ampliar importación", "Extend import"), "add", "secondary", `id="archive-continue" ${disabled()}`) : ""}
    </details>`;
  }

  function browse(archive: Archive) {
    const categories = categoryKeys.filter(key => (archive.categories[key] ?? 0) > 0);
    return `<section class="archive-browser" aria-labelledby="archive-current">
      <header class="archive-heading archive-browser-heading">
        <div><p class="archive-location">${icon("folder")}${h(archive.destination)}</p>
          <h2 id="archive-current">${h(archive.account)}</h2></div>
        <details class="archive-details archive-provenance" id="archive-source-${h(archive.id)}"><summary>${t("Procedencia", "Provenance")}</summary>
          <p>${h(archive.source)} · ${bytesLabel(archive.mediaBytes)} ${t("en copias", "in copies")}</p>
          <p>SHA-256 <code>${h(archive.fingerprint)}</code></p>
          ${categories.map(key => `<p>${name(key)} · ${h((archive.formats[key] ?? []).map(formatName).join(", "))}</p>`).join("")}
          ${action("archive-remove", archive.pendingRemoval ? t("Reintentar retirada", "Retry removal") : t("Retirar importación", "Remove import"), undefined, "secondary", `id="archive-remove" ${disabled()}`)}
        </details>
      </header>
      ${confirming ? `<section class="archive-confirm" aria-labelledby="archive-remove-title">
        <h3 id="archive-remove-title" tabindex="-1" aria-describedby="archive-remove-package archive-remove-effects">${t("Retirar importación", "Remove import")}</h3>
        <p id="archive-remove-package"><strong>${h(archive.source)}</strong> · ${bytesLabel(archive.mediaBytes)} ${t("en copias administradas", "in managed copies")}</p>
        <p id="archive-remove-effects">${t("Se borrarán el índice privado y las copias administradas de esta importación. Se conserva el archivo original.", "This removes the private index and managed copies for this import. The original export is preserved.")}</p>
        <div class="button-group">
        ${action("archive-remove-confirm", t("Retirar", "Remove"), undefined, "primary", disabled())}
        ${action("archive-cancel-confirm", t("Cancelar", "Cancel"), undefined, "secondary", disabled())}</div></section>` : ""}
      ${archive.pendingRemoval ? "" : `${archiveCoverage(archive)}<div class="archive-category-controls"><nav class="archive-tabs" aria-label="${t("Categorías del archivo", "Archive categories")}">
        ${categories.map(key => `<button type="button" data-action="archive-category" data-id="${key}" aria-pressed="${category === key}" aria-disabled="${busy}">
          ${icon(categoryIcons[key])}<span>${name(key)}</span><small>${number(archive.categories[key] ?? 0)}</small></button>`).join("")}
      </nav>${privateOpen ? action("archive-hide-private", t("Ocultar datos privados", "Hide private data"), "lock", "secondary") : ""}</div>
      ${mediaPreview ? mediaView(mediaPreview) : postAttachments ? attachmentView(postAttachments.post, postAttachments.page) :
        thread ? threadView(thread.anchor, thread.page) : recordList()}`}
    </section>`;
  }

  function render() {
    const archive = current();
    return `<div class="personal-archives">
      <header class="archive-heading archive-page-heading">
        <div class="archive-title-group"><span class="archive-mark">${icon("library")}</span><div>
          <h1 id="archive-title" tabindex="-1">${t("Archivos personales", "Personal archives")}</h1>
          <p>${icon("lock")}${t("Índice cifrado en este equipo", "Index encrypted on this device")}</p>
        </div></div>
        ${!adding ? action("archive-new", t("Añadir exportación", "Add export"), "add", "primary", disabled()) : ""}
      </header>
      ${busy ? `<div class="archive-actions"><span role="status">${t("Procesando archivo…", "Working on archive…")}</span>
        ${requestId ? action("archive-cancel", t("Cancelar", "Cancel")) : ""}</div>` : ""}
      ${error ? `<p id="archive-error" class="archive-error" role="alert" tabindex="-1">${h(error)}</p>` : ""}
      ${!loaded && !busy && error ? action("archive-retry", t("Reintentar", "Retry")) : ""}
      ${adding ? importForm() : ""}
      ${!adding && archives.length ? `<div class="archive-workspace">
        ${accountIndex()}
        ${archive ? browse(archive) : `<div class="archive-empty"><span class="archive-mark">${icon("document")}</span>
          <h2>${t("Elige una exportación", "Choose an export")}</h2>
          <p>${t("Abre un paquete del índice para explorar sus categorías.", "Open a package from the index to browse its categories.")}</p></div>`}
      </div>` : ""}
      ${loaded && !adding && !archives.length ? `<section class="archive-panel archive-empty">
        <span class="archive-mark">${icon("folder")}</span>
        <h2>${t("Aún no hay exportaciones importadas.", "No exports have been imported yet.")}</h2>
        <p>${t("Añade un ZIP o un archivo de exportación que ya tengas en el equipo.", "Add a ZIP or an export file you already have on this device.")}</p>
      </section>` : ""}
    </div>`;
  }

  async function open(id: string) {
    archiveId = id;
    confirming = false;
    const archive = current();
    const categories = categoryKeys.filter(key => (archive?.categories[key] ?? 0) > 0);
    resetRecords(archive?.pendingRemoval ? null : categories.find(item => !privateCategory(item)) ?? categories[0] ?? null);
    await read();
  }

  async function exportSelected() {
    if (busy || !category || !selected.size || privateCategory(category) && (!privateOpen || !privateExport)) return;
    const request = { id: archiveId, category, records: [...selected.keys()], consent: Boolean(privateExport) };
    const focused = document.activeElement?.closest("#archive-export, .archive-confirm");
    closePrivateExport();
    await run(async () => {
      const saved = await hooks.command<boolean>("personal_archive_export", request);
      if (saved) hooks.notify(t("Selección exportada.", "Selection exported."), "success");
    });
    if (focused && document.activeElement === document.body && visible && archiveId === request.id && category === request.category) {
      (document.getElementById("archive-error") ?? document.getElementById("archive-export"))?.focus();
    }
  }

  function closePrivateExport() {
    if (!privateExport) return;
    selectedOnly = privateExport.selectedOnlyBeforeReview;
    privateExport = null;
  }

  function cancelConfirmation() {
    const cancellingRemoval = confirming;
    confirming = false;
    closePrivateExport();
    hooks.render();
    document.getElementById(cancellingRemoval ? "archive-remove" : "archive-export")?.focus();
  }

  async function click(kind: string, button: HTMLElement) {
    if (!kind.startsWith("archive-")) return false;
    switch (kind) {
      case "archive-new":
        if (category && privateCategory(category)) resetRecords(category);
        else { discardMediaPreview(); postAttachments = null; }
        adding = true; error = ""; hooks.render(); document.getElementById("archive-provider")?.focus(); break;
      case "archive-continue": {
        const archive = current();
        if (busy || !archive?.fingerprint || archive.pendingRemoval) break;
        if (category && privateCategory(category)) resetRecords(category);
        else { discardMediaPreview(); postAttachments = null; }
        continuing = archive;
        provider = archive.provider;
        draft = {account: archive.account, destination: archive.destination, from: "", to: ""};
        adding = true; error = ""; hooks.render(); document.getElementById("archive-choose")?.focus();
        break;
      }
      case "archive-choose": await choose(); break;
      case "archive-review-range": await reviewRange(); break;
      case "archive-close-form": {
        const returnId = continuing?.id;
        if (continuing) draft = {account: "", destination: "", from: "", to: ""};
        continuing = null;
        adding = false; preview = null; rangeReview = null; included.clear(); error = ""; hooks.render();
        const coverage = returnId && document.getElementById(`archive-coverage-${returnId}`);
        if (coverage instanceof HTMLDetailsElement) coverage.open = true;
        const target = coverage ? document.getElementById("archive-continue")
          : document.querySelector<HTMLElement>('[data-action="archive-new"]');
        target?.focus({preventScroll: true});
        break;
      }
      case "archive-open": {
        const id = button.dataset.id;
        if (id && id !== archiveId && archives.some(item => item.id === id)) await run(() => open(id));
        break;
      }
      case "archive-retry": await load(); break;
      case "archive-cancel":
        if (requestId) await hooks.command("cancel_file_source_inspection", { requestId });
        break;
      case "archive-category": {
        const key = categoryKeys.find(item => item === button.dataset.id);
        if (key && key !== category) await run(async () => { resetRecords(key); await read(); });
        break;
      }
      case "archive-reveal":
        if (busy || !category || !privateCategory(category)) break;
        privateOpen = true;
        await run(async () => { await read(); });
        if (visible) document.getElementById("archive-query")?.focus({ preventScroll: true });
        break;
      case "archive-hide-private": {
        if (!category || !privateCategory(category)) break;
        resetRecords(category);
        error = "";
        hooks.render();
        const reveal = document.querySelector<HTMLElement>('[data-action="archive-reveal"]:enabled');
        (reveal ?? document.getElementById("archive-private-title"))?.focus({ preventScroll: true });
        break;
      }
      case "archive-previous": await run(async () => { offset = Math.max(0, offset - PAGE); await read(); }); break;
      case "archive-next": await run(async () => { offset += PAGE; await read(); }); break;
      case "archive-listening-view": {
        const view = listeningViews.find(view => view === button.dataset.id);
        if (category === "listening" && view && view !== listeningView) {
          await run(async () => { listeningView = view; offset = 0; result = null; selectedOnly = false; await read(); });
          document.querySelector<HTMLElement>(`[data-action="archive-listening-view"][data-id="${view}"]`)?.focus({ preventScroll: true });
        }
        break;
      }
      case "archive-listening-group": {
        const group = result?.listeningGroups?.groups.find(group => group.key === button.dataset.id);
        if (group) {
          await run(async () => { listeningSelection = { group, offset, search, applied: appliedSearch }; offset = 0; result = null; await read(); });
          document.getElementById("archive-listening-title")?.focus();
        }
        break;
      }
      case "archive-listening-back": {
        const previous = listeningSelection;
        if (previous) {
          await run(async () => { listeningSelection = null; offset = previous.offset; search = previous.search; appliedSearch = previous.applied; result = null; selectedOnly = false; await read(); });
          document.querySelector<HTMLElement>(`[data-action="archive-listening-group"][data-id="${CSS.escape(previous.group.key)}"]`)?.focus();
        }
        break;
      }
      case "archive-thread": {
        const anchor = visibleRows().find(row => row.id === button.dataset.id && row.hasThread)?.id;
        if (anchor && category === "posts" && current()?.provider === "x") await openThread(anchor);
        break;
      }
      case "archive-thread-back": {
        const anchor = thread?.anchor;
        thread = null;
        error = "";
        hooks.render();
        if (anchor) document.querySelector<HTMLElement>(`[data-action="archive-thread"][data-id="${CSS.escape(anchor)}"]`)?.focus();
        break;
      }
      case "archive-thread-previous":
        if (thread) await openThread(thread.anchor, Math.max(0, thread.page.offset - PAGE));
        break;
      case "archive-thread-next":
        if (thread) await openThread(thread.anchor, thread.page.offset + PAGE);
        break;
      case "archive-attachments": {
        const post = thread ? thread.page.posts.find(item => item.row.id === button.dataset.id)?.row
          : visibleRows().find(row => row.id === button.dataset.id);
        if (post?.attachmentCount && category === "posts") await openAttachments(post);
        break;
      }
      case "archive-attachments-back": backFromAttachments(); break;
      case "archive-attachments-previous":
        if (postAttachments) await openAttachments(postAttachments.post, Math.max(0, postAttachments.page.offset - PAGE));
        break;
      case "archive-attachments-next":
        if (postAttachments) await openAttachments(postAttachments.post, postAttachments.page.offset + PAGE);
        break;
      case "archive-remove":
        confirming = true; closePrivateExport(); hooks.render();
        document.getElementById("archive-remove-title")?.focus();
        break;
      case "archive-cancel-confirm": cancelConfirmation(); break;
      case "archive-remove-confirm": {
        if (!confirming || !current()) break;
        await run(async () => {
          const id = archiveId;
          resetRecords(null);
          confirming = false;
          try { await hooks.command("personal_archive_remove", { id }); }
          finally { await refreshList(); }
          archiveId = "";
          hooks.notify(t("Importación retirada.", "Import removed."), "success");
        });
        (document.getElementById("archive-error") ?? document.getElementById("archive-title"))?.focus();
      } break;
      case "archive-export":
        if (category && privateCategory(category) && privateOpen && selected.size && !busy) {
          privateExport ??= { selectedOnlyBeforeReview: selectedOnly };
          selectedOnly = true; hooks.render();
          document.getElementById("archive-export-title")?.focus();
        }
        else await exportSelected();
        break;
      case "archive-selected":
        if (!busy && (selected.size || selectedOnly)) {
          selectedOnly = !selectedOnly;
          privateExport = null;
          hooks.render();
          (document.getElementById("archive-selected") ?? document.getElementById("archive-query"))?.focus();
        }
        break;
      case "archive-export-confirm": await exportSelected(); break;
      case "archive-links": await run(async () => {
        const records = [...selected.values()].filter(row => row.link).map(row => row.id);
        const links = await hooks.command<string[]>("personal_archive_links", { id: archiveId, category, records });
        if (links.length) await hooks.prepareLinks(links);
      }); break;
      case "archive-media-preview": {
        const rows = postAttachments?.page.rows ?? visibleRows();
        const row = rows?.find(item => item.id === button.dataset.id);
        if (!busy && row?.media && visualMedia.test(row.media)) await openMedia(postAttachments ? { ...row, title: attachmentName(row) } : row);
        break;
      }
      case "archive-media-back": backFromMedia(); break;
      case "archive-copy": await run(async () => {
        if (await hooks.command<boolean>("personal_archive_copy_media", {
          id: archiveId, category: postAttachments ? "media" : category, record: button.dataset.id, consent: privateOpen,
        })) hooks.notify(t("Copia guardada.", "Copy saved."), "success");
      }); break;
      case "archive-match": {
        const id = archiveId;
        const record = button.dataset.id;
        if (!record) break;
        await run(async () => {
          const match = await hooks.command<ImportPreview>("personal_archive_match", { id, record });
          if (visible && archiveId === id && category === "playlists") hooks.openPlaylist(match, record);
        });
        break;
      }
    }
    return true;
  }

  function input(target: HTMLElement) {
    if (!(target instanceof HTMLInputElement)) return false;
    if (target.form?.id === "archive-import-form" && Object.hasOwn(draft, target.name)) {
      draft[target.name as keyof typeof draft] = target.value;
      if (target.name === "from" || target.name === "to") resetRangeReview();
      return true;
    }
    if (target.form?.id === "archive-search-form" && (target.name === "query" || target.name === "from" || target.name === "to")) {
      search = { ...search, [target.name]: target.value };
      return true;
    }
    return false;
  }

  async function change(target: HTMLElement) {
    if (target instanceof HTMLSelectElement && target.id === "archive-provider") {
      provider = target.value as Provider;
      preview = null;
      rangeReview = null;
      included.clear();
      error = "";
      hooks.render();
    } else if (target instanceof HTMLInputElement && target.name === "archive-category") {
      const key = preview?.categories.find(item => item.category === target.value && selectable(item))?.category;
      if (!key) return false;
      if (target.checked) included.add(key); else included.delete(key);
      if (!privateCategory(key)) resetRangeReview();
      syncImportSelection();
    } else if (target instanceof HTMLInputElement && target.name === "archive-record") {
      const row = visibleRows().find(item => item.id === target.value);
      if (row && target.checked && selected.size < 200) selected.set(row.id, row);
      if (!target.checked) selected.delete(target.value);
      privateExport = null;
      hooks.render();
      (document.querySelector<HTMLInputElement>(`input[name="archive-record"][value="${CSS.escape(target.value)}"]`)
        ?? document.getElementById("archive-selected"))?.focus({ preventScroll: true });
    } else return false;
    return true;
  }

  async function submit(form: HTMLFormElement) {
    if (form.id === "archive-search-form") {
      if (search.from && search.to && search.from > search.to) {
        error = t("La fecha inicial debe ser anterior o igual a la final.", "The start date must be on or before the end date.");
        hooks.render();
        document.getElementById("archive-search-from")?.focus();
        return true;
      }
      const filters = search;
      await run(async () => {
        if (!await read(filters, 0)) return;
        if (filters.from !== appliedSearch.from || filters.to !== appliedSearch.to) {
          selected.clear();
          privateExport = null;
        }
        selectedOnly = false;
        appliedSearch = filters;
        offset = 0;
      });
    } else if (form.id === "archive-import-form" && preview) {
      const fingerprint = preview.fingerprint;
      if (!included.size) {
        error = t("Elige al menos una categoría.", "Choose at least one category.");
        hooks.render();
        return true;
      }
      await run(async () => {
        requestId = Date.now() * 1000 + 401;
        hooks.render();
        const { archive, skippedFiles, reusedMedia = 0 } = await hooks.command<{ archive: Archive; skippedFiles: number; reusedMedia?: number }>("personal_archive_import", {
          requestId, selection: { ...draft, fingerprint, categories: publicSelection(),
            sensitive: [...included].filter(privateCategory) },
        });
        archives = [...archives.filter(item => item.id !== archive.id), archive];
        loaded = true;
        preview = null; rangeReview = null; adding = false; continuing = null; included.clear();
        draft = { account: "", destination: "", from: "", to: "" };
        await open(archive.id);
        const imported = skippedFiles
          ? t(`Exportación importada. Se omitieron ${number(skippedFiles)} archivos incompatibles.`, `Export imported. Skipped ${number(skippedFiles)} unsupported files.`)
          : t("Exportación importada.", "Export imported.");
        const reuse = reusedMedia === 1 ? t("Se reutilizó un archivo guardado.", "Reused one saved file.")
          : reusedMedia > 1 ? t(`Se reutilizaron ${number(reusedMedia)} archivos guardados.`, `Reused ${number(reusedMedia)} saved files.`) : "";
        hooks.notify([imported, reuse].filter(Boolean).join(" "), skippedFiles ? "info" : "success");
        if (visible) hooks.returnToHeading();
      });
    } else return false;
    return true;
  }

  function key(event: KeyboardEvent) {
    if (event.key !== "Escape" || busy || !(event.target instanceof HTMLElement)) return false;
    if (mediaPreview && event.target.closest(".archive-media-preview")) backFromMedia();
    else if (postAttachments && event.target.closest(".archive-attachments")) backFromAttachments();
    else if ((privateExport || confirming) && event.target.closest(".archive-confirm")) cancelConfirmation();
    else return false;
    return true;
  }

  return { render, load, leave, click, input, change, submit, key };
}
