import { escapeHtml as h, type Copy, type Job, type LibraryItem } from "./contracts";
import { bytesLabel, searchKey } from "./presentation";
import { action, icon, option, stateLabel } from "./views-common";

type Kind = "webdav" | "sftp" | "nas";
const kinds: Kind[] = ["webdav", "sftp", "nas"];
const selectionLimit = 200;
const rememberedFolders = 12;
const staleListingErrors = new Set([
  "Browse the server again before selecting files.",
  "Select files from the current folder listing.",
  "The server listing changed. Refresh the folder and review your selection.",
]);
interface Stamp { size: number | null; modified: string | null; etag: string | null }
export interface PersonalSelection { serverId: string; path: string[]; stamp: Stamp }
interface Entry { path: string[]; directory: boolean; stamp: Stamp; mime: string | null }
interface SelectionChange { path: string; state: "changed" | "missing" }
interface Server { id: string; name: string; kind: Kind; location: string }
interface Reference { id: string; serverName: string; selection: PersonalSelection; contentId: string }
interface Review { kind: "reference" | "copy"; id: string; selection: PersonalSelection }
type ReferenceIssue = "folderUnavailable" | "missing" | "changed";
interface ServerStatus { servers: Server[]; references: Reference[] }
interface Challenge { challenge: number; fingerprint: string }
type Operation = "read" | "probe" | "save" | "index" | "copy";

interface Hooks {
  command<T>(name: string, args?: Record<string, unknown>): Promise<T>;
  render(): void;
  refresh(): Promise<void>;
  notify(message: string, kind?: "info" | "success" | "error"): void;
  library(): readonly LibraryItem[];
  jobs(): readonly Job[];
  folder(): string;
  chooseFolder(): void;
  openBrowser(): void;
  openReferences(): Promise<void>;
  openCopy(id: string): void;
  openDownload(jobId: string): void;
  t: Copy;
}

