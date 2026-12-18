import type { LibraryItem } from "./contracts";

export function researchIdentifier(input: string) {
  const value = input.trim();
  const arxiv = /^(?:arxiv:\s*)?((?:\d{2}(?:0[1-9]|1[0-2])\.\d{4,5}|[a-z][a-z.-]{0,39}\/\d{2}(?:0[1-9]|1[0-2])\d{3})(?:v[1-9]\d{0,9})?)$/i.exec(value)?.[1];
  if (arxiv) return { provider: "arXiv", identifier: arxiv, url: `https://arxiv.org/abs/${arxiv}` };

  const record = /^zenodo:\s*([1-9]\d{0,19})$/i.exec(value)?.[1];
  if (record) return { provider: "Zenodo", identifier: record, url: `https://zenodo.org/records/${record}` };
  const doi = /^(?:doi:\s*)?(10\.5281\/zenodo\.[1-9]\d{0,19})$/i.exec(value)?.[1]?.toLowerCase();
  if (doi) return { provider: "Zenodo", identifier: doi, url: `https://doi.org/${doi}` };
}

export function researchOrigin(item: LibraryItem) {
  const contentId = item.details?.contentId ?? "";
  const paper = /^arxiv:((?:\d{4}\.\d{4,5}|[a-z][a-z.-]{0,39}\/\d{7})v[1-9]\d*)$/i.exec(contentId)?.[1];
  if (paper) return { identifier: paper, url: `https://arxiv.org/abs/${paper}` };

  const record = /^zenodo:([1-9]\d{0,19}):.+$/.exec(contentId)?.[1];
  if (record) return { identifier: record, url: `https://zenodo.org/records/${record}` };
}
