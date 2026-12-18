import type { LibraryItem } from "./contracts";

export function researchOrigin(item: LibraryItem) {
  const contentId = item.details?.contentId ?? "";
  const paper = /^arxiv:((?:\d{4}\.\d{4,5}|[a-z][a-z.-]{0,39}\/\d{7})v[1-9]\d*)$/i.exec(contentId)?.[1];
  if (paper) return { identifier: paper, url: `https://arxiv.org/abs/${paper}` };

  const record = /^zenodo:([1-9]\d{0,19}):.+$/.exec(contentId)?.[1];
  if (record) return { identifier: record, url: `https://zenodo.org/records/${record}` };
}