export function createPersonalServers(hooks: Hooks) {
  const { t } = hooks;
  let status: ServerStatus | null = null;
  let editor: Kind | null = null;
  const newDraft = () => ({ name: "", root: "", username: "", host: "", port: "22", identity: "", certificatePem: "" });
  let draft = newDraft();
  let trust: Challenge | null = null;
  let serverId = "";
  let path: string[] = [];
  let entries: Entry[] | null = null;
  let selected = new Set<number>();
  const folderSelections = new Map<string, { serverId: string; files: Entry[] }>();
  let folderQuery = "";
  let onlySelected = false;
  let pendingRefresh: Entry[] = [];
  let selectionChanges: SelectionChange[] = [];
  let referenceId = "";
  let referenceQuery = "";
  let referenceCopyFilter: "all" | "saved" | "remote" = "all";
  const referenceIssues = new Map<string, { stamp: Stamp; issue: ReferenceIssue }>();
  let reviewing: Review | null = null;
  let queuedCopy: Job | null = null;
  let error: { operation: Operation; message: string } | null = null;
  let busy: Operation | null = null;
  let sequence = 0;
  let requestId = 0;
  let cancelled = false;

  const nameFor = (kind: Kind) => kind === "webdav" ? "Nextcloud / WebDAV"
    : kind === "sftp" ? "SFTP" : t("Carpeta de red / NAS", "Network folder / NAS");
  const activeServer = () => status?.servers.find(server => server.id === serverId);
  const activeReference = () => status?.references.find(reference => reference.id === referenceId);
  const folderError = () => !cancelled && error?.operation === "read" ? error.message : null;
  const selectionError = () => entries && selected.size && reviewing?.kind !== "copy"
    && (error?.operation === "index" || error?.operation === "copy") ? error : null;
  const copyReviewExpired = () => reviewing?.kind === "copy" && error?.operation === "copy" && staleListingErrors.has(error.message);
  const disabled = () => busy ? "disabled" : "";
  const label = (value: string[]) => value.join("/");
  const sameStamp = (left: Stamp, right: Stamp) => left.size === right.size && left.modified === right.modified && left.etag === right.etag;
  const activeCopy = (job: Job) => job.state !== "completed" && job.state !== "cancelled" && job.state !== "error";
  function referenceCopy(ref: Reference) {
    let active: Job | undefined;
    let latest: Job | undefined;
    for (const job of hooks.jobs()) {
      if (job.source.kind !== "personalFile") continue;
      const { selection } = job.source;
      if (selection.serverId !== ref.selection.serverId || label(selection.path) !== label(ref.selection.path)
        || !sameStamp(selection.stamp, ref.selection.stamp)) continue;
      if (activeCopy(job) && (!active || job.updatedAt >= active.updatedAt)) active = job;
      if (!latest || job.updatedAt >= latest.updatedAt) latest = job;
    }
    return active ?? (latest?.state === "error" ? latest : undefined);
  }
  const referenceIssue = (ref: Reference) => {
    const check = referenceIssues.get(ref.id);
    return check && sameStamp(check.stamp, ref.selection.stamp) ? check.issue : null;
  };
  const selectedEntries = () => [...selected].flatMap(index => {
    const entry = entries?.[index];
    return entry && !entry.directory ? [entry] : [];
  });
  const reviewedIndex = () => {
    if (!reviewing || !entries) return -1;
    const target = label(reviewing.selection.path);
    return entries.findIndex(entry => !entry.directory && label(entry.path) === target);
  };
  const cleanDraft = () => {
    draft = newDraft();
    editor = null;
    trust = null;
  };

  async function run(kind: Operation, task: () => Promise<void>) {
    if (busy) return;
    busy = kind;
    requestId = Date.now() * 1000 + ++sequence % 1000;
    cancelled = false;
    error = null;
    hooks.render();
    try { await task(); }
    catch (failure) {
      const message = typeof failure === "string" ? failure : failure instanceof Error ? failure.message
        : t("No se pudo completar la operación.", "Could not complete the operation.");
      error = { operation: kind, message };
    } finally { busy = null; hooks.render(); }
  }

  async function load() {
    await run("save", async () => { status = await hooks.command<ServerStatus>("personal_servers_status"); });
  }

  function selectCopyReference(contentId: string): string | null {
    if (busy) return null;
    if (error?.operation === "save") throw new Error(error.message);
    const reference = status?.references.find(entry => entry.contentId === contentId);
    if (!reference) return null;
    referenceId = reference.id;
    referenceQuery = "";
    referenceCopyFilter = "all";
    return reference.id;
  }

  function rememberSelection() {
    if (!serverId || reviewing) return;
    const files = entries ? selectedEntries() : pendingRefresh;
    if (!files.length) return;
    const key = JSON.stringify([serverId, path]);
    folderSelections.set(key, { serverId, files });
    if (folderSelections.size > rememberedFolders) {
      const oldest = folderSelections.keys().next();
      if (!oldest.done) folderSelections.delete(oldest.value);
    }
  }

  async function browse(id: string, folder: string[], review: Review | null = null, preserveSelection = false) {
    if (busy) return;
    let previous: Entry[] = [];
    if (preserveSelection && !review) previous = entries ? selectedEntries() : pendingRefresh;
    if (!preserveSelection) {
      rememberSelection();
      folderQuery = ""; onlySelected = false;
      if (!review) {
        const key = JSON.stringify([id, folder]);
        previous = folderSelections.get(key)?.files ?? [];
        folderSelections.delete(key);
      }
    }
    pendingRefresh = previous;
    selectionChanges = [];
    serverId = id;
    path = folder;
    reviewing = review;
    entries = null;
    selected.clear();
    await run("read", async () => {
      if (review?.kind === "copy") {
        status = await hooks.command<ServerStatus>("personal_servers_status");
        if (cancelled || !activeServer()) return;
      }
      const listing = await hooks.command<Entry[]>("personal_server_browse", { serverId: id, path: folder, requestId }).catch(failure => {
        if (!cancelled && review?.kind === "reference") {
          referenceIssues.set(review.id, { stamp: review.selection.stamp, issue: "folderUnavailable" });
        }
        throw failure;
      });
      if (cancelled) return;
      entries = listing;
      pendingRefresh = [];
      const current = new Map(listing.flatMap((entry, index) => entry.directory ? [] : [[label(entry.path), { entry, index }] as const]));
      for (const item of previous) {
        const key = label(item.path);
        const match = current.get(key);
        if (match && sameStamp(item.stamp, match.entry.stamp)) selected.add(match.index);
        else selectionChanges.push({ path: key, state: match ? "changed" : "missing" });
      }
      const index = reviewedIndex();
      if (review?.kind === "reference") {
        const stamp = review.selection.stamp;
        if (index < 0) referenceIssues.set(review.id, { stamp, issue: "missing" });
        else {
          selected.add(index);
          if (sameStamp(stamp, listing[index].stamp)) referenceIssues.delete(review.id);
          else referenceIssues.set(review.id, { stamp, issue: "changed" });
        }
      }
    });
    if (folderError()) document.getElementById("personal-reload")?.focus();
  }

  async function openReview(review: Review) {
    if (busy) return;
    queuedCopy = null;
    hooks.openBrowser();
    const { serverId, path } = review.selection;
    await browse(serverId, path.slice(0, -1), review);
    if (!folderError()) {
      const heading = document.getElementById("personal-reference-review-title");
      heading?.focus({ preventScroll: true });
      heading?.closest("section")?.scrollIntoView({ block: "nearest" });
    }
  }

  function input(id: string, text: string, value: string, attributes = "") {
    return `<label>${text}<input id="personal-${id}" value="${h(value)}" ${attributes} ${disabled()}></label>`;
  }

  function setup() {
    return `<div class="button-group" role="group" aria-label="${t("Tipo de conexión", "Connection type")}">
      ${kinds.map(kind => action("personal-add", nameFor(kind), "add", "secondary",
        `data-kind="${kind}" aria-pressed="${editor === kind}" ${disabled()}`)).join("")}
    </div>${editor ? `<form id="personal-configure" class="personal-server-form" data-kind="${editor}">
      ${input("name", t("Nombre", "Name"), draft.name, 'required maxlength="100"')}
      ${editor === "webdav" ? `
        ${input("username", t("Usuario", "Username"), draft.username, 'required autocomplete="off"')}
        ${input("root", t("URL HTTPS de la raíz WebDAV", "HTTPS URL of the WebDAV root"), draft.root, 'type="url" required placeholder="https://…"')}
        <label>${t("Contraseña de aplicación", "App password")}<input id="personal-password" type="password" required autocomplete="new-password" ${disabled()}></label>
        <details id="personal-webdav-trust" class="personal-webdav-trust" ${draft.certificatePem ? "open" : ""}>
          <summary><span>${t("Certificado de confianza", "Trusted certificate")}</span><small>${t("Opcional", "Optional")}</small></summary>
          <p id="personal-certificate-help" class="field-note">${t("Pega el certificado público PEM que te dio el administrador. Solo se aplica a esta conexión y se sigue comprobando el nombre del servidor.", "Paste the public PEM certificate from your administrator. It applies only to this connection and the server name is still checked.")}</p>
          <label>${t("Certificado PEM", "PEM certificate")}<textarea id="personal-certificate" maxlength="8192" rows="4" spellcheck="false" autocomplete="off" aria-describedby="personal-certificate-help" placeholder="-----BEGIN CERTIFICATE-----" ${disabled()}>${h(draft.certificatePem)}</textarea></label>
        </details>
      ` : editor === "sftp" ? `
        ${input("host", t("Servidor", "Host"), draft.host, 'required spellcheck="false"')}
        ${input("port", t("Puerto", "Port"), draft.port, 'type="number" min="1" max="65535" required')}
        ${input("username", t("Usuario", "Username"), draft.username, 'required autocomplete="off"')}
        ${input("root", t("Carpeta remota absoluta", "Absolute remote folder"), draft.root, 'required placeholder="/media"')}
        <div class="personal-key"><span class="path">${h(draft.identity || t("Elige una clave privada local de OpenSSH", "Choose a local OpenSSH private key"))}</span>
        ${action("personal-key", t("Elegir clave", "Choose key"), "file", "secondary", disabled())}</div>
      ` : `<p class="field-note">${t("Elige una carpeta montada o una ruta UNC a la que Windows ya tenga acceso.", "Choose a mounted folder or UNC path that Windows can already access.")}</p>`}
      ${trust && editor === "sftp" ? `<div class="personal-trust" role="status"><strong>${t("Huella del servidor", "Server fingerprint")}</strong><code>${h(trust.fingerprint)}</code>
        <p class="field-note">${t("Confirma que coincide con la huella de tu servidor.", "Confirm that it matches your server’s fingerprint.")}</p>
        ${action("personal-trust", t("Confiar y guardar", "Trust and save"), "check", "primary", disabled())}</div>`
        : `<button class="button primary" type="submit" ${busy || editor === "sftp" && !draft.identity ? "disabled" : ""}>${editor === "nas" ? t("Elegir carpeta", "Choose folder") : editor === "sftp" ? t("Comprobar huella", "Check fingerprint") : t("Guardar conexión", "Save connection")}</button>`}
    </form>` : ""}`;
  }

  function feedback(inlineFolderError = false) {
    return `${error && !inlineFolderError ? `<div class="file-source-error" role="alert">${icon("error")}<span>${h(error.message)}</span></div>` : ""}
      ${busy ? `<div class="file-source-progress" role="status"><span>${busy === "probe" ? t("Consultando la huella…", "Reading the fingerprint…") : busy === "read" ? t("Consultando la carpeta…", "Reading the folder…") : t("Guardando…", "Saving…")}</span>${busy === "read" || busy === "probe" ? action("personal-cancel", t("Cancelar", "Cancel"), "close", "quiet") : ""}</div>` : ""}`;
  }

  function serverList(settings: boolean) {
    return `<div class="file-source-entries">${(status?.servers ?? []).map(server => `
      <div class="personal-server-row ${server.id === serverId ? "is-selected" : ""}">
        <button class="file-source-entry" data-action="personal-browse" data-id="${h(server.id)}" ${disabled()}>
          <span><strong>${h(server.name)}</strong><small>${h(nameFor(server.kind))} · ${h(server.location)}</small></span>${icon("arrow")}
        </button>
        ${settings ? action("personal-remove", t("Desconectar", "Disconnect"), undefined, "quiet", `data-id="${h(server.id)}" ${disabled()}`) : ""}
      </div>`).join("")}</div>`;
  }

  function destination() {
    return `<div class="file-source-destination"><span>${t("Destino local", "Local destination")}</span><strong title="${h(hooks.folder())}">${h(hooks.folder())}</strong>${action("personal-destination", t("Cambiar", "Change"), "folder", "quiet", disabled())}</div>`;
  }

  function transferLocations(server: string, folder: string[], queuedFolder?: string) {
    const origin = [server, ...folder].join(" / ");
    return `<div class="personal-transfer-locations">
      <div class="file-source-destination"><span>${t("Carpeta remota", "Remote folder")}</span><strong title="${h(origin)}">${h(origin)}</strong></div>
      ${queuedFolder === undefined ? destination() : `<div class="file-source-destination"><span>${t("Destino local", "Local destination")}</span><strong>${h(queuedFolder)}</strong></div>`}
    </div>`;
  }

  function review(server: Server) {
    if (!selected.size || !entries) return "";
    const sizes = [...selected].map(index => entries?.[index]?.stamp.size ?? null);
    const total = sizes.reduce<number>((sum, size) => sum + (size ?? 0), 0);
    const reviewed = selected.size === 1 && selected.has(reviewedIndex());
    const updating = reviewing?.kind === "reference" && reviewed;
    const failure = selectionError();
    const message = failure && (staleListingErrors.has(failure.message)
      ? t("Vuelve a consultar la carpeta para comprobar qué archivos siguen disponibles.", "Refresh the folder to check which files are still available.")
      : failure.message);
    return `<div class="file-source-selection personal-review"><div class="file-source-selection-title"><strong>${selected.size} ${selected.size === 1 ? t("archivo seleccionado", "file selected") : t("archivos seleccionados", "files selected")}</strong>
      <span>${bytesLabel(total)}${sizes.includes(null) ? ` + ${t("tamaño desconocido", "unknown size")}` : ""}</span></div>
      ${transferLocations(server.name, path)}<div class="button-group">${action("personal-index", updating ? t("Actualizar referencia", "Update reference") : t("Indexar referencia", "Index reference"), "link", "secondary", disabled())}${action("personal-copy", t("Copiar a mi biblioteca", "Copy to my library"), "downloads", "primary", disabled())}</div>
      ${failure ? `<section class="personal-folder-error personal-selection-error" aria-labelledby="personal-selection-error-title">
        <div role="alert"><h3 id="personal-selection-error-title">${failure.operation === "index"
          ? t("Error al guardar referencias", "Could not save references") : t("Error al copiar la selección", "Could not copy the selection")}</h3>
          <p>${h(message || "")}</p></div>
        ${action("personal-reload", t("Revisar selección", "Review selection"), "retry", "secondary", 'id="personal-review-selection"')}
      </section>` : ""}
      <p class="field-note">${updating
        ? t("Copiar guarda el archivo actual. Actualizar guarda sus metadatos en la referencia.", "Copy saves the current file. Update saves its metadata to the reference.")
        : t("Las referencias ocupan solo espacio de índice y requieren conexión al servidor.", "References only occupy index space and require a server connection.")}</p></div>`;
  }

  function referenceReview(server?: Server) {
    if (!reviewing) return "";
    const fromCopy = reviewing.kind === "copy";
    const stored = reviewing.selection.stamp;
    const expired = copyReviewExpired();
    const current = expired ? undefined : entries?.[reviewedIndex()]?.stamp;
    const different = current && !sameStamp(stored, current);
    const changedVersion = current?.etag && stored.etag && current.etag !== stored.etag;
    const queued = fromCopy && queuedCopy ? hooks.jobs().find(job => job.id === queuedCopy?.id) ?? queuedCopy : null;
    const message = queued ? t("Copia añadida a Descargas.", "Copy added to Downloads.")
      : busy === "read" ? t("Consultando la carpeta…", "Reading the folder…")
      : expired ? t("La carpeta cambió después de la revisión. Vuelve a consultar la versión antes de copiar.", "The folder changed after review. Check the version again before copying.")
      : !server && !error ? t("La conexión ya no está configurada.", "The connection is no longer configured.")
      : folderError() ? t("La comparación sigue pendiente.", "The comparison is still pending.")
      : !entries ? t("Actualiza la carpeta para volver a consultar este archivo.", "Refresh the folder to check this file again.")
      : !current ? t("El archivo ya no aparece en esta carpeta.", "The file is no longer listed in this folder.")
      : changedVersion ? t("El identificador de versión es distinto.", "The version identifier differs.")
      : different ? t("Los datos del archivo en el servidor cambiaron.", "The server reports different file metadata.")
      : fromCopy ? t("Los datos visibles coinciden con la versión solicitada.", "The visible metadata matches the requested version.")
      : t("Los datos visibles coinciden con la referencia.", "The visible metadata matches the reference.");
    const describe = (stamp: Stamp) => {
      const size = stamp.size === null ? t("Tamaño desconocido", "Unknown size") : bytesLabel(stamp.size);
      const time = stamp.modified === null ? NaN : server?.kind === "sftp" ? Number(stamp.modified) * 1000 : Date.parse(stamp.modified);
      const date = Number.isFinite(time) ? new Intl.DateTimeFormat(t("es", "en"), { dateStyle: "medium", timeStyle: "short" }).format(time) : "";
      return h(date ? `${size} · ${date}` : size);
    };
    return `<section class="personal-reference-review" aria-labelledby="personal-reference-review-title">
      <header><div><span class="file-source-eyebrow">${fromCopy ? t("Revisión de copia", "Copy review") : t("Revisión de referencia", "Reference review")}</span>
        <h3 id="personal-reference-review-title" tabindex="-1">${h(reviewing.selection.path.at(-1) ?? "")}</h3></div>
        ${fromCopy ? action("personal-back-download", t("Volver a Descargas", "Back to Downloads"), undefined, "quiet", disabled())
          : action("personal-references", t("Volver a referencias", "Back to references"), "link", "quiet", disabled())}</header>
      <p role="status" id="personal-review-status" tabindex="-1">${message}</p>
      ${expired ? action("personal-reload", t("Volver a revisar", "Review again"), "retry", "secondary", 'id="personal-review-copy-again"') : ""}
      ${current ? `<dl><div><dt>${fromCopy ? t("Versión solicitada", "Requested version") : t("Referencia guardada", "Saved reference")}</dt><dd>${describe(stored)}</dd></div>
        <div><dt>${t("Archivo en el servidor", "File on server")}</dt><dd>${describe(current)}</dd></div></dl>` : ""}
      ${queued ? `<div class="personal-copy-actions">
        <div class="file-source-destination"><span>${t("Destino local", "Local destination")}</span><strong>${h(queued.folder)}</strong></div>
        ${action("inspect-job", t("Ver nueva copia en Descargas", "View new copy in Downloads"), "downloads", "secondary", `data-id="${h(queued.id)}" data-focus-inspector`)}
      </div>` : fromCopy && current ? `<div class="personal-copy-actions">
        ${destination()}
        ${action("personal-copy-version", t("Copiar versión actual", "Copy current version"), "downloads", "primary", disabled())}
      </div>` : ""}
    </section>`;
  }

  function selectionReview() {
    if (!selectionChanges.length) return "";
    const message = selectionChanges.some(item => item.state === "changed")
      ? t("Vuelve a marcar los archivos modificados para elegir su versión actual.", "Select changed files again to choose their current version.")
      : t("Los archivos que faltan se retiraron de la selección.", "Missing files were removed from the selection.");
    return `<section class="personal-reference-review personal-selection-review" aria-labelledby="personal-selection-review-title">
      <h3 id="personal-selection-review-title" tabindex="-1">${t("La selección cambió", "The selection changed")}</h3>
      <p role="status">${message}</p>
      <ul ${selectionChanges.length > 5 ? 'tabindex="0"' : ""}>${selectionChanges.map(item => `<li><span title="${h(item.path)}">${h(item.path.split("/").at(-1) ?? "")}</span>
        <small>${item.state === "changed" ? t("Versión distinta", "Different version") : t("Ya no aparece", "No longer listed")}</small></li>`).join("")}</ul>
    </section>`;
  }

  function visibleFolderEntries() {
    const needle = searchKey(folderQuery.trim());
    return (entries ?? []).flatMap((entry, index) => {
      const name = entry.path.at(-1) ?? "";
      return (onlySelected ? selected.has(index) : searchKey(name).includes(needle)) ? [{ entry, index, name }] : [];
    });
  }

  function folderContents() {
    if (!entries) return "";
    const needle = searchKey(folderQuery.trim());
    const visible = visibleFolderEntries();
    const canMark = !reviewing && !onlySelected && visible.some(({ entry, index }) => !entry.directory && !selected.has(index));
    const hidden = selected.size - visible.filter(({ index }) => selected.has(index)).length;
    const searchLabel = t("Buscar en esta carpeta", "Search this folder");
    const count = `${visible.length} ${visible.length === 1 ? t("resultado", "result") : t("resultados", "results")}`;
    const outsideSearch = hidden === 1 ? t("1 seleccionado fuera de la búsqueda", "1 selected outside search")
      : `${hidden} ${t("seleccionados fuera de la búsqueda", "selected outside search")}`;
    const empty = onlySelected ? t("No hay archivos seleccionados.", "No files selected.")
      : needle ? t("Ningún archivo o carpeta coincide con la búsqueda.", "No files or folders match the search.")
        : t("Esta carpeta no contiene archivos visibles.", "This folder has no visible files.");
    return `${entries.length || needle || onlySelected ? `<div class="file-source-filter personal-folder-filter">
      <label>${icon("search")}<input type="search" id="personal-folder-query" value="${h(onlySelected ? "" : folderQuery)}"
        aria-label="${searchLabel}" placeholder="${searchLabel}" maxlength="255" ${onlySelected ? "disabled" : disabled()}></label>
      ${canMark ? action("personal-mark-visible", t("Marcar archivos visibles", "Select visible files"), "list", "quiet",
        busy || selected.size >= selectionLimit ? "disabled" : "") : ""}
      ${action("personal-only-selected", t("Solo seleccionados", "Selected only"), "check", "secondary",
        `id="personal-only-selected" aria-pressed="${onlySelected}" aria-controls="personal-folder-entries" ${!onlySelected && !selected.size ? "disabled" : disabled()}`)}
      <span role="status">${count}${hidden ? ` · ${outsideSearch}` : ""}</span>
    </div>` : ""}
    <div id="personal-folder-entries" class="file-source-list" role="group" aria-label="${t("Archivos del servidor", "Server files")}">
      ${visible.length ? visible.map(({ entry, index, name }) => entry.directory
        ? `<button class="file-source-entry" data-action="personal-folder" data-index="${index}" ${disabled()}><span>${icon("folder")} ${h(name)}</span>${icon("arrow")}</button>`
        : `<label class="file-source-row ${selected.has(index) ? "is-selected" : ""}"><input id="personal-file-${index}" type="checkbox" data-personal-file="${index}" ${selected.has(index) ? "checked" : ""} ${busy || selected.size >= selectionLimit && !selected.has(index) ? "disabled" : ""}>
          <span class="file-source-file-icon">${icon("file")}</span><span class="file-source-row-main"><strong>${h(name)}</strong>${entry.mime ? `<small>${h(entry.mime)}</small>` : ""}</span>
          <span class="file-source-size">${entry.stamp.size === null ? t("Tamaño desconocido", "Unknown size") : bytesLabel(entry.stamp.size)}</span></label>`).join("")
        : `<p class="file-source-empty">${empty}</p>`}
    </div>`;
  }

  function unavailableFolder(message: string) {
    const pending = pendingRefresh.length;
    return `<section class="personal-folder-error" aria-labelledby="personal-folder-error-title">
      <div role="alert"><h3 id="personal-folder-error-title">${t("Carpeta no disponible", "Folder unavailable")}</h3>
        <p>${h(message)}</p>
        ${pending ? `<p class="field-note">${pending === 1 ? t("1 archivo pendiente de verificar.", "1 file to check again.")
          : t(`${pending} archivos pendientes de verificar.`, `${pending} files to check again.`)}</p>` : ""}
      </div>
      ${action("personal-reload", t("Volver a intentar", "Try again"), "retry", "secondary", 'id="personal-reload"')}
    </section>`;
  }

  function folderTrail() {
    const segments = [t("Raíz autorizada", "Authorized root"), ...path];
    return `<nav class="personal-folder-trail" aria-label="${t("Ruta remota", "Remote path")}">
      <ol role="list">${segments.map((segment, depth) => `<li>
        ${depth ? icon("arrow") : ""}
        ${depth === path.length ? `<span id="personal-folder-current" aria-current="location" tabindex="-1">${h(segment)}</span>`
          : action("personal-folder-path", segment, undefined, "quiet", `data-index="${depth}" ${disabled()}`)}
      </li>`).join("")}</ol></nav>`;
  }

  function focusFolder(previous?: string[]) {
    if (folderError()) return;
    const index = previous && entries ? entries.findIndex(entry => entry.directory && label(entry.path) === label(previous)) : -1;
    const row = index >= 0 ? document.querySelector<HTMLElement>(`[data-action="personal-folder"][data-index="${index}"]`) : null;
    (row ?? document.getElementById("personal-folder-current"))?.focus();
  }

  function renderBrowser() {
    const server = activeServer();
    const failure = server ? folderError() : null;
    return `<section class="personal-servers">${reviewing ? "" : `<div class="page-heading"><div><h2>${t("Servidores personales", "Personal servers")}</h2>
      <p>${t("Explora una raíz autorizada. Guarda referencias remotas o copia archivos a Biblioteca.", "Browse an authorized root. Save remote references or copy files to Library.")}</p></div>
      ${action("personal-references", t("Referencias guardadas", "Saved references"), "link", "quiet", disabled())}</div>
      ${setup()}${serverList(false)}`}${feedback(Boolean(failure || copyReviewExpired() || server && selectionError()))}
      ${server ? `<div class="file-source-results"><div class="file-source-result-heading"><div><span class="file-source-eyebrow">${t("Origen remoto", "Remote source")}</span><h2>${h(server.name)}</h2><p class="path">${h(server.location)}</p></div>
        <div class="button-group">${failure || copyReviewExpired() || queuedCopy && reviewing?.kind === "copy" ? "" : action("personal-reload", t("Actualizar", "Refresh"), "retry", "quiet", `id="personal-reload" ${disabled()}`)}</div></div>
        ${reviewing?.kind === "copy" ? path.length ? `<p class="field-note">${t("Carpeta", "Folder")} · ${h(label(path))}</p>` : "" : folderTrail()}
        ${referenceReview(server)}${selectionReview()}
        ${failure ? unavailableFolder(failure) : reviewing?.kind === "copy" ? "" : folderContents()}
        ${reviewing?.kind === "copy" ? "" : review(server)}</div>` : referenceReview()}</section>`;
  }

  function renderConnections() {
    return `<section class="cloud-connections personal-servers"><div class="page-heading"><div><h2>${t("Servidores personales", "Personal servers")}</h2>
      <p>${t("Configura raíces de solo lectura y accede con tus credenciales.", "Configure read-only roots and connect with your credentials.")}</p></div></div>
      ${setup()}${feedback()}${serverList(true)}</section>`;
  }

  function renderReferences() {
    const references = status?.references ?? [];
    const copies = new Map<string, LibraryItem>();
    const missingCopies = new Set<string>();
    for (const item of hooks.library()) {
      const contentId = item.details?.contentId;
      if (!contentId?.startsWith("personal:")) continue;
      if (item.missing) missingCopies.add(contentId);
      else if (!copies.has(contentId)) copies.set(contentId, item);
    }
    const terms = searchKey(referenceQuery).split(/\s+/).filter(Boolean);
    const visible = references.filter(reference => {
      const text = searchKey(`${reference.serverName} ${label(reference.selection.path)}`);
      const hasCopy = copies.has(reference.contentId);
      return (referenceCopyFilter === "all" || hasCopy === (referenceCopyFilter === "saved"))
        && terms.every(term => text.includes(term));
    });
    const chosen = visible.find(reference => reference.id === referenceId);
    const connected = (ref: Reference) => status?.servers.some(server => server.id === ref.selection.serverId);
    const issueLabels: Record<ReferenceIssue, string> = {
      folderUnavailable: t("Carpeta inaccesible en la última revisión", "Folder unavailable at last review"),
      missing: t("Archivo ausente en la última revisión", "File missing at last review"),
      changed: t("Versión distinta en la última revisión", "Different version at last review"),
    };
    const referenceState = (ref: Reference) => {
      if (!connected(ref)) return t("Servidor desconectado", "Server disconnected");
      const issue = referenceIssue(ref);
      return issue ? issueLabels[issue] : t("Remota", "Remote");
    };
    const localCopy = chosen && copies.get(chosen.contentId);
    const canOpenCopy = localCopy && localCopy.kind !== "file";
    const copyJob = chosen && referenceCopy(chosen);
    const copying = Boolean(copyJob && activeCopy(copyJob));
    return `<section class="file-sources personal-servers" aria-labelledby="personal-references-title"><div class="page-heading"><div><h1 id="personal-references-title">${t("Referencias remotas", "Remote references")}</h1>
      <p>${t("Guarda una copia local para abrir el archivo sin conexión.", "Save a local copy to open the file offline.")}</p></div>${action("personal-open", t("Abrir servidores", "Open servers"), "folder", "secondary", disabled())}</div>
      ${feedback()}${references.length ? `<div class="file-source-filter personal-folder-filter">
        <label>${icon("search")}<input type="search" id="personal-reference-query" aria-label="${t("Buscar referencias", "Search references")}"
          placeholder="${t("Archivo, carpeta o servidor", "File, folder or server")}" value="${h(referenceQuery)}"></label>
        <select id="personal-reference-copy-filter" aria-label="${t("Disponibilidad de la copia", "Copy availability")}">
          ${option("all", t("Todas las referencias", "All references"), referenceCopyFilter)}
          ${option("saved", t("Con copia local", "With a local copy"), referenceCopyFilter)}
          ${option("remote", t("Sin copia disponible", "No available copy"), referenceCopyFilter)}
        </select>
        <span role="status">${visible.length} / ${references.length} ${t("referencias", "references")}</span>
      </div>` : ""}
      ${visible.length ? `<div class="file-source-entries">${visible.map(reference => `
        <div class="personal-server-row ${reference.id === referenceId ? "is-selected" : ""}">
        <button class="file-source-entry" data-action="personal-reference" data-id="${h(reference.id)}" aria-pressed="${reference.id === referenceId}" ${disabled()}>
          <span><strong>${h(reference.selection.path.at(-1) ?? "")}</strong><small>${h(reference.serverName)} · ${h(label(reference.selection.path))} · ${h(referenceState(reference))}
            ${copies.has(reference.contentId) ? ` · ${t("Copia local disponible", "Local copy available")}`
              : missingCopies.has(reference.contentId) ? ` · ${t("Copia local no encontrada", "Local copy not found")}` : ""}</small></span>${icon("link")}</button>
        ${action("personal-remove-reference", t("Quitar referencia", "Remove reference"), undefined, "quiet", `data-id="${h(reference.id)}" ${disabled()}`)}</div>`).join("")}</div>`
        : !busy ? `<p class="file-source-empty">${references.length ? t("Ninguna referencia coincide con los filtros.", "No references match these filters.")
          : t("Aún no hay referencias guardadas.", "There are no saved references yet.")}</p>` : ""}
      ${chosen ? `<div class="file-source-selection personal-review"><div class="file-source-selection-title"><strong>${h(chosen.selection.path.at(-1) ?? "")}</strong><span>${chosen.selection.stamp.size === null ? t("Tamaño desconocido", "Unknown size") : bytesLabel(chosen.selection.stamp.size)}</span></div>
        ${localCopy ? `<div class="personal-local-copy">
          <div><strong>${t("Copia local", "Local copy")}</strong><small>${h(localCopy.path)}</small></div>
          <div class="button-group">${action("personal-open-copy", t("Ver en Biblioteca", "View in Library"), "library", "primary", `id="personal-local-copy-details" data-id="${h(localCopy.id)}" ${disabled()}`)}
            ${canOpenCopy ? action("open-media", t("Abrir copia local", "Open local copy"), "arrow", "quiet", `data-id="${h(localCopy.id)}"`) : ""}
            ${action("reveal-media", t("Mostrar carpeta de la copia", "Show local copy folder"), "folder", "quiet", `data-id="${h(localCopy.id)}"`)}</div>
        </div>` : missingCopies.has(chosen.contentId) ? `<p class="field-note">${t("La copia registrada ya no está en su ubicación. Puedes obtener otra copia cuando el servidor esté accesible.", "The saved copy is missing from its location. You can get another copy when the server is available.")}</p>` : ""}
        ${transferLocations(chosen.serverName, chosen.selection.path.slice(0, -1), copying ? copyJob?.folder : undefined)}
        ${copyJob ? `<p class="field-note" role="status">${copyJob.state === "error" ? t("La última copia falló.", "The last copy failed.") : t("Copia", "Copy") + " · " + stateLabel(copyJob.state, t)}</p>` : ""}<div class="button-group">
          ${action("personal-review-reference", t("Revisar en servidor", "Review on server"), "folder", "secondary", busy || !connected(chosen) ? "disabled" : "")}
          ${copyJob ? action("inspect-job", t("Ver en Descargas", "View in Downloads"), "downloads", copying ? "primary" : "quiet", `id="personal-reference-copy-job" data-id="${h(copyJob.id)}" data-focus-inspector`) : ""}
          ${copying ? "" : action("personal-copy-reference", t("Obtener copia local", "Get local copy"), "downloads", localCopy ? "quiet" : "primary", busy || !connected(chosen) || referenceIssue(chosen) ? "disabled" : "")}
        </div></div>` : ""}</section>`;
  }

  function handleInput(element: HTMLElement): boolean {
    if (element instanceof HTMLSelectElement && element.id === "personal-reference-copy-filter") {
      const value = element.value;
      if (value === "all" || value === "saved" || value === "remote") {
        referenceCopyFilter = value;
        hooks.render();
      }
      return true;
    }
    if (element instanceof HTMLTextAreaElement && element.id === "personal-certificate") {
      draft.certificatePem = element.value;
      return true;
    }
    if (!(element instanceof HTMLInputElement) || !element.id.startsWith("personal-")) return false;
    if (element.id === "personal-reference-query") {
      referenceQuery = element.value;
      hooks.render();
      return true;
    }
    if (element.id === "personal-folder-query") {
      folderQuery = element.value;
      hooks.render();
      return true;
    }
    const key = element.id.slice("personal-".length);
    if (key === "name" || key === "root" || key === "username" || key === "host" || key === "port") {
      draft[key] = element.value;
      if (key !== "name" && trust) { trust = null; hooks.render(); }
      return true;
    }
    if (element.dataset.personalFile !== undefined) {
      const index = Number(element.dataset.personalFile);
      if (entries?.[index] && !entries[index].directory) {
        if (element.checked && selected.size < selectionLimit) {
          selected.add(index);
          const key = label(entries[index].path);
          selectionChanges = selectionChanges.filter(item => item.path !== key);
        } else selected.delete(index);
        hooks.render();
        if (onlySelected && !element.checked) {
          const remaining = [...selected].sort((left, right) => left - right);
          const next = remaining.find(candidate => candidate > index) ?? remaining.at(-1);
          document.getElementById(next === undefined ? "personal-only-selected" : `personal-file-${next}`)?.focus();
        }
      }
      return true;
    }
    return key === "password";
  }

  async function handleSubmit(form: HTMLFormElement): Promise<boolean> {
    if (form.id !== "personal-configure") return false;
    if (busy || !editor || !form.reportValidity()) return true;
    if (editor === "webdav") {
      const password = form.querySelector<HTMLInputElement>("#personal-password")?.value ?? "";
      const certificatePem = draft.certificatePem.trim() || null;
      await run("save", async () => {
        status = await hooks.command<ServerStatus>("personal_server_webdav", { name: draft.name, root: draft.root, username: draft.username, password, certificatePem });
        cleanDraft();
      });
    } else if (editor === "nas") {
      await run("save", async () => {
        const result = await hooks.command<ServerStatus | null>("personal_server_nas", { name: draft.name });
        if (result) { status = result; cleanDraft(); }
      });
    } else if (draft.identity && !trust) {
      await run("probe", async () => {
        trust = await hooks.command<Challenge>("personal_server_probe_sftp", {
          host: draft.host, port: Number(draft.port), username: draft.username, root: draft.root, identity: draft.identity, requestId,
        });
      });
    }
    return true;
  }

  async function handleClick(name: string, element: HTMLElement) {
    if (!name.startsWith("personal-")) return false;
    if (name === "personal-cancel") {
      if (busy === "probe" || busy === "read") {
        cancelled = true;
        await hooks.command("cancel_file_source_inspection", { requestId });
      }
      return true;
    }
    if (busy) return true;
    const id = element.dataset.id ?? "";
    const selections = selectedEntries().map(entry => ({ serverId, path: entry.path, stamp: entry.stamp }));
    switch (name) {
      case "personal-open":
        if (reviewing) selected.clear();
        reviewing = null; hooks.openBrowser(); await load(); break;
      case "personal-open-copy": {
        const reference = status?.references.find(entry => entry.id === referenceId);
        const copy = hooks.library().find(item => item.id === id && !item.missing && item.details?.contentId === reference?.contentId);
        if (reference && copy) hooks.openCopy(copy.id);
      } break;
      case "personal-references": {
        const reviewedReferenceId = reviewing?.kind === "reference" ? reviewing.id : null;
        if (reviewing) selected.clear();
        reviewing = null;
        await hooks.openReferences();
        if (reviewedReferenceId) document.querySelector<HTMLElement>(`[data-action="personal-reference"][data-id="${CSS.escape(reviewedReferenceId)}"]`)?.focus({ preventScroll: true });
      } break;
      case "personal-back-download": if (reviewing?.kind === "copy") {
        const { id } = reviewing;
        reviewing = null;
        hooks.openDownload(id);
      } break;
      case "personal-destination": hooks.chooseFolder(); break;
      case "personal-only-selected":
        onlySelected = !onlySelected;
        hooks.render();
        if (!onlySelected && !selected.size) document.getElementById("personal-folder-query")?.focus({ preventScroll: true });
        break;
      case "personal-mark-visible": {
        if (reviewing || onlySelected) break;
        const marked = new Set<string>();
        for (const { entry, index } of visibleFolderEntries()) {
          if (selected.size >= selectionLimit) break;
          if (entry.directory || selected.has(index)) continue;
          selected.add(index);
          marked.add(label(entry.path));
        }
        selectionChanges = selectionChanges.filter(item => !marked.has(item.path));
        onlySelected = selected.size > 0;
        hooks.render();
        document.getElementById("personal-only-selected")?.focus({ preventScroll: true });
        if (selected.size >= selectionLimit) hooks.notify(t("Límite de 200 archivos por lote alcanzado.", "The 200-file batch limit is reached."));
      } break;
      case "personal-add": {
        const kind = element.dataset.kind;
        if (kind === "webdav" || kind === "sftp" || kind === "nas") {
          const previous = editor;
          cleanDraft();
          if (previous !== kind) editor = kind;
          error = null;
          hooks.render();
          document.getElementById("personal-name")?.focus();
        }
      } break;
      case "personal-browse":
        if (status?.servers.some(server => server.id === id)) {
          hooks.openBrowser();
          await browse(id, []);
          focusFolder();
        }
        break;
      case "personal-folder-path": {
        const depth = Number(element.dataset.index);
        if (!serverId || !Number.isInteger(depth) || depth < 0 || depth >= path.length) break;
        const previous = path.slice(0, depth + 1);
        await browse(serverId, previous.slice(0, -1));
        focusFolder(previous);
        break;
      }
      case "personal-reload": if (serverId) {
        await browse(serverId, path, reviewing, true);
        const summary = document.getElementById("personal-selection-review-title");
        if (summary) summary.focus();
        else if (reviewing?.kind === "copy" && !folderError()) document.getElementById("personal-review-status")?.focus({ preventScroll: true });
        else document.getElementById("personal-reload")?.focus({ preventScroll: true });
      } break;
      case "personal-folder": {
        const entry = entries?.[Number(element.dataset.index)];
        if (serverId && entry?.directory) {
          await browse(serverId, entry.path);
          focusFolder();
        }
      } break;
      case "personal-key": await run("save", async () => {
        const key = await hooks.command<string | null>("personal_server_choose_key");
        if (key) { draft.identity = key; trust = null; }
      }); break;
      case "personal-trust": {
        const confirmed = trust;
        if (confirmed) await run("save", async () => {
          trust = null;
          status = await hooks.command<ServerStatus>("personal_server_trust_sftp", { name: draft.name, ...confirmed });
          cleanDraft();
        });
      } break;
      case "personal-reference": referenceId = id; hooks.render(); break;
      case "personal-remove":
      case "personal-remove-reference": await run("save", async () => {
        status = await hooks.command<ServerStatus>("personal_server_remove", { id, reference: name === "personal-remove-reference" });
        if (name === "personal-remove-reference") referenceIssues.delete(id);
        else {
          for (const [key, selection] of folderSelections) {
            if (selection.serverId === id) folderSelections.delete(key);
          }
        }
        if (id === referenceId) referenceId = "";
        if (id === serverId) { serverId = ""; entries = null; path = []; reviewing = null; pendingRefresh = []; selectionChanges = []; selected.clear(); }
      }); break;
      case "personal-review-reference": {
        const reference = activeReference();
        if (!reference || !status?.servers.some(server => server.id === reference.selection.serverId)) break;
        await openReview({ kind: "reference", id: reference.id, selection: reference.selection });
      } break;
      case "personal-index": if (selections.length) await run("index", async () => {
        status = await hooks.command<ServerStatus>("personal_server_index", { selections });
        if (reviewing?.kind === "reference") {
          const reference = status.references.find(ref => ref.id === reviewing?.id);
          reviewing = reference ? { kind: "reference", id: reference.id, selection: reference.selection } : null;
        }
        selected.clear();
        onlySelected = false;
        hooks.notify(t("Referencias guardadas en Biblioteca.", "References saved in Library."), "success");
      }); break;
      case "personal-copy":
      case "personal-copy-version":
      case "personal-copy-reference": {
        const reference = activeReference();
        const useReference = name === "personal-copy-reference";
        if (useReference && reference) {
          const current = referenceCopy(reference);
          if (referenceIssue(reference) || current && activeCopy(current)) break;
        }
        const recovering = name === "personal-copy-version";
        const reviewed = recovering && reviewing?.kind === "copy" && !queuedCopy && !copyReviewExpired() ? entries?.[reviewedIndex()] : undefined;
        const files = recovering ? reviewed ? [{ serverId, path: reviewed.path, stamp: reviewed.stamp }] : []
          : useReference ? reference ? [reference.selection] : [] : selections;
        if (files.length) await run("copy", async () => {
          const jobs = await hooks.command<Job[]>("personal_server_copy", { selections: files, referenceId: useReference ? reference?.id : null,
            clientRequest: crypto.randomUUID() });
          if (recovering) {
            const [job] = jobs;
            if (!job) throw new Error(t("La cola no devolvió un trabajo para esta copia.", "The queue did not return a job for this copy."));
            queuedCopy = job;
          }
          selected.clear();
          onlySelected = false;
          if (!useReference) referenceId = "";
          await hooks.refresh();
          if (!recovering) hooks.notify(t("Copia añadida a Descargas.", "Copy added to Downloads."), "success");
        });
        if (useReference && !error) document.getElementById("personal-reference-copy-job")?.focus({ preventScroll: true });
        if (recovering && queuedCopy) document.getElementById("personal-review-status")?.focus();
        else if (recovering && copyReviewExpired()) document.getElementById("personal-review-copy-again")?.focus();
      } break;
      default: return false;
    }
    if ((name === "personal-index" || name === "personal-copy") && selectionError()) {
      document.getElementById("personal-review-selection")?.focus();
    }
    return true;
  }

  return { load, selectCopyReference, renderBrowser, renderConnections, renderReferences, handleInput, handleSubmit, handleClick,
    reviewCopy: (id: string, selection: PersonalSelection) => openReview({ kind: "copy", id, selection }) };
}
