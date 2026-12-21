import "./file-sources.css";
import { arxivCopies } from "./arxiv-copies";
import { escapeHtml as h, type Copy, type Job, type LibraryItem } from "./contracts";
import type { AudiobookChapter } from "./library-types";
import { librivoxLanguageLabel } from "./librivox-language";
import { searchKey } from "./presentation";
import { action, icon, option } from "./views-common";

let requestCounter = Date.now();
export function nextFileSourceRequest(): number { return ++requestCounter; }

type CloudProvider = "drive" | "onedrive" | "dropbox";
type SourceTab = "public" | "personal" | CloudProvider;
type CatalogSearch = "arxiv" | "librivox";
type CatalogLanguage = { id: number; name: string };
type ZenodoOrder = "source" | "largest" | "smallest";
type RemovedZenodoMark = { filename: string; reason: "missing" | "checksum" | "changed" };
export interface PublicAsset {
  id: string; sourceUrl: string; filename: string; mime: string; size: number | null;
  title: string; version: string | null; original: boolean; author: string | null;
  license: string | null; attribution: string | null; sha256: string | null;
  platform: string | null; architecture: string | null;
  publishedAt?: string | null;
  checksum?: string | null;
  audiobook?: AudiobookChapter | null;
}
interface PublicEntry { id: string; title: string; url: string; prerelease: boolean; publishedAt: string | null }
interface PublicPage {
  provider: keyof typeof publicNames; sourceUrl: string; title: string;
  description: string | null; rights: string | null; entries: PublicEntry[];
  assets: PublicAsset[]; nextCursor: string | null; warnings: string[];
  zenodo?: { recordId: string; familyId: string | null; version: string | null; versionsUrl: string | null };
}
export interface CloudSelection { provider: CloudProvider; accountId: string; id: string; exportMime: string | null; version: string | null }
interface CloudEntry {
  selection: CloudSelection; name: string; kind: "file" | "document" | "folder" | "shortcut";
  mime: string; size: number | null; location: string;
  exports: { mime: string; extension: string; label: string }[]; downloadable: boolean;
}
interface CloudPage { entries: CloudEntry[]; nextCursor: string | null; partial: boolean; warnings: string[] }
interface ConnectionStatus {
  provider: CloudProvider; configured: boolean; connected: boolean; accountId: string | null;
  scope: string; redirectUri: string;
}
interface FileSourceHooks {
  command<T>(name: string, args?: Record<string, unknown>): Promise<T>;
  library(): readonly LibraryItem[];
  refresh(): Promise<void>; render(): void; t: Copy;
  renderPersonal(): string; loadPersonal(): Promise<void>;
  notify(message: string, kind?: "info" | "success" | "error"): void;
  showError(error: unknown): void; folder(): string; chooseFolder?(): void; followSource?(url: string, kind: "github" | "publicSearch"): void;
}
const providers: { id: CloudProvider; name: string }[] = [
  { id: "drive", name: "Google Drive" }, { id: "onedrive", name: "OneDrive" }, { id: "dropbox", name: "Dropbox" },
];
function isZenodoHistory(page: PublicPage | null): boolean {
  return page?.provider === "zenodo" && page.sourceUrl.startsWith("https://zenodo.org/api/records?");
}
function isZenodoCommunity(page: PublicPage | null): boolean {
  return page?.provider === "zenodo" && page.sourceUrl.startsWith("https://zenodo.org/communities/");
}
function isLibrivoxLanguageBrowse(page: PublicPage | null): boolean {
  return page?.provider === "librivox" && page.sourceUrl.startsWith("https://librivox.org/search/?language_id=");
}
function isArxivFamily(page: PublicPage | null): boolean {
  return page?.provider === "arxiv" && page.sourceUrl.startsWith("https://arxiv.org/abs/") && !/v[1-9]\d*$/.test(page.sourceUrl);
}
function isCatalogSearch(page: PublicPage | null): boolean {
  return isZenodoHistory(page) || isZenodoCommunity(page) || Boolean(page && (page.provider === "arxiv" || page.provider === "librivox")
    && page.sourceUrl.startsWith(`https://${page.provider}.org/search/?`));
}
const publicNames = {
  github: "GitHub Releases", archive: "Internet Archive", commons: "Wikimedia Commons",
  arxiv: "arXiv", zenodo: "Zenodo", librivox: "LibriVox",
};
const searches: CatalogSearch[] = ["arxiv", "librivox"];
function isCloud(value: string): value is CloudProvider { return providers.some(provider => provider.id === value); }
function cloudName(provider: CloudProvider): string { return providers.find(value => value.id === provider)?.name ?? provider; }
function zenodoCopies(assets: readonly PublicAsset[], library: readonly LibraryItem[]): Map<string, LibraryItem> {
  const byId = new Map(assets.map(asset => [asset.id, asset]));
  const copies = new Map<string, LibraryItem>();
  for (const item of library) {
    const details = item.details;
    if (item.missing || !details?.contentId) continue;
    const asset = byId.get(details.contentId);
    if (!asset || (details.sourceVersion ?? null) !== asset.version
      || (details.sourceChecksum ?? null) !== (asset.checksum ?? null)
      || (asset.size !== null && item.size !== asset.size)) continue;
    const previous = copies.get(asset.id);
    if (!previous || previous.addedAt < item.addedAt) copies.set(asset.id, item);
  }
  return copies;
}
function librivoxCopies(bookId: string | undefined, library: readonly LibraryItem[]): Map<string, LibraryItem> {
  const copies = new Map<string, LibraryItem>();
  if (!bookId) return copies;
  for (const item of library) {
    if (item.kind === "audio" && !item.missing && item.details?.audiobook?.bookId === bookId && item.details.contentId) {
      if (!copies.has(item.details.contentId)) copies.set(item.details.contentId, item);
    }
  }
  return copies;
}
function fileSize(value: number | null, t: Copy): string {
  if (value === null) return t("Tamaño desconocido", "Size unknown");
  if (value < 1024) return `${value} B`;
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(1)} KiB`;
  if (value < 1024 ** 3) return `${(value / 1024 ** 2).toFixed(1)} MiB`;
  return `${(value / 1024 ** 3).toFixed(2)} GiB`;
}
function selectionSize(selected: readonly { size: number | null }[]) {
  return selected.reduce(({ bytes, unknown }, item) => ({
    bytes: bytes + (item.size ?? 0),
    unknown: unknown + (item.size === null ? 1 : 0),
  }), { bytes: 0, unknown: 0 });
}
function needsDatasetReview(size: ReturnType<typeof selectionSize>): boolean {
  return size.unknown > 0 || size.bytes >= 1024 ** 3;
}
function errorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error && typeof error.message === "string") return error.message;
  return "The source could not be opened.";
}

export function createFileSources(hooks: FileSourceHooks) {
  const { t } = hooks;
  let tab: SourceTab = "public";
  let url = "";
  let searchMode: CatalogSearch | null = null;
  const searchQueries: Record<CatalogSearch, string> = { arxiv: "", librivox: "" };
  let arxivField = "title";
  let language = "";
  let languages: CatalogLanguage[] = [];
  let loadingLanguages = false;
  let publicPage: PublicPage | null = null;
  let queuedResearch: { url: string; selected: number; jobs: Job[] } | null = null;
  const publicTrail: { page: PublicPage; label: string; restore(): void }[] = [];
  let returnToSource: { label: string; restore(): void } | null = null;
  let cloudPage: CloudPage | null = null;
  let connections: ConnectionStatus[] | null = null;
  let connectionEditor: CloudProvider | null = null;
  let collection = "";
  let filter: "all" | "original" | "derivative" = "all";
  let localCopyFilter: "all" | "saved" | "missing" = "all";
  let zenodoOrder: ZenodoOrder = "source";
  let reader = "";
  let chapterLanguage = "";
  let query = "";
  let publicSelectionReview = false;
  let zenodoReviewStale = false;
  let zenodoReviewUpdate: { kept: number; removed: RemovedZenodoMark[] } | null = null;
  let busy: "inspect" | "verify" | "queue" | "connect" | "configure" | "revoke" | null = null;
  let checkedCopy: { id: string; matches: boolean } | null = null;
  let arxivDetails: { id: string; page: PublicPage } | null = null;
  let error = "";
  let activeRequest = 0;
  let folder: string | null = null;
  let sharedUrl: string | null = null;
  let trail: { id: string | null; name: string }[] = [];
  const publicSelected = new Map<string, PublicAsset>();
  const cloudSelected = new Map<string, CloudEntry>();
  const exports = new Map<string, string>();
  function clearPublicSelection() { publicSelected.clear(); publicSelectionReview = false; zenodoReviewStale = false; zenodoReviewUpdate = null; checkedCopy = null; arxivDetails = null; }
  function clearSelection() { clearPublicSelection(); cloudSelected.clear(); exports.clear(); }
  function rememberPublicPage(page: PublicPage, label: string, focus: string) {
    const previous = {
      searchMode, query, filter, localCopyFilter, zenodoOrder, reader, chapterLanguage, publicSelectionReview,
      zenodoReviewStale, zenodoReviewUpdate, checkedCopy, arxivDetails, selected: [...publicSelected],
    };
    publicTrail.push({ page, label, restore() {
      publicPage = page;
      url = page.sourceUrl;
      error = "";
      searchMode = previous.searchMode;
      query = previous.query;
      filter = previous.filter;
      localCopyFilter = previous.localCopyFilter;
      zenodoOrder = previous.zenodoOrder;
      reader = previous.reader;
      chapterLanguage = previous.chapterLanguage;
      publicSelectionReview = previous.publicSelectionReview;
      zenodoReviewStale = previous.zenodoReviewStale;
      zenodoReviewUpdate = previous.zenodoReviewUpdate;
      checkedCopy = previous.checkedCopy;
      arxivDetails = previous.arxivDetails;
      publicSelected.clear();
      for (const [id, asset] of previous.selected) publicSelected.set(id, asset);
      hooks.render();
      document.querySelector<HTMLElement>(focus)?.focus();
    } });
  }
  function focusPublicResult() {
    (document.querySelector<HTMLElement>(".file-source-result-heading h2[tabindex='-1']")
      ?? document.querySelector<HTMLElement>('[data-action="file-source-back-results"]'))?.focus();
  }
  function canReviewPublicSelection() {
    return tab === "public" && publicPage !== null && publicPage.assets.length > 0
      && (publicPage.provider === "zenodo" || publicPage.provider === "librivox" || isArxivFamily(publicPage));
  }
  function matchesCopyFilter(hasCopy: boolean) {
    return localCopyFilter === "all" || hasCopy === (localCopyFilter === "saved");
  }
  function status(provider: CloudProvider) { return connections?.find(value => value.provider === provider); }
  async function loadConnections() {
    error = "";
    try { connections = await hooks.command<ConnectionStatus[]>("cloud_status"); }
    catch (failure) { error = errorMessage(failure); }
    hooks.render();
  }
  async function perform(kind: NonNullable<typeof busy>, operation: (requestId: number) => Promise<void>) {
    if (busy) return false;
    const requestId = nextFileSourceRequest();
    activeRequest = requestId; busy = kind; error = ""; hooks.render();
    try { await operation(requestId); }
    catch (failure) { if (activeRequest === requestId) error = errorMessage(failure); }
    finally { if (activeRequest === requestId) { busy = null; hooks.render(); } }
    return activeRequest === requestId;
  }

  function cancelInspection() {
    const requestId = activeRequest;
    activeRequest = ++requestCounter;
    busy = null;
    return hooks.command("cancel_file_source_inspection", { requestId });
  }

  function leave() {
    if (busy === "verify") void cancelInspection().catch(() => {});
  }
  async function inspectPublic(cursor: string | null = null, showMissingChapters = false) {
    const input = publicPage && cursor ? publicPage.sourceUrl : url.trim();
    if (!cursor && !busy) { publicPage = null; clearPublicSelection(); }
    return perform("inspect", async requestId => {
      const page = await hooks.command<PublicPage>("public_source_inspect", { url: input, cursor, requestId });
      if (activeRequest !== requestId) return;
      if (cursor && publicPage?.sourceUrl === page.sourceUrl) {
        const known = new Set(publicPage.assets.map(value => value.id));
        const knownEntries = new Set(publicPage.entries.map(value => value.id));
        publicPage = { ...page, assets: [...publicPage.assets, ...page.assets.filter(value => !known.has(value.id))], entries: [...publicPage.entries, ...page.entries.filter(value => !knownEntries.has(value.id))] };
      } else {
        publicPage = page;
        clearPublicSelection();
        localCopyFilter = showMissingChapters && page.provider === "librivox" ? "missing" : "all";
        zenodoOrder = "source";
        query = ""; filter = "all"; reader = ""; chapterLanguage = "";
        const catalog = publicTrail.at(-1)?.page ?? null;
        if (page.provider === "librivox" && catalog && isLibrivoxLanguageBrowse(catalog)) {
          const language = catalog.title.replace(/^LibriVox · /, "");
          if (page.assets.some(asset => asset.audiobook?.language === language)) chapterLanguage = language;
        }
      }
      url = page.sourceUrl;
    });
  }

  async function refreshZenodoSelection() {
    if (publicPage?.provider !== "zenodo") return;
    const sourceUrl = publicPage.sourceUrl;
    const previous = new Map(publicSelected);
    await perform("inspect", async requestId => {
      const page = await hooks.command<PublicPage>("public_source_inspect", {
        url: sourceUrl, cursor: null, requestId, reviewedIds: [...previous.keys()],
      });
      if (activeRequest !== requestId) return;
      publicPage = page;
      url = page.sourceUrl;
      clearPublicSelection();
      if (page.provider !== "zenodo" || page.sourceUrl !== sourceUrl) return;
      const current = new Map(page.assets.map(asset => [asset.id, asset]));
      const removed: RemovedZenodoMark[] = [];
      for (const [id, old] of previous) {
        const asset = current.get(id);
        if (asset && old.checksum && asset.checksum === old.checksum
          && asset.filename === old.filename && asset.version === old.version && asset.size === old.size) {
          publicSelected.set(id, asset);
        } else {
          removed.push({filename: old.filename, reason: !asset ? "missing" : !old.checksum || !asset.checksum ? "checksum" : "changed"});
        }
      }
      query = "";
      localCopyFilter = "all";
      zenodoReviewUpdate = { kept: publicSelected.size, removed };
    });
    if (zenodoReviewStale) document.querySelector<HTMLElement>('[data-action="file-source-queue"]')?.focus();
    else if (zenodoReviewUpdate) document.getElementById("zenodo-refreshed-selection")?.focus();
    else focusPublicResult();
  }
  async function browseCloud(cursor: string | null = null) {
    if (tab === "public") return;
    const provider = tab;
    if (!cursor && !busy) cloudPage = null;
    await perform("inspect", async requestId => {
      const page = await hooks.command<CloudPage>("cloud_browse", { provider, folder, cursor, sharedUrl, requestId });
      if (activeRequest !== requestId) return;
      if (cursor && cloudPage) {
        const known = new Set(cloudPage.entries.map(value => value.selection.id));
        cloudPage = { ...page, entries: [...cloudPage.entries, ...page.entries.filter(value => !known.has(value.selection.id))] };
      } else { cloudPage = page; query = ""; }
    });
  }
  function warningList(warnings: string[]): string {
    return warnings.length ? `<ul class="file-source-warnings">${warnings.map(warning => `<li>${h(warning)}</li>`).join("")}</ul>` : "";
  }
  async function loadLibrivoxLanguages() {
    if (languages.length || loadingLanguages) return;
    loadingLanguages = true;
    try {
      const options = await hooks.command<CatalogLanguage[]>("librivox_catalog_languages", {});
      if (Array.isArray(options)) {
        languages = options;
        if (!languages.some(option => option.name === language)) language = "";
      }
    } catch { /* Searching by title can still use a manually entered catalog language. */ }
    finally {
      loadingLanguages = false;
      if (tab === "public" && searchMode === "librivox" && document.getElementById("file-source-language")) hooks.render();
    }
  }
  function librivoxLanguage(disabled: string): string {
    if (loadingLanguages) {
      return `<select id="file-source-language" disabled><option>${t("Cargando idiomas…", "Loading languages…")}</option></select>`;
    }
    if (!languages.length) {
      return `<input id="file-source-language" value="${h(language)}" maxlength="80" placeholder="Spanish" ${disabled}>`;
    }
    const choices = languages.map(({ name }) => ({ name, label: displayLibrivoxLanguage(name) }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return `<select id="file-source-language" ${disabled}>${option("", t("Cualquier idioma", "Any language"), language)}
      ${choices.map(({ name, label }) => option(name, label, language)).join("")}</select>`;
  }
  function displayLibrivoxLanguage(name: string): string {
    return librivoxLanguageLabel(name, t);
  }
  function catalogSearch(): string {
    const disabled = busy ? "disabled" : "";
    return `<div class="file-source-catalog"><div class="button-group" role="group" aria-label="${t("Búsqueda en catálogos", "Catalog search")}">
      ${searches.map(id => `<button class="button secondary" type="button" data-action="file-source-search-mode" data-id="${id}" aria-expanded="${searchMode === id}" aria-controls="file-source-catalog-form" ${disabled}>${icon("search")}${publicNames[id]}</button>`).join("")}
    </div>${searchMode ? `<form id="file-source-catalog-form" class="file-source-catalog-form" aria-label="${t("Buscar en ", "Search in ") + publicNames[searchMode]}">
      ${searchMode === "arxiv" ? `<label>${t("Buscar por", "Search by")}<select id="file-source-arxiv-field" ${disabled}>${option("title", t("Título", "Title"), arxivField)}${option("author", t("Autor", "Author"), arxivField)}${option("category", t("Categoría", "Category"), arxivField)}</select></label>` : ""}
      <label>${searchMode === "arxiv" ? t("Consulta", "Query") : t("Inicio del título", "Beginning of title")}<input id="file-source-catalog-query" type="search" value="${h(searchQueries[searchMode])}" ${searchMode === "arxiv" || !languages.length ? "required" : ""} maxlength="160" ${disabled}></label>
      ${searchMode === "librivox" ? `<label>${t("Idioma", "Language")}${librivoxLanguage(disabled)}</label>` : ""}
      <button type="submit" class="button primary" ${disabled}>${t("Buscar", "Search")}</button>
    </form>${searchMode === "librivox" && languages.length ? `<p class="field-note">${t("Deja el título vacío para explorar las ediciones recientes de un idioma.", "Leave the title blank to browse recent editions in one language.")}</p>` : ""}` : `<div id="file-source-catalog-form" hidden></div>`}</div>`;
  }
  function matchesPublicFilter(asset: PublicAsset): boolean {
    const language = asset.audiobook?.language ?? "";
    return (filter === "all" || asset.original === (filter === "original"))
      && (!reader || asset.audiobook?.reader === reader)
      && (!chapterLanguage || language === chapterLanguage)
      && `${asset.filename} ${asset.title} ${asset.mime} ${asset.version ?? ""} ${asset.audiobook?.reader ?? ""} ${language} ${displayLibrivoxLanguage(language)}`.toLowerCase().includes(query.toLowerCase());
  }
  function orderZenodoFiles(assets: PublicAsset[]): PublicAsset[] {
    if (zenodoOrder === "source") return assets;
    const direction = zenodoOrder === "largest" ? -1 : 1;
    return assets.slice().sort((left, right) => {
      if (left.size === null) return right.size === null ? 0 : 1;
      if (right.size === null) return -1;
      return direction * (left.size - right.size);
    });
  }
  function readerFilter(assets: PublicAsset[], reviewing: boolean): string {
    const credits = [...new Set(assets.map(asset => asset.audiobook?.reader ?? "").filter(Boolean))];
    if (credits.length < 2) return "";
    return `<select id="file-source-reader" aria-label="${t("Lectura", "Narration")}" ${reviewing ? "disabled" : ""}>
      ${option("", t("Todas las lecturas", "All narrations"), reader)}
      ${credits.map(credit => option(credit, credit, reader)).join("")}
    </select>`;
  }
  function chapterLanguageFilter(assets: PublicAsset[], reviewing: boolean): string {
    const languages = new Set(assets.map(asset => asset.audiobook?.language ?? ""));
    if (languages.size < 2 && !chapterLanguage) return "";
    const choices = [...languages].filter(Boolean)
      .map(name => ({ name, label: displayLibrivoxLanguage(name) }))
      .sort((a, b) => a.label.localeCompare(b.label));
    return `<select id="file-source-chapter-language" aria-label="${t("Idioma del capítulo", "Chapter language")}" ${reviewing ? "disabled" : ""}>
      ${option("", t("Todos los idiomas", "All languages"), chapterLanguage)}
      ${choices.map(({ name, label }) => option(name, label, chapterLanguage)).join("")}
    </select>`;
  }
  function publicDescription(): string {
    if (!publicPage?.description) return "";
    const paragraph = `<p class="file-source-description">${h(publicPage.description)}</p>`;
    if (isCatalogSearch(publicPage)) return paragraph;
    const summary = publicPage.provider === "arxiv" ? isArxivFamily(publicPage)
      ? t("Resumen de la versión más reciente", "Latest version abstract") : t("Resumen del artículo", "Article abstract")
      : publicPage.provider === "librivox" ? t("Detalles de la edición", "Edition details")
      : publicPage.provider === "zenodo" ? t("Descripción del registro", "Record description") : "";
    return summary ? `<details class="file-source-abstract"><summary>${summary}</summary>${paragraph}</details>` : paragraph;
  }
  function zenodoSummary(): string {
    const record = publicPage?.zenodo;
    if (!record) return "";
    const metadata = [record.version && t(`Versión ${record.version}`, `Version ${record.version}`),
      t(`Registro ${record.recordId}`, `Record ${record.recordId}`), record.familyId && t(`Familia ${record.familyId}`, `Family ${record.familyId}`)];
    return `<p class="field-note">${h(metadata.filter(Boolean).join(" · "))}</p>`;
  }
  function publicRows(visible: PublicAsset[], reviewing: boolean, localChapters: ReadonlyMap<string, LibraryItem>, copies: ReadonlyMap<string, LibraryItem> | null): string {
    if (isZenodoCommunity(publicPage)) return "";
    if (isZenodoHistory(publicPage)) return publicPage?.entries.length ? "" : `<p class="file-source-empty">${t("Zenodo no devolvió versiones públicas para esta familia.", "Zenodo returned no public versions for this family.")}</p>`;
    if (!publicPage || !publicPage.assets.length && publicPage.entries.length) return "";
    const { provider, rights } = publicPage;
    const research = provider === "arxiv" || provider === "librivox" || provider === "zenodo";
    const group = provider === "arxiv" ? reviewing ? t("Versiones seleccionadas", "Selected versions") : t("Versiones del PDF", "PDF versions")
      : provider === "librivox" ? reviewing ? t("Capítulos seleccionados", "Selected chapters") : t("Capítulos", "Chapters")
      : reviewing ? t("Archivos seleccionados", "Selected files") : t("Archivos disponibles", "Available files");
    const empty = reviewing ? provider === "librivox" ? t("No hay capítulos seleccionados.", "No chapters are selected.") : t("No hay archivos seleccionados.", "No files are selected.")
      : provider === "librivox" ? publicPage.nextCursor
        ? t("Ningún capítulo cargado coincide con los filtros.", "No loaded chapters match these filters.")
        : t("No hay capítulos con estos filtros.", "No chapters match these filters.")
        : t("No hay archivos con este filtro.", "No files match this filter.");
    const markVisible = !reviewing && isArxivFamily(publicPage) && copies && publicPage.assets.length
      ? action("file-source-select-arxiv-missing", t("Marcar versiones sin copia", "Select versions without a copy"), "list", "quiet",
        busy || publicSelected.size >= 199 || !visible.some(asset => !copies.has(asset.id) && !publicSelected.has(asset.id)) ? "disabled" : "")
      : !reviewing && provider === "zenodo" && copies && publicPage.assets.length
      ? action("file-source-select-zenodo-missing", t("Marcar archivos sin copia", "Select files without a copy"), "list", "quiet",
        busy || publicSelected.size >= 199 || !visible.some(asset => !copies.has(asset.id) && !publicSelected.has(asset.id)) ? "disabled" : "")
      : provider === "librivox" && !reviewing && visible.length
        ? action("file-source-select-chapters", localCopyFilter === "missing"
          ? t("Marcar capítulos sin copia", "Select chapters without a copy") : t("Seleccionar capítulos visibles", "Select visible chapters"),
          "list", "quiet", busy || publicSelected.size >= 199 || visible.every(asset => publicSelected.has(asset.id)) ? "disabled" : "") : "";
    const sectionHeading = research ? `<div class="file-source-list-heading"><h3>${group}</h3>${markVisible}</div>` : "";
    return `${sectionHeading}<div class="file-source-list${research ? " file-source-research-list" : ""}" role="group" aria-label="${group}">${visible.map((asset, index) => {
      const chapter = asset.audiobook;
      const version = provider === "arxiv" ? asset.version?.match(/^v(\d+)$/)?.[1] : undefined;
      const title = chapter ? asset.title : version ? `${t("Versión", "Version")} ${version}` : asset.filename;
      const name = chapter ? `${t("Capítulo", "Chapter")} ${chapter.chapter} · ${title}` : version ? `${title} · ${asset.filename}` : "";
      const metadata = [version ? asset.filename : chapter ? null : asset.mime, chapter || version ? null : asset.version, asset.publishedAt, chapter?.reader, chapter?.language && displayLibrivoxLanguage(chapter.language), asset.platform, asset.architecture].filter(Boolean).join(" · ");
      const family = Boolean(version && isArxivFamily(publicPage));
      const license = family ? asset.license
        ? t(`Licencia indicada: ${asset.license}`, `Reported license: ${asset.license}`)
        : t("Licencia sin indicar", "License not reported") : "";
      const attribution = [asset.author, license || (research && rights === asset.license ? null : asset.license)].filter(Boolean).join(" · ");
      const checked = publicSelected.has(asset.id);
      const saved = chapter ? localChapters.get(asset.id) : version || provider === "zenodo" ? copies?.get(asset.id) : undefined;
      const localChapterId = chapter && saved ? `file-source-local-chapter-${index}` : "";
      const row = `<label class="file-source-row ${checked ? "is-selected" : ""}">
        <input type="checkbox" data-file-source-select="${h(asset.id)}" ${name ? `aria-label="${h(name)}"` : ""} ${localChapterId ? `aria-describedby="${localChapterId}"` : ""} ${checked ? "checked" : ""} ${busy || publicSelected.size >= 199 && !checked ? "disabled" : ""}>
        <span class="file-source-file-icon" aria-hidden="true">${chapter ? String(chapter.chapter).padStart(2, "0") : icon(asset.mime.startsWith("image/") ? "image" : asset.mime.startsWith("audio/") ? "audio" : "file")}</span>
        <span class="file-source-row-main"><strong>${h(title)}</strong>${metadata ? `<small>${h(metadata)}</small>` : ""}${provider === "archive" ? `<small>${asset.original ? t("Original", "Original") : t("Derivado", "Derivative")}</small>` : ""}${attribution ? `<small>${h(attribution)}</small>` : ""}${asset.checksum || asset.sha256 ? `<small class="file-source-checksum" title="${h(asset.checksum ?? asset.sha256 ?? "")}">${h(asset.checksum ?? `sha256:${asset.sha256}`)}</small>` : ""}</span>
        ${saved || family ? "" : `<span class="file-source-size">${h(fileSize(asset.size, t))}</span>`}</label>`;
      if (!saved && !family) return row;
      const details = arxivDetails?.id === asset.id ? arxivDetails.page : null;
      const detailsLabel = t(`Ficha de la versión ${version}`, `Version ${version} details`);
      const detailsId = `arxiv-version-details-${index}`;
      const copyAction = !saved ? "" : chapter
        ? action("open-audiobook", t("Ver capítulo en Estantería", "View chapter in Bookshelf"), "library", "quiet",
          `data-id="${h(chapter.bookId)}" data-chapter-id="${h(saved.id)}" aria-label="${h(t(`Ver capítulo ${chapter.chapter} en Estantería`, `View chapter ${chapter.chapter} in Bookshelf`))}" ${busy ? "disabled" : ""}`)
        : version
        ? action("open-arxiv-copy", t("Abrir copia", "Open copy"), "arrow", "quiet", `data-id="${h(saved.id)}" aria-label="${h(t(`Abrir copia de la versión ${version}`, `Open copy of version ${version}`))}"`)
        : action("reveal-media", t("Mostrar carpeta", "Show folder"), "folder", "quiet", `data-id="${h(saved.id)}" aria-label="${h(t(`Mostrar carpeta de ${asset.filename}`, `Show folder for ${asset.filename}`))}"`);
      return `<div class="file-source-saved-row">${row}<div class="file-source-saved-copy">
        <span ${localChapterId ? `id="${localChapterId}"` : ""}>${saved ? `${t("En Biblioteca", "In Library")} · ${h(fileSize(saved.size, t))}` : h(fileSize(asset.size, t))}</span>
        <div class="button-group">${family ? action("file-source-arxiv-details", t("Ver ficha", "View details"), "document", "quiet",
          `data-id="${h(asset.id)}" aria-label="${h(detailsLabel)}" aria-expanded="${Boolean(details)}" ${details ? `aria-controls="${detailsId}"` : ""} ${busy ? "disabled" : ""}`) : ""}${copyAction}${saved && provider === "zenodo" && asset.checksum
          ? action("verify-zenodo-copy", t("Verificar copia", "Verify copy"), "check", "quiet",
            `data-id="${h(saved.id)}" aria-label="${h(t(`Verificar copia de ${asset.filename}`, `Verify copy of ${asset.filename}`))}" ${busy ? "disabled" : ""}`)
          : ""}</div>
        ${checkedCopy && checkedCopy.id === saved?.id ? `<span role="status" class="file-source-check-result">${checkedCopy.matches
          ? t("El checksum coincide.", "The checksum matches.") : t("El checksum es distinto.", "The checksum differs.")}</span>` : ""}
      </div>${details ? `<section id="${detailsId}" class="file-source-version-details" aria-label="${h(detailsLabel)}" tabindex="-1">
        <div><h4>${h(details.title)}</h4>${action("file-source-arxiv-close", t("Cerrar ficha", "Close details"), "close", "quiet", `data-id="${h(asset.id)}"`)}</div>
        <p class="field-note">${h([asset.id, details.assets[0]?.author, details.assets[0]?.publishedAt].filter(Boolean).join(" · "))}</p>
        <p class="field-note">${h(details.rights ? t(`Licencia indicada: ${details.rights}`, `Reported license: ${details.rights}`) : t("Licencia sin indicar", "License not reported"))}</p>
        <p>${h(details.description ?? t("arXiv no ha facilitado un resumen para esta versión.", "arXiv did not provide an abstract for this version."))}</p>
      </section>` : ""}</div>`;
    }).join("") || `<p class="file-source-empty">${empty}</p>`}</div>`;
  }
  function cloudRows(): string {
    if (!cloudPage) return "";
    const visible = cloudPage.entries.filter(entry => entry.name.toLowerCase().includes(query.toLowerCase()));
    return `<div class="file-source-list" role="group" aria-label="${t("Archivos de la cuenta", "Account files")}">${visible.map(entry => {
      const id = entry.selection.id;
      const isFolder = entry.kind === "folder";
      const exportMime = exports.get(id) ?? entry.selection.exportMime ?? entry.exports[0]?.mime ?? "";
      if (isFolder) return `<div class="file-source-row is-folder"><span></span><span class="file-source-file-icon">${icon("folder")}</span><button type="button" class="file-source-folder" data-action="file-source-folder" data-id="${h(id)}" ${busy ? "disabled" : ""}><strong>${h(entry.name)}</strong><small>${h(entry.location)} · ${t("Abrir carpeta", "Open folder")}</small></button>${action("file-source-folder-preview", t("Revisar lote", "Review batch"), "list", "quiet", `data-id="${h(id)}" ${busy ? "disabled" : ""}`)}</div>`;
      return `<div class="file-source-row ${cloudSelected.has(id) ? "is-selected" : ""}"><input type="checkbox" data-cloud-source-select="${h(id)}" aria-label="${h(t("Seleccionar ", "Select ") + entry.name)}" ${cloudSelected.has(id) ? "checked" : ""} ${busy || !entry.downloadable || cloudSelected.size >= 200 && !cloudSelected.has(id) ? "disabled" : ""}><span class="file-source-file-icon">${icon("file")}</span><div class="file-source-row-main"><strong>${h(entry.name)}</strong><small>${h(entry.mime)}${entry.location ? ` · ${h(entry.location)}` : ""}</small>${entry.exports.length ? `<label class="file-source-export">${t("Exportar como", "Export as")}<select data-cloud-source-export="${h(id)}" ${busy ? "disabled" : ""}>${entry.exports.map(format => option(format.mime, format.label, exportMime)).join("")}</select></label>` : `<small>${entry.kind === "document" ? t("Documento nativo sin exportación disponible", "Native document with no available export") : entry.kind === "shortcut" ? t("Acceso directo; no se explora automáticamente", "Shortcut; not explored automatically") : t("Archivo original", "Original file")}</small>`}${!entry.downloadable ? `<small>${t("Sin descarga autorizada disponible", "No authorized download available")}</small>` : ""}</div><span class="file-source-size">${h(fileSize(entry.size, t))}</span></div>`;
    }).join("") || `<p class="file-source-empty">${query ? t("No hay archivos con este filtro.", "No files match this filter.") : t("Esta ubicación no contiene archivos accesibles.", "This location has no accessible files.")}</p>`}</div>`;
  }
  function selectionFooter(): string {
    const selected = tab === "public" ? [...publicSelected.values()] : [...cloudSelected.values()];
    if (tab === "public" ? !publicPage?.assets.length && !zenodoReviewUpdate : !cloudPage) return "";
    const size = selectionSize(selected);
    const known = size.unknown < selected.length ? fileSize(size.bytes, t) : "";
    const unknown = size.unknown ? size.unknown === 1
      ? t("1 archivo sin tamaño publicado", "1 file without a published size")
      : t(`${size.unknown} archivos sin tamaño publicado`, `${size.unknown} files without a published size`) : "";
    const total = [known, unknown].filter(Boolean).join(" + ");
    const review = tab === "public" && publicPage?.provider === "zenodo" && needsDatasetReview(size);
    const stale = tab === "public" && zenodoReviewStale;
    const queueLabel = busy === "queue" ? t("Añadiendo…", "Adding…")
      : stale ? t("Actualizar archivos", "Refresh files")
      : review && !publicSelectionReview ? t("Revisar descarga", "Review download")
      : review ? t("Confirmar descarga", "Confirm download")
      : t("Añadir a Descargas", "Add to Downloads");
    return `<div class="file-source-selection">
      ${researchQueueResult()}
      <div class="file-source-selection-title"><strong>${selected.length} ${t(selected.length === 1 ? "seleccionado" : "seleccionados", "selected")}</strong>
        <span>${selected.length ? h(total) : t("Selecciona los archivos que quieras conservar", "Select the files you want to keep")}</span>
        ${selected.length ? action("file-source-clear", t("Quitar selección", "Clear selection"), undefined, "quiet", busy ? "disabled" : "") : ""}
      </div>
      <label>${t("Colección, opcional", "Collection, optional")}<input id="file-source-collection" value="${h(collection)}" maxlength="120" placeholder="${t("Sin colección", "No collection")}" ${busy ? "disabled" : ""}></label>
      <div class="file-source-destination"><span>${t("Destino", "Destination")}</span><strong title="${h(hooks.folder())}">${h(hooks.folder())}</strong>
        ${hooks.chooseFolder ? action("file-source-destination", t("Cambiar", "Change"), "folder", "quiet", busy ? "disabled" : "") : ""}
      </div>
      ${stale ? `<p class="field-note" role="alert">${t("La selección ya no coincide con la ficha guardada. Actualiza la lista para revisar qué archivos siguen siendo los mismos.", "The selection no longer matches the saved record. Refresh the list to check which files are unchanged.")}</p>`
        : zenodoReviewUpdate ? `<p id="zenodo-refreshed-selection" class="field-note" role="status" tabindex="-1">${t(
          `Selección actualizada · ${zenodoReviewUpdate.kept} de ${zenodoReviewUpdate.kept + zenodoReviewUpdate.removed.length} marcas conservadas`,
          `Selection refreshed · ${zenodoReviewUpdate.kept} of ${zenodoReviewUpdate.kept + zenodoReviewUpdate.removed.length} selections kept`)}</p>
        ${zenodoReviewUpdate.removed.length ? `<details id="zenodo-removed-marks">
          <summary>${t("Ver marcas retiradas", "Show removed selections")}</summary>
          <ul ${zenodoReviewUpdate.removed.length > 4 ? 'tabindex="0"' : ""}>${zenodoReviewUpdate.removed.map(({filename, reason}) => `<li><strong>${h(filename)}</strong>
            <span>${reason === "missing" ? t("Ya no figura en el registro", "No longer listed in the record")
              : reason === "checksum" ? t("Sin checksum para comprobar la coincidencia", "No checksum to verify the match")
              : t("Cambiaron los datos del archivo", "File details changed")}</span></li>`).join("")}</ul>
        </details>` : ""}` : ""}
      ${action("file-source-queue", queueLabel, stale ? "retry" : review && !publicSelectionReview ? "list" : "downloads", "primary", busy || !selected.length && !stale ? "disabled" : "")}
    </div>`;
  }
  function researchQueueResult(): string {
    if (tab !== "public" || !queuedResearch || queuedResearch.url !== publicPage?.sourceUrl) return "";
    const { jobs, selected } = queuedResearch;
    const [first] = jobs;
    const count = jobs.length;
    const heading = count === 1 ? t("1 archivo añadido a Descargas", "1 file added to Downloads")
      : t(`${count} archivos añadidos a Descargas`, `${count} files added to Downloads`);
    const inspect = (job: Job) => action("inspect-job", t("Ver en Descargas", "View in Downloads"), "arrow", "quiet",
      `data-id="${h(job.id)}" data-focus-inspector aria-label="${h(t(`Ver en Descargas · ${job.title}`, `View in Downloads · ${job.title}`))}"`);
    return `<section class="file-source-queue-result" aria-labelledby="file-source-queue-title">
      <div><h3 id="file-source-queue-title" tabindex="-1">${heading}</h3>
        <p class="field-note">${count < selected ? `${t(`De ${selected} seleccionados`, `From ${selected} selected`)} · ` : ""}${h(first.folder)}</p></div>
      ${count === 1 ? inspect(first) : `<details><summary>${t("Ver trabajos añadidos", "Show queued jobs")}</summary>
        <ul>${jobs.map(job => `<li><span>${h(job.title)}</span>${inspect(job)}</li>`).join("")}</ul>
      </details>`}
    </section>`;
  }
  function connectionCard(provider: CloudProvider): string {
    const connection = status(provider);
    const editing = connectionEditor === provider;
    const description = !connection ? t("Estado sin comprobar", "Status not checked") : connection.connected ? t("Cuenta conectada", "Account connected") : connection.configured ? t("Aplicación configurada · autorización pendiente", "App configured · authorization needed") : t("Requiere una aplicación OAuth propia", "Your OAuth app is required");
    return `<section class="cloud-connection"><div class="cloud-connection-heading"><div><h3>${h(cloudName(provider))}</h3><p>${description}</p></div><span class="file-source-status">${connection?.connected ? t("Conectado", "Connected") : connection?.configured ? t("Sin autorizar", "Not authorized") : t("Sin configurar", "Not configured")}</span></div>${connection ? `<p class="field-note">${t("Permisos de lectura solicitados", "Requested read permissions")}: <span class="cloud-scope">${h(connection.scope)}</span></p>` : ""}<div class="button-group">${action("cloud-connect", t("Autorizar en el navegador", "Authorize in browser"), "link", "secondary", `data-provider="${provider}" ${busy || !connection?.configured ? "disabled" : ""}`)}${action("cloud-configure-open", editing ? t("Cerrar configuración", "Close configuration") : t("Configurar aplicación", "Configure app"), "settings", "quiet", `data-provider="${provider}" ${busy ? "disabled" : ""}`)}${connection?.connected ? action("cloud-revoke", t("Desconectar", "Disconnect"), undefined, "quiet", `data-provider="${provider}" ${busy ? "disabled" : ""}`) : ""}</div>${editing ? `<form id="cloud-configure-form" data-provider="${provider}" class="cloud-configure-form"><label>${t("Client ID de tu aplicación OAuth", "Your OAuth app client ID")}<input id="cloud-client-id" required maxlength="2048" autocomplete="off" spellcheck="false" ${busy ? "disabled" : ""}></label>${provider === "drive" ? `<label>${t("Metadato del cliente de escritorio, opcional", "Desktop client metadata, optional")}<input id="cloud-client-secret" type="password" maxlength="4096" autocomplete="off" ${busy ? "disabled" : ""}></label><p class="field-note">${t("Solo el client_secret del archivo de credenciales de una aplicación de escritorio de Google. Una app de escritorio no puede ocultar un secreto permanente.", "Only the client_secret from Google's desktop app credentials file. A desktop app cannot hide a permanent secret.")}</p>` : ""}<p class="field-note">${t("Registra una aplicación de escritorio para uso propio. No introduzcas contraseñas ni tokens de tu cuenta.", "Register a desktop app for your own use. Do not enter account passwords or tokens.")}</p><p class="field-note">${t("URI de redirección", "Redirect URI")}: <code>${h(connection?.redirectUri ?? "http://127.0.0.1:53687/callback")}</code></p><button class="button secondary" type="submit" ${busy ? "disabled" : ""}>${t("Guardar configuración", "Save configuration")}</button></form>` : ""}</section>`;
  }
  function renderConnections(): string {
    return `<section class="cloud-connections"><div class="page-heading"><div><h2>${t("Conexiones de archivos", "File connections")}</h2><p>${t("Autorización con el proveedor y credenciales protegidas para este usuario de Windows.", "Provider authorization and credentials protected for this Windows user.")}</p></div>${action("cloud-status", t("Actualizar estado", "Refresh status"), "retry", "quiet", busy ? "disabled" : "")}</div><p class="field-note">${t("Estas conexiones solo leen y descargan. El proveedor mostrará el alcance real de la cuenta antes de autorizar. Los documentos nativos se exportan en su plataforma; las herramientas posteriores funcionan localmente.", "These connections only read and download. The provider shows the actual account scope before authorization. Native documents are exported by their platform; subsequent tools run locally.")}</p>${error ? `<p class="file-source-error" role="alert">${h(error)}</p>` : ""}${providers.map(provider => connectionCard(provider.id)).join("")}${busy === "connect" ? `<div class="file-source-progress" role="status"><span>${t("Esperando autorización en el navegador…", "Waiting for browser authorization…")}</span>${action("file-source-cancel", t("Cancelar", "Cancel"), "close", "quiet")}</div>` : ""}</section>`;
  }
  function render(): string {
    const isPublic = tab === "public";
    const header = `<section class="file-sources"><div class="page-heading"><div><h1>${t("Archivos y documentos", "Files and documents")}</h1><p>${t("Explora el origen, elige archivos y consérvalos en tu biblioteca.", "Browse the source, choose files and keep them in your library.")}</p></div></div><nav class="file-source-tabs" aria-label="${t("Origen de archivos", "File source")}">${[{ id: "public", name: t("Fuentes públicas", "Public sources") }, ...providers, { id: "personal", name: t("Servidores personales", "Personal servers") }].map(provider => `<button type="button" data-action="file-source-tab" data-tab="${provider.id}" ${tab === provider.id ? 'aria-current="page"' : ""} ${busy ? "disabled" : ""}>${h(provider.name)}</button>`).join("")}</nav>`;
    if (tab === "personal") return `${header}${hooks.renderPersonal()}</section>`;
    const provider: CloudProvider = tab === "public" ? "drive" : tab;
    const isSearch = isCatalogSearch(publicPage);
    const family = isArxivFamily(publicPage);
    const zenodoHistory = isZenodoHistory(publicPage);
    const zenodoCommunity = isZenodoCommunity(publicPage);
    const languageBrowse = isLibrivoxLanguageBrowse(publicPage);
    const chapters = isPublic && publicPage?.provider === "librivox" ? publicPage.assets : null;
    const bookId = chapters?.[0]?.audiobook?.bookId;
    const localChapters = librivoxCopies(bookId, hooks.library());
    const localCount = localChapters.size;
    const zenodoFiles = isPublic && publicPage?.provider === "zenodo" && !isSearch;
    const savedZenodo = zenodoFiles && publicPage ? zenodoCopies(publicPage.assets, hooks.library()) : null;
    const savedFiles = isPublic && publicPage?.provider === "arxiv" ? arxivCopies(hooks.library()) : savedZenodo;
    const localCopies = family ? savedFiles : chapters ? localChapters : savedZenodo;
    const canReview = canReviewPublicSelection();
    const reviewing = canReview && publicSelectionReview;
    const matchingAssets = isPublic ? publicPage?.assets.filter(reviewing ? asset => publicSelected.has(asset.id) : asset =>
      matchesPublicFilter(asset) && (!localCopies || matchesCopyFilter(localCopies.has(asset.id)))) ?? [] : [];
    const visibleAssets = zenodoFiles ? orderZenodoFiles(matchingAssets) : matchingAssets;
    const entries = isPublic ? publicPage?.entries ?? [] : [];
    const entryQuery = searchKey(query.trim());
    const visibleEntries = isSearch && entryQuery ? entries.filter(entry =>
      [entry.title, entry.id].some(value => searchKey(value).includes(entryQuery))) : entries;
    const loadedCount = isPublic ? publicPage?.assets.length ?? 0 : cloudPage?.entries.length ?? 0;
    const filterLabel = chapters ? t("Buscar capítulos cargados", "Search loaded chapters")
      : t("Filtrar archivos cargados", "Filter loaded files");
    const publicTitle = languageBrowse && publicPage
      ? `LibriVox · ${displayLibrivoxLanguage(publicPage.title.replace(/^LibriVox · /, ""))}`
      : publicPage?.title ?? "";
    const followLabel = zenodoHistory || family ? t("Seguir versiones", "Follow versions")
      : zenodoCommunity ? t("Seguir comunidad", "Follow community")
        : languageBrowse ? t("Seguir idioma", "Follow language")
        : isSearch ? t("Seguir búsqueda", "Follow search") : t("Seguir versiones", "Follow releases");
    const previousPage = publicTrail.at(-1);
    const canReturn = Boolean(previousPage || returnToSource);
    const returnLabel = previousPage?.label ?? returnToSource?.label ?? "";
    const versionsUrl = publicPage?.zenodo?.versionsUrl;
    const canOpenVersions = isPublic && versionsUrl && !publicTrail.some(entry => entry.page.sourceUrl === versionsUrl);
    const hasPage = isPublic ? Boolean(publicPage) : Boolean(cloudPage);
    const cursor = isPublic ? publicPage?.nextCursor : cloudPage?.nextCursor;
    const moreLabel = chapters ? t("Cargar más capítulos", "Load more chapters") : t("Cargar más", "Load more");
    const paginationNote = languageBrowse
      ? t(`Página ${Number(cursor) - 1} · ${entries.length} ediciones únicas`, `Page ${Number(cursor) - 1} · ${entries.length} unique editions`)
      : chapters ? t("Los filtros también se aplican a los capítulos nuevos.", "Your filters also apply to new chapters.")
        : t("Solo se ha cargado una parte del origen. La selección incluye únicamente archivos revisados.", "Only part of this source has loaded. Selection includes reviewed files only.");
    const pagination = cursor && !reviewing ? `<div class="file-source-pagination">
      ${!isSearch || languageBrowse ? `<p>${paginationNote}</p>` : ""}
      ${action("file-source-more", moreLabel, "add", "secondary", `data-cursor="${h(cursor)}" ${busy ? "disabled" : ""}`)}</div>`
      : !isPublic && cloudPage?.partial ? `<p class="field-note">${t("El origen informa de resultados parciales. Revisa los avisos antes de descargar.", "The source reports partial results. Review warnings before downloading.")}</p>` : "";
    return `${header}
      ${isPublic ? canReturn ? "" : `<form id="file-source-form" class="file-source-form"><label for="file-source-url">${t("Enlace, identificador o DOI", "Link, identifier or DOI")}</label><div><input id="file-source-url" type="text" required value="${h(url)}" maxlength="8192" placeholder="https://… · arXiv:2401.00001 · 10.5281/zenodo.1234" autocomplete="off" spellcheck="false" ${busy ? "disabled" : ""}><button type="submit" class="button secondary" ${busy ? "disabled" : ""}>${icon("search")}${t("Explorar", "Browse")}</button></div><p class="field-note">GitHub Releases · Internet Archive · Wikimedia Commons · arXiv · Zenodo · LibriVox</p></form>${catalogSearch()}` : `<div class="file-source-cloud-toolbar"><div><strong>${h(cloudName(provider))}</strong><p class="field-note">${t("Solo los archivos a los que tu cuenta tiene acceso.", "Only files your account can access.")}</p></div>${action("file-source-cloud-root", t("Mis archivos", "My files"), "folder", "secondary", busy || !status(provider)?.connected ? "disabled" : "")}${action("cloud-configure-open", t("Conexión", "Connection"), "settings", "quiet", `data-provider="${tab}" ${busy ? "disabled" : ""}`)}</div><form id="cloud-shared-form" class="file-source-form"><label for="cloud-shared-url">${t("Enlace compartido, opcional", "Shared link, optional")}</label><div><input id="cloud-shared-url" type="url" value="${h(sharedUrl ?? "")}" maxlength="8192" placeholder="https://…" autocomplete="off" spellcheck="false" ${busy ? "disabled" : ""}><button class="button secondary" type="submit" ${busy || !status(provider)?.connected ? "disabled" : ""}>${t("Abrir enlace", "Open link")}</button></div></form>${connectionEditor === tab || !status(provider)?.connected ? connectionCard(provider) : ""}`}
      ${isPublic && canReturn ? `<div class="file-source-return">${action("file-source-back-results", returnLabel, "back", "quiet", busy ? "disabled" : "")}</div>` : ""}
      ${error ? `<div class="file-source-error" role="alert">${icon("error")}<span>${h(error)}</span></div>` : ""}${busy === "inspect" || busy === "connect" || busy === "verify" ? `<div class="file-source-progress" role="status"><span>${busy === "connect" ? t("Esperando autorización en el navegador…", "Waiting for browser authorization…") : busy === "verify" ? t("Comprobando el archivo local…", "Checking the local file…") : t("Consultando archivos del origen…", "Reading source files…")}</span>${action("file-source-cancel", t("Cancelar", "Cancel"), "close", "quiet")}</div>` : ""}
      ${hasPage ? `<div class="file-source-results"><div class="file-source-result-heading"><div>
        <span class="file-source-eyebrow">${isPublic ? zenodoHistory ? t("Zenodo · Historial de versiones", "Zenodo · Version history")
          : zenodoCommunity ? t("Zenodo · Comunidad", "Zenodo · Community") : h(publicPage ? publicNames[publicPage.provider] : "") : h(cloudName(provider))}</span>
        <h2${isPublic ? ' tabindex="-1"' : ""}>${h(isPublic ? publicTitle : trail.at(-1)?.name ?? t("Mis archivos", "My files"))}</h2>${isPublic ? zenodoSummary() : ""}
        ${localCount ? `<p class="field-note">${localCount === 1 ? t("1 capítulo en Biblioteca", "1 chapter in Library")
          : t(`${localCount} capítulos en Biblioteca`, `${localCount} chapters in Library`)}</p>` : ""}</div>
        ${bookId && localCount ? action("open-audiobook", t("Abrir en Estantería", "Open in Bookshelf"), "library", "secondary", `data-id="${h(bookId)}" ${busy ? "disabled" : ""}`) : ""}
        ${canOpenVersions ? action("file-source-versions", t("Historial de versiones", "Version history"), "list", "quiet", busy ? "disabled" : "") : ""}
        ${isPublic && (publicPage?.provider === "github" || isSearch || family) && hooks.followSource ? action("file-source-follow", followLabel, "add", "quiet", busy ? "disabled" : "") : ""}
        ${!isPublic && trail.length ? action("file-source-parent", t("Volver", "Back"), undefined, "quiet", busy ? "disabled" : "") : ""}</div>${isPublic ? publicDescription() : ""}${isPublic && !family && publicPage?.rights ? `<p class="field-note">${t("Derechos indicados por el origen", "Rights stated by the source")}: ${h(publicPage.rights)}</p>` : ""}${warningList(isPublic ? publicPage?.warnings ?? [] : cloudPage?.warnings ?? [])}
        ${zenodoCommunity ? `<p class="field-note">${publicPage?.entries.length
          ? t("Abre un registro para comprobar su licencia y los archivos disponibles.", "Open a record to check its license and available files.")
          : t("La comunidad no ha devuelto registros en esta consulta.", "The community returned no records for this request.")}</p>` : ""}
        ${isSearch && entries.length ? `<div class="file-source-filter">
          <label>${icon("search")}<input id="file-source-query" type="search" value="${h(query)}" placeholder="${t("Filtrar resultados cargados", "Filter loaded results")}" aria-label="${t("Filtrar resultados cargados", "Filter loaded results")}"></label>
          <span role="status">${t(`${visibleEntries.length} de ${entries.length} resultados`, `${visibleEntries.length} of ${entries.length} results`)}</span>
        </div>` : ""}
        ${visibleEntries.length ? `<div class="file-source-entries">${visibleEntries.map(entry => `<button type="button" class="file-source-entry" data-action="file-source-entry" data-id="${h(entry.id)}" ${busy ? "disabled" : ""}><span><strong>${h(entry.title)}</strong><small>${h(entry.publishedAt ?? "")}</small></span>${publicPage?.provider === "github" ? `<span class="file-source-status">${entry.prerelease ? "Prerelease" : t("Estable", "Stable")}</span>` : ""}${icon("arrow")}</button>`).join("")}</div>` : entries.length ? `<p class="file-source-empty">${t("Ningún resultado cargado coincide.", "No loaded results match.")}</p>` : ""}
        ${loadedCount && !isSearch ? `<div class="file-source-filter">
          <label>${icon("search")}<input id="file-source-query" type="search" value="${reviewing ? "" : h(query)}" placeholder="${reviewing ? t("Búsqueda en pausa", "Search paused") : filterLabel}" aria-label="${filterLabel}" ${reviewing ? "disabled" : ""}></label>
          ${isPublic && publicPage?.provider === "archive" ? `<select id="file-source-kind" aria-label="${t("Tipo de archivo", "File type")}">${option("all", t("Originales y derivados", "Originals and derivatives"), filter)}${option("original", t("Solo originales", "Originals only"), filter)}${option("derivative", t("Solo derivados", "Derivatives only"), filter)}</select>` : ""}
          ${chapters ? chapterLanguageFilter(chapters, reviewing) + readerFilter(chapters, reviewing) : ""}
          ${localCopies ? `<select id="file-source-copy-filter" aria-label="${t("Copia local", "Local copy")}" ${reviewing || busy ? "disabled" : ""}>
            ${option("all", family ? t("Todas las versiones", "All versions") : chapters ? t("Todos los capítulos", "All chapters") : t("Todos los archivos", "All files"), localCopyFilter)}
            ${option("missing", t("Sin copia local", "Without a local copy"), localCopyFilter)}
            ${option("saved", t("En Biblioteca", "In Library"), localCopyFilter)}
          </select>` : ""}
          ${zenodoFiles ? `<select id="file-source-zenodo-order" aria-label="${t("Orden de archivos cargados", "Loaded file order")}" ${busy ? "disabled" : ""}>
            ${option("source", t("Orden del registro", "Record order"), zenodoOrder)}
            ${option("largest", t("Mayor tamaño primero", "Largest first"), zenodoOrder)}
            ${option("smallest", t("Menor tamaño primero", "Smallest first"), zenodoOrder)}
          </select>` : ""}
          ${canReview ? action("file-source-review", t("Solo seleccionados", "Selected only"), undefined, "quiet", `aria-pressed="${reviewing}" ${busy ? "disabled" : ""}`) : ""}
          <span${chapters || zenodoFiles ? ' aria-live="polite"' : ""}>${chapters ? t(`${visibleAssets.length} de ${chapters.length} capítulos cargados`, `${visibleAssets.length} of ${chapters.length} loaded chapters`)
            : zenodoFiles ? t(`${visibleAssets.length} de ${loadedCount} archivos cargados`, `${visibleAssets.length} of ${loadedCount} loaded files`)
              : `${loadedCount} ${t("cargados", "loaded")}`}</span>
        </div>` : ""}${isPublic ? publicRows(visibleAssets, reviewing, localChapters, savedFiles) : cloudRows()}
        ${pagination}</div>` : !busy && isPublic && !canReturn ? `<div class="file-source-intro">${icon("folder")}<h2>${t("Elige qué conservar", "Choose what to keep")}</h2><p>${t("Consulta versiones y archivos antes de descargar. No se selecciona ningún formato automáticamente.", "Review versions and files before downloading. No format is selected automatically.")}</p><div><span>GitHub</span><small>${t("Versiones y assets publicados", "Versions and published assets")}</small><span>Internet Archive</span><small>${t("Originales, derivados y procedencia", "Originals, derivatives and provenance")}</small><span>Commons</span><small>${t("Imágenes y atribución por archivo", "Images and attribution per file")}</small></div></div>` : ""}${selectionFooter()}<p class="file-source-footnote">${t("Descargar conserva una copia local. No ejecuta archivos, instala programas ni modifica el origen.", "Downloading keeps a local copy. It does not run files, install software or modify the source.")}</p></section>`;
  }
  function handleInput(element: HTMLElement): boolean {
    if (element instanceof HTMLInputElement) {
      if (element.id === "file-source-catalog-query" && searchMode) {
        searchQueries[searchMode] = element.value;
        return true;
      }
      if (element.id === "file-source-language") { language = element.value; return true; }
      if (element.id === "file-source-url") { url = element.value; return true; }
      if (element.id === "file-source-collection") { collection = element.value; return true; }
      if (element.id === "file-source-query") { query = element.value; hooks.render(); return true; }
      if (element.id === "cloud-shared-url") { sharedUrl = element.value || null; return true; }
      const publicId = element.dataset.fileSourceSelect;
      if (publicId) {
        const asset = publicPage?.assets.find(value => value.id === publicId);
        if (asset) { if (element.checked && publicSelected.size < 199) publicSelected.set(publicId, asset); else publicSelected.delete(publicId); }
        hooks.render();
        if (asset && canReviewPublicSelection()) {
          const selector = publicSelectionReview && !element.checked ? '[data-action="file-source-review"]' : `[data-file-source-select="${CSS.escape(publicId)}"]`;
          document.querySelector<HTMLElement>(selector)?.focus();
        }
        return true;
      }
      const cloudId = element.dataset.cloudSourceSelect;
      if (cloudId) {
        const entry = cloudPage?.entries.find(value => value.selection.id === cloudId);
        if (entry?.downloadable) { if (element.checked && cloudSelected.size < 200) cloudSelected.set(cloudId, entry); else cloudSelected.delete(cloudId); }
        hooks.render(); return true;
      }
    }
    if (element instanceof HTMLSelectElement) {
      if (element.id === "file-source-language") { language = element.value; return true; }
      if (element.id === "file-source-arxiv-field") { arxivField = element.value; return true; }
      if (element.id === "file-source-kind" && (element.value === "all" || element.value === "original" || element.value === "derivative")) { filter = element.value; hooks.render(); return true; }
      if (element.id === "file-source-copy-filter" && (element.value === "all" || element.value === "saved" || element.value === "missing")) { localCopyFilter = element.value; hooks.render(); return true; }
      if (element.id === "file-source-zenodo-order" && (element.value === "source" || element.value === "largest" || element.value === "smallest")) {
        zenodoOrder = element.value;
        hooks.render();
        document.getElementById(element.id)?.focus({ preventScroll: true });
        return true;
      }
      if (element.id === "file-source-reader") { reader = element.value; hooks.render(); return true; }
      if (element.id === "file-source-chapter-language") { chapterLanguage = element.value; hooks.render(); return true; }
      if (element.dataset.cloudSourceExport) { exports.set(element.dataset.cloudSourceExport, element.value); return true; }
    }
    return false;
  }
  async function handleSubmit(form: HTMLFormElement): Promise<boolean> {
    if (form.id === "file-source-form") {
      if (!busy && form.reportValidity()) { publicTrail.length = 0; searchMode = null; await inspectPublic(); }
      return true;
    }
    if (form.id === "file-source-catalog-form") {
      if (!busy && searchMode && form.reportValidity()) {
        const query = searchQueries[searchMode].trim();
        const selectedLanguage = languages.find(option => option.name === language);
        if (!query && !(searchMode === "librivox" && selectedLanguage)) {
          error = t("Escribe un título o elige un idioma del catálogo.", "Enter a title or choose a catalog language.");
          hooks.render();
          document.getElementById("file-source-catalog-query")?.focus();
          return true;
        }
        const search = new URL(searchMode === "arxiv" ? "https://arxiv.org/search/" : "https://librivox.org/search/");
        if (searchMode === "arxiv") {
          search.searchParams.set("field", arxivField);
          search.searchParams.set("query", query);
        } else if (query) {
          search.searchParams.set("title", query);
          if (language.trim()) search.searchParams.set("language", language.trim());
        } else if (selectedLanguage) {
          search.searchParams.set("language_id", String(selectedLanguage.id));
        }
        publicTrail.length = 0;
        url = search.href;
        await inspectPublic();
      }
      return true;
    }
    if (form.id === "cloud-shared-form") { if (form.reportValidity() && sharedUrl) { folder = null; trail = []; clearSelection(); await browseCloud(); } return true; }
    if (form.id !== "cloud-configure-form") return false;
    const provider = form.dataset.provider;
    const input = form.querySelector<HTMLInputElement>("#cloud-client-id");
    const secret = form.querySelector<HTMLInputElement>("#cloud-client-secret");
    if (!provider || !isCloud(provider) || !input || !form.reportValidity()) return true;
    const clientId = input.value.trim(); const clientSecret = secret?.value || null;
    await perform("configure", async () => {
      await hooks.command("cloud_configure", { provider, clientId, clientSecret });
      connectionEditor = null; await loadConnections();
      hooks.notify(t("Aplicación configurada. Autoriza la cuenta en el navegador para continuar.", "App configured. Authorize your account in the browser to continue."), "success");
    });
    return true;
  }
  async function handleClick(name: string, element: HTMLElement): Promise<boolean> {
    switch (name) {
      case "file-source-tab": {
        const value = element.dataset.tab;
        if (value === "personal") { openPersonal(); await hooks.loadPersonal(); break; }
        if (busy || value !== "public" && (!value || !isCloud(value))) break;
        tab = value; error = ""; cloudPage = null; publicPage = null; publicTrail.length = 0; returnToSource = null; url = ""; folder = null; sharedUrl = null; trail = []; clearSelection(); hooks.render();
        if (value !== "public") { await loadConnections(); if (status(value)?.connected) await browseCloud(); }
      } break;
      case "file-source-versions": {
        const record = publicPage;
        const versions = record?.zenodo?.versionsUrl;
        if (!record || !versions || busy || publicTrail.some(entry => entry.page.sourceUrl === versions)) break;
        const current = await perform("inspect", async requestId => {
          const history = await hooks.command<PublicPage>("public_source_inspect", { url: versions, cursor: null, requestId });
          if (activeRequest !== requestId) return;
          rememberPublicPage(record, t("Volver al registro", "Back to record"), '[data-action="file-source-versions"]');
          publicPage = history; url = history.sourceUrl; searchMode = null;
          clearPublicSelection(); query = ""; filter = "all"; reader = ""; chapterLanguage = "";
        });
        if (current) document.querySelector<HTMLElement>(isZenodoHistory(publicPage) ? ".file-source-result-heading h2" : '[data-action="file-source-versions"]')?.focus();
      } break;
      case "file-source-entry": {
        const entry = publicPage?.entries.find(value => value.id === element.dataset.id);
        if (entry && !busy) {
          if (publicPage && isCatalogSearch(publicPage)) {
            const label = isZenodoHistory(publicPage) ? t("Volver a versiones", "Back to versions")
              : isZenodoCommunity(publicPage) ? t("Volver a la comunidad", "Back to community")
                : t("Volver a resultados", "Back to results");
            rememberPublicPage(publicPage, label, `[data-action="file-source-entry"][data-id="${CSS.escape(entry.id)}"]`);
          }
          url = entry.url;
          searchMode = null;
          await inspectPublic();
          if (publicTrail.length) focusPublicResult();
        }
      } break;
      case "file-source-back-results": {
        if (busy) break;
        const previous = publicTrail.pop();
        if (previous) previous.restore();
        else {
          const restoreSource = returnToSource;
          returnToSource = null;
          restoreSource?.restore();
        }
      } break;
      case "file-source-folder": {
        const entry = cloudPage?.entries.find(value => value.selection.id === element.dataset.id && value.kind === "folder");
        if (entry && !busy) { trail.push({ id: folder, name: entry.name }); folder = entry.selection.id; await browseCloud(); }
      } break;
      case "file-source-folder-preview": {
        const entry = cloudPage?.entries.find(value => value.selection.id === element.dataset.id && value.kind === "folder");
        if (entry) await perform("inspect", async requestId => {
          const page = await hooks.command<CloudPage>("cloud_preview_folder", { selection: entry.selection, requestId });
          if (activeRequest !== requestId) return;
          trail.push({ id: folder, name: entry.name }); folder = entry.selection.id; cloudPage = page; query = "";
        });
      } break;
      case "file-source-parent": if (!busy) { folder = trail.pop()?.id ?? null; await browseCloud(); } break;
      case "file-source-cloud-root": if (!busy) { folder = null; sharedUrl = null; trail = []; await browseCloud(); } break;
      case "file-source-more": {
        if (busy) break;
        if (tab !== "public") {
          if (cloudPage?.nextCursor) await browseCloud(cloudPage.nextCursor);
          break;
        }
        if (!publicPage?.nextCursor || publicSelectionReview) break;
        const previous = publicPage;
        const catalog = isCatalogSearch(previous);
        const fileList = !catalog && ["librivox", "zenodo"].includes(previous.provider) && previous.assets.length > 0;
        const known = new Set((fileList ? previous.assets : previous.entries).map(entry => entry.id));
        const current = await inspectPublic(publicPage.nextCursor);
        const more = document.querySelector<HTMLElement>('[data-action="file-source-more"]');
        if (!current || tab !== "public" || publicPage?.sourceUrl !== previous.sourceUrl
          || document.activeElement !== document.body && document.activeElement !== more) break;
        const firstNew = fileList
          ? Array.from(document.querySelectorAll<HTMLInputElement>("[data-file-source-select]:enabled"))
            .find(input => input.dataset.fileSourceSelect && !known.has(input.dataset.fileSourceSelect))
          : catalog ? Array.from(document.querySelectorAll<HTMLElement>('[data-action="file-source-entry"]'))
            .find(button => button.dataset.id && !known.has(button.dataset.id)) : null;
        (firstNew ?? more ?? document.querySelector<HTMLElement>(fileList ? "#file-source-query" : ".file-source-result-heading h2[tabindex='-1']"))?.focus();
      } break;
      case "file-source-review":
        if (!busy && canReviewPublicSelection()) {
          publicSelectionReview = !publicSelectionReview;
          hooks.render();
          document.querySelector<HTMLElement>('[data-action="file-source-review"]')?.focus();
        }
        break;
      case "file-source-clear":
        if (!busy) {
          clearSelection(); hooks.render();
          document.querySelector<HTMLElement>('[data-action="file-source-review"]')?.focus();
        }
        break;
      case "file-source-follow": if (!busy && publicPage) hooks.followSource?.(publicPage.sourceUrl, publicPage.provider === "github" ? "github" : "publicSearch"); break;
      case "file-source-destination": hooks.chooseFolder?.(); break;
      case "file-source-arxiv-details":
      case "file-source-arxiv-close": {
        const id = element.dataset.id;
        const asset = publicPage?.assets.find(asset => asset.id === id);
        if (busy || !asset || !isArxivFamily(publicPage)) break;
        const trigger = () => document.querySelector<HTMLElement>(
          `[data-action="file-source-arxiv-details"][data-id="${CSS.escape(asset.id)}"]`);
        if (arxivDetails?.id === asset.id) {
          arxivDetails = null;
          hooks.render();
          trigger()?.focus({ preventScroll: true });
          break;
        }
        arxivDetails = null;
        await perform("inspect", async requestId => {
          const page = await hooks.command<PublicPage>("public_source_inspect", { url: asset.sourceUrl, cursor: null, requestId, metadataOnly: true });
          if (activeRequest !== requestId) return;
          if (page.provider !== "arxiv" || page.sourceUrl !== asset.sourceUrl) {
            throw new Error(t("arXiv no devolvió la versión elegida.", "arXiv did not return the selected version."));
          }
          arxivDetails = { id: asset.id, page };
        });
        const control = trigger();
        const detailsId = control?.getAttribute("aria-controls");
        (detailsId ? document.getElementById(detailsId) : control)?.focus();
      } break;
      case "verify-zenodo-copy": {
        const id = element.dataset.id;
        if (!id || busy || publicPage?.provider !== "zenodo") break;
        checkedCopy = null;
        const current = await perform("verify", async requestId => {
          const matches = await hooks.command<boolean>("verify_zenodo_copy", { libraryId: id, requestId });
          if (activeRequest === requestId) checkedCopy = { id, matches };
        });
        if (current) document.querySelector<HTMLElement>(`[data-action="verify-zenodo-copy"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
      } break;
      case "file-source-cancel": {
        if (busy !== "inspect" && busy !== "connect" && busy !== "verify") break;
        try { await cancelInspection(); } catch (failure) { hooks.showError(failure); }
        hooks.render();
      } break;
      case "file-source-queue": {
        if (busy) break;
        if (tab === "public" && zenodoReviewStale && publicPage) {
          await refreshZenodoSelection();
          break;
        }
        if (tab === "public" && publicPage?.provider === "zenodo" && !publicSelectionReview
          && needsDatasetReview(selectionSize([...publicSelected.values()]))) {
          publicSelectionReview = true;
          hooks.render();
          document.querySelector<HTMLElement>('[data-action="file-source-review"]')?.focus();
          break;
        }
        const sourceUrl = publicPage?.sourceUrl;
        const assetIds = [...publicSelected.keys()];
        const reviewedFiles = publicPage?.provider === "zenodo" && tab === "public"
          ? Object.fromEntries([...publicSelected.values()].map(({ id, filename, size, version, checksum }) =>
            [id, { filename, size, version, checksum: checksum ?? null }]))
          : undefined;
        const selections = [...cloudSelected.values()].map(entry => ({ ...entry.selection, exportMime: entry.exports.length ? exports.get(entry.selection.id) ?? entry.selection.exportMime ?? entry.exports[0]?.mime ?? null : null }));
        if (tab === "public" ? !sourceUrl || !assetIds.length : !selections.length) break;
        const restoreQueueFocus = document.activeElement === element;
        const trackResult = tab === "public" && publicPage && ["arxiv", "zenodo", "librivox"].includes(publicPage.provider);
        let showResult = false;
        await perform("queue", async () => {
          const request = { collection: collection.trim(), clientRequest: crypto.randomUUID() };
          try {
            if (tab === "public") {
              const accepted = await hooks.command<Job[]>("queue_public_files", { ...request, sourceUrl, assetIds, reviewedFiles });
              const jobs = trackResult ? accepted.filter(job => job.source.kind === "publicFile") : [];
              if (sourceUrl && jobs.length) {
                queuedResearch = { url: sourceUrl, selected: assetIds.length, jobs };
                showResult = true;
              }
            }
            else await hooks.command("queue_cloud_files", { ...request, selections });
          } catch (failure) {
            if (!reviewedFiles || errorMessage(failure) !== "ZENODO_REVIEW_CHANGED") throw failure;
            zenodoReviewStale = true;
            return;
          }
          clearSelection(); await hooks.refresh(); hooks.notify(t("Selección añadida a Descargas.", "Selection added to Downloads."), "success");
        });
        if (restoreQueueFocus) {
          if (zenodoReviewStale) document.querySelector<HTMLElement>('[data-action="file-source-queue"]')?.focus();
          else if (showResult && document.activeElement === document.body) document.getElementById("file-source-queue-title")?.focus();
        }
      } break;
      case "cloud-status": await loadConnections(); break;
      case "cloud-configure-open": {
        const provider = element.dataset.provider;
        if (provider && isCloud(provider) && !busy) { connectionEditor = connectionEditor === provider ? null : provider; hooks.render(); }
      } break;
      case "cloud-connect": {
        const provider = element.dataset.provider;
        if (provider && isCloud(provider) && status(provider)?.configured) await perform("connect", async requestId => {
          await hooks.command("cloud_connect", { provider, requestId });
          if (activeRequest !== requestId) return;
          await loadConnections(); hooks.notify(t("Cuenta autorizada. Ya puedes explorar sus archivos.", "Account authorized. You can now browse its files."), "success");
        });
      } break;
      case "file-source-select-chapters":
      case "file-source-select-zenodo-missing":
      case "file-source-select-arxiv-missing": {
        const provider = name === "file-source-select-arxiv-missing" ? "arxiv"
          : name === "file-source-select-zenodo-missing" ? "zenodo" : "librivox";
        const missingOnly = provider !== "librivox";
        if (!busy && !publicSelectionReview && publicPage?.provider === provider) {
          if (missingOnly && localCopyFilter === "saved") break;
          const saved = provider === "arxiv" ? arxivCopies(hooks.library())
            : provider === "zenodo" ? zenodoCopies(publicPage.assets, hooks.library())
            : librivoxCopies(publicPage.assets[0]?.audiobook?.bookId, hooks.library());
          const assets = provider === "zenodo" ? orderZenodoFiles(publicPage.assets) : publicPage.assets;
          for (const asset of assets) {
            if (!matchesPublicFilter(asset) || publicSelected.has(asset.id)) continue;
            const hasCopy = saved.has(asset.id);
            if (missingOnly ? hasCopy : !matchesCopyFilter(hasCopy)) continue;
            if (publicSelected.size >= 199) {
              hooks.notify(t("Se alcanzó el límite de 199 archivos por lote.", "The 199-file batch limit was reached."));
              break;
            }
            publicSelected.set(asset.id, asset);
          }
          hooks.render();
          document.querySelector<HTMLElement>('[data-action="file-source-review"]')?.focus();
        }
      } break;
      case "file-source-search-mode": {
        const id = element.dataset.id;
        if (id === "arxiv" || id === "librivox") {
          searchMode = searchMode === id ? null : id;
          if (searchMode === "librivox") void loadLibrivoxLanguages();
          hooks.render();
          if (searchMode) document.getElementById("file-source-catalog-query")?.focus();
          else document.querySelector<HTMLElement>(`[data-action="file-source-search-mode"][data-id="${id}"]`)?.focus();
        }
      } break;
      case "cloud-revoke": {
        const provider = element.dataset.provider;
        if (provider && isCloud(provider)) await perform("revoke", async () => {
          await hooks.command("cloud_revoke", { provider });
          if (tab === provider) { cloudPage = null; cloudSelected.clear(); }
          await loadConnections(); hooks.notify(t("Conexión local revocada. Los archivos se conservan.", "Local connection revoked. Files are kept."), "success");
        });
      } break;
      default: return false;
    }
    return true;
  }
  function openPersonal() { returnToSource = null; tab = "personal"; hooks.render(); }
  function openCatalog(id: CatalogSearch | "zenodo") {
    if (busy) return;
    tab = "public";
    publicPage = null;
    publicTrail.length = 0;
    returnToSource = null;
    clearSelection();
    error = "";
    url = "";
    searchMode = id === "zenodo" ? null : id;
    if (searchMode === "librivox") void loadLibrivoxLanguages();
    hooks.render();
    document.getElementById(id === "zenodo" ? "file-source-url" : "file-source-catalog-query")?.focus();
  }
  async function open(input?: string, options: { showMissingChapters?: boolean; returnToSource?: NonNullable<typeof returnToSource> } = {}) {
    if (busy) return;
    returnToSource = options.returnToSource ?? null;
    error = "";
    if (!input) { hooks.render(); await loadConnections(); return; }
    let host = "";
    try { host = new URL(input).hostname.toLowerCase(); } catch { /* The provider returns the actionable URL error. */ }
    const cloud: CloudProvider | null = host === "drive.google.com" || host === "docs.google.com" ? "drive" : host === "1drv.ms" || host === "onedrive.live.com" || host.endsWith(".sharepoint.com") ? "onedrive" : host === "dropbox.com" || host.endsWith(".dropbox.com") ? "dropbox" : null;
    clearSelection(); publicPage = null; publicTrail.length = 0; cloudPage = null; query = ""; folder = null; trail = [];
    if (cloud) { tab = cloud; sharedUrl = input; await loadConnections(); if (status(cloud)?.connected) await browseCloud(); else hooks.render(); }
    else {
      tab = "public"; url = input; searchMode = null; sharedUrl = null;
      await inspectPublic(null, options.showMissingChapters);
      if (returnToSource) focusPublicResult();
    }
  }
  return { render, handleClick, handleSubmit, handleInput, open, openCatalog, openPersonal, renderConnections, loadConnections, leave };
}
