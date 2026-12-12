import { escapeHtml as h, type Copy, type LibraryItem } from "./contracts";
import { bytesLabel, durationLabel } from "./presentation";
import { icon } from "./views-common";

// Use the library's bounded thumbnail queue. Opening a picker must never start
// a decoder or request a full original for each candidate.
export function toolPoster(item: LibraryItem): string {
  const audio = item.kind === "audio";
  const artwork = !item.missing && (item.kind === "image" || item.kind === "video"
    || audio && (item.details?.audioCover || item.details?.audio?.embeddedCover));
  const glyph = audio ? "record" : item.kind === "video" ? "video" : "image";
  return `<span class="tool-poster" aria-hidden="true" data-kind="${glyph}" ${artwork ? `data-thumbnail-id="${h(item.id)}"` : ""}>${icon(glyph)}</span>`;
}

export function toolChoice(item: LibraryItem, t: Copy): string {
  const detail = item.missing ? t("No encontrado", "Missing file") : [
    item.width && item.height ? `${item.width} × ${item.height}` : "",
    item.duration != null ? durationLabel(item.duration) : "",
    bytesLabel(item.size),
  ].filter(Boolean).join(" · ");
  return `${toolPoster(item)}<span class="tool-file-info" title="${h(item.name)}">
    <strong>${h(item.name)}</strong><small aria-hidden="true">${h(detail)}</small></span>`;
}

export function selectedSource(item: LibraryItem | undefined, t: Copy): string {
  if (!item) return "";
  return `<div class="tool-current">${toolChoice(item, t)}</div>`;
}
