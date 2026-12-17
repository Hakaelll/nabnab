import { escapeHtml as h, type Copy, type Job, type JobSource, type LibraryItem, type Snapshot } from "./contracts";
import { bytesLabel } from "./presentation";
import { action, icon, stateLabel } from "./views-common";

type ImageExportSource = Extract<JobSource, { kind: "upscale" | "background" | "sticker" }>;

export function publishedImageOutput(job: Job, library: LibraryItem[]): LibraryItem | undefined {
  const { source } = job;
  if (source.kind !== "upscale" && source.kind !== "background" && source.kind !== "sticker") return;
  if (job.state !== "completed" || job.outputs.length !== 1) return;
  return library.find(item => !item.missing && item.path === job.outputs[0] && item.parentId === source.selection.libraryId);
}

export function nextImageAction(job: Job, item: LibraryItem | undefined, t: Copy): string {
  if (item?.kind !== "image") return "";
  const { source } = job;
  const next = source.kind === "upscale" && /\.png$/i.test(item.name)
    ? { action: "background-from-upscale", label: t("Eliminar fondo", "Remove background") }
    : source.kind === "background" && source.selection.options.fill?.kind === "transparent"
      ? { action: "sticker-from-cutout", label: t("Crear sticker", "Create sticker") }
      : null;
  return next ? action(next.action, next.label, "image", "secondary",
    `data-id="${h(item.id)}" aria-label="${h(`${next.label} · ${item.name}`)}"`) : "";
}

export function imageExports(snapshot: Snapshot, kind: ImageExportSource["kind"], t: Copy): string {
  const jobs = snapshot.jobs.filter((job): job is Job & { source: ImageExportSource } => job.source.kind === kind);
  const latest = jobs.at(-1);
  if (!latest) return "";
  const batch = latest.groupId ? jobs.filter(job => job.groupId === latest.groupId) : [latest];
  const rows = batch.map(job => ({ job, item: publishedImageOutput(job, snapshot.library) }));
  const available = rows.filter(row => row.item).length;
  const visible = rows.filter(({ job, item }) => item || job.state !== "completed");
  if (!visible.length) return "";
  const share = t("Enviar a dispositivo", "Send to device");
  return `<section class="asset-review asset-exports" aria-labelledby="asset-exports-title">
    <div class="section-heading"><h3 id="asset-exports-title">${t("Última exportación", "Latest export")}</h3>
      ${batch.length > 1 ? `<span role="status">${t(`${available} de ${batch.length} disponibles`, `${available} of ${batch.length} available`)}</span>` : ""}</div>
    <ul class="asset-export-files">${visible.map(({ job, item }) => {
      if (!item) {
        const label = t("Ver en Descargas", "View in Downloads");
        return `<li><div class="asset-export-file">${icon("downloads")}
          <span><strong>${h(job.title)}</strong><small><span role="status">${stateLabel(job.state, t)}</span> · ${h(job.folder)}</small></span></div>
          ${action("inspect-job", label, "arrow", "secondary",
            `data-id="${h(job.id)}" data-focus-inspector aria-label="${h(`${label} · ${job.title}`)}"`)}
        </li>`;
      }
      const id = h(item.id);
      const dimensions = item.width && item.height ? `${item.width} × ${item.height} px · ` : "";
      const next = nextImageAction(job, item, t);
      const open = t("Ver en Biblioteca", "View in Library");
      return `<li><button type="button" class="asset-export-file asset-export-open" data-action="inspect-media" data-id="${id}" data-focus-inspector
        aria-label="${h(`${open} · ${item.name}`)}">${icon(item.kind === "video" ? "video" : "image")}
        <span><strong>${h(item.name)}</strong><small>${dimensions}${bytesLabel(item.size)}</small></span>${icon("arrow")}</button>
        <div class="button-group">${next}${action("share-file", share, "arrow", next ? "quiet" : "secondary",
          `id="asset-export-share-${id}" data-id="${id}" aria-label="${h(`${share} · ${item.name}`)}"`)}</div>
      </li>`;
    }).join("")}</ul>
  </section>`;
}
