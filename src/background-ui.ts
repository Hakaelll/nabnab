import { selectedSource, toolChoice } from "./tool-preview";
import "./background.css";
import { bindComparisonPan } from "./comparison-pan";
import { escapeHtml as h, type BackgroundFill, type Copy, type Snapshot } from "./contracts";
import { imageExports } from "./image-exports";
import { createImageToolRequest, imagePreviewStale, imagePreviewStaleMessage } from "./image-tool-request";
import { action, icon, option } from "./views-common";

type Format = "png" | "webp";
type Surface = "grid" | "light" | "dark";
type Comparison = "mask" | "overlay" | "original";
interface Component { id: string; installed: boolean; enabled: boolean; available: boolean; size: number }
interface Preview { previewId: number; dimensions: { width: number; height: number }; result: number[]; mask: number[]; original: number[] }
interface Hooks {
  snapshot(): Snapshot;
  command<T>(name: string, args?: Record<string, unknown>): Promise<T>;
  render(): void;
  refresh(): Promise<void>;
  notify(message: string): void;
  components(): void;
  t: Copy;
}

function pngUrl(data: number[]) {
  let binary = "";
  for (let offset = 0; offset < data.length; offset += 16384) binary += String.fromCharCode(...data.slice(offset, offset + 16384));
  return "data:image/png;base64," + btoa(binary);
}

export function createBackgroundTool(hooks: Hooks) {
  const { t } = hooks;
  let component: Component | null = null;
  let libraryId = "", query = "", picking = false;
  let edge = 0, softness = 1, format: Format = "png", transparent = true, color = "#f2f2f3";
  let surface: Surface = "grid";
  let zoomed = false;
  let view: Comparison = "mask";
  let pan = { x: 0.5, y: 0.5 };
  let preview: (Pick<Preview, "previewId" | "dimensions"> & Record<"result" | "mask" | "original", string>) | null = null;
  let error = "";
  const request = createImageToolRequest(hooks, (_, message) => {
    if (message === imagePreviewStale) preview = null;
    error = message ?? "";
  });
  const images = () => hooks.snapshot().library.filter(item => item.kind === "image" && !item.missing && /\.(png|jpe?g|webp)$/i.test(item.name));
  const selected = () => images().find(item => item.id === libraryId);
  const ready = () => component?.installed && component.enabled && component.available;
  const disabled = () => request.busy ? "disabled" : "";
  const edgeLabel = () => `${edge > 0 ? "+" : ""}${edge} px`;
  const edgePosition = () => (edge + 8) * 6.25;

  async function load() {
    try { component = (await hooks.command<Component[]>("optional_components")).find(entry => entry.id === "background") ?? null; }
    catch (cause) { error = cause instanceof Error ? cause.message : String(cause); }
    hooks.render();
  }

  function options() {
    const fill: BackgroundFill = transparent ? { kind: "transparent" }
      : { kind: "solid", rgb: [1, 3, 5].map(offset => Number.parseInt(color.slice(offset, offset + 2), 16)) };
    return { format, fill, edge, softness };
  }

  function leave() {
    request.cancel();
    preview = null;
    error = "";
  }

  function selectInput(id: string) {
    if (request.busy || !images().some(item => item.id === id)) return false;
    if (libraryId !== id) { zoomed = false; pan = { x: 0.5, y: 0.5 }; }
    libraryId = id;
    picking = false;
    preview = null;
    error = "";
    return true;
  }

  function sources() {
    const matches = images().filter(item => item.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
    return `<section class="background-inputs">
      <div class="section-heading"><h3>${t("Entrada", "Input")}</h3><div class="button-group">
        ${action("import-files", t("Importar", "Import"), "add", "quiet", disabled())}
        ${action("background-picker", picking ? t("Cerrar lista", "Close list") : t("Elegir imagen", "Choose image"), "folder", "secondary", `aria-expanded="${picking}" aria-controls="background-picker" ${disabled()}`)}
      </div></div><div class="background-source">${selectedSource(selected(),t) || t("Elige un PNG, JPEG o WebP de Biblioteca.", "Choose a PNG, JPEG or WebP from Library.")}</div>
      <div id="background-picker" ${picking ? "" : "hidden"}><label for="background-query">${t("Buscar en Biblioteca", "Find in Library")}
        <input id="background-query" type="search" value="${h(query)}" ${disabled()}>
      </label>${matches.length ? `<div class="library-picker asset-picker"><ul>${matches.slice(0, 200).map(item => `<li><label>
        <input type="radio" name="background-input" value="${h(item.id)}" ${item.id === libraryId ? "checked" : ""} ${disabled()}>
        ${toolChoice(item,t)}</label></li>`).join("")}</ul></div>`
        : `<p class="field-note">${t("Importa una imagen o cambia la búsqueda.", "Import an image or change the search.")}</p>`}
      ${matches.length > 200 ? `<p class="field-note">${t("Se muestran 200 imágenes. Acota la búsqueda.", "Showing 200 images. Narrow the search.")}</p>` : ""}</div>
    </section>`;
  }

  function settings() {
    return `<fieldset class="asset-settings background-settings" ${disabled()}><legend>${t("Bordes y salida", "Edges and output")}</legend>
      <div class="background-fields">
        <label class="background-range" for="background-edge"><span>${t("Contraer / expandir", "Contract / expand")}</span>
          <output for="background-edge" aria-hidden="true">${edgeLabel()}</output>
          <input type="range" id="background-edge" min="-8" max="8" step="1" value="${edge}"
            aria-valuetext="${edge} px" style="--range-start:${Math.min(50, edgePosition())}%;--range-end:${Math.max(50, edgePosition())}%"></label>
        <label class="background-range" for="background-softness"><span>${t("Suavizado", "Smoothing")}</span>
          <output for="background-softness" aria-hidden="true">${softness}</output>
          <input type="range" id="background-softness" min="0" max="4" step="1" value="${softness}" style="--range-start:0%;--range-end:${softness * 25}%"></label>
      </div>
      <div class="background-fields">
        <label for="background-fill">${t("Fondo de salida", "Output background")}<select id="background-fill">
          ${option("transparent", t("Transparente", "Transparent"), transparent ? "transparent" : "solid")}
          ${option("solid", t("Color sólido", "Solid color"), transparent ? "transparent" : "solid")}</select></label>
        ${transparent ? "" : `<label for="background-color">${t("Color", "Color")}<input id="background-color" type="color" value="${h(color)}"></label>`}
        <label for="background-format">${t("Formato", "Format")}<select id="background-format">
          ${option("png", "PNG", format)}${option("webp", t("WebP sin pérdida", "Lossless WebP"), format)}</select></label>
      </div>
      <p class="field-note">${t("Ajusta el borde si quedan halos o se pierden detalles finos del sujeto.", "Adjust the edge if a halo remains or fine subject detail is lost.")}</p>
    </fieldset>`;
  }

  function comparison() {
    if (error === imagePreviewStale) return `<p class="background-empty asset-error" role="alert">${imagePreviewStaleMessage(t)}</p>`;
    if (!preview) return `<p class="background-empty">${t("Genera una muestra para revisar el recorte y su máscara.", "Generate a preview to review the cutout and its mask.")}</p>`;
    const { width, height } = preview.dimensions;
    const overlay = view === "overlay";
    const viewport = (label: string) => zoomed ? `role="region" tabindex="0" aria-label="${label}" aria-describedby="background-pan-note"` : "";
    return `<div class="background-pair" data-zoomed="${zoomed}" data-overlay="${overlay}" style="--background-ratio:${width} / ${height}">
      <figure><figcaption>${overlay ? t("Resultado con máscara", "Result with mask") : t("Resultado", "Result")}</figcaption>
        <div class="asset-preview-image" id="background-result" data-surface="${surface}" ${viewport(t("Resultado ampliado", "Zoomed result"))}>
          <img src="${preview.result}" alt="${t("Sujeto con el fondo de salida elegido", "Subject with the selected output background")}">
          ${overlay ? `<span class="background-mask-overlay" style="--background-mask:url('${preview.mask}')" aria-hidden="true"></span>` : ""}
        </div>
      </figure>
      ${view === "original" ? `<figure><figcaption>${t("Original", "Original")}</figcaption><div class="asset-preview-image" id="background-original" data-surface="${surface}" ${viewport(t("Original ampliado", "Zoomed original"))}>
        <img src="${preview.original}" alt="${t("Imagen antes del recorte", "Image before the cutout")}"></div></figure>`
        : overlay ? "" : `<figure><figcaption>${t("Máscara", "Mask")}</figcaption><div class="asset-preview-image" id="background-mask" ${viewport(t("Máscara ampliada", "Zoomed mask"))}>
        <img src="${preview.mask}" alt="${t("Máscara de opacidad: blanco conserva, negro recorta", "Opacity mask: white keeps, black removes")}"></div></figure>`}
    </div>
    <div class="background-review-controls"><span class="field-note">${width} × ${height} px</span>
      ${overlay ? `<span class="background-mask-key">${t("Zona eliminada", "Removed area")}</span>` : ""}
      ${transparent ? `<label for="background-surface">${t("Inspeccionar sobre", "Inspect on")}<select id="background-surface">
        ${option("grid", t("Cuadrícula", "Checkerboard"), surface)}${option("light", t("Claro", "Light"), surface)}${option("dark", t("Oscuro", "Dark"), surface)}
      </select></label>` : ""}</div>
    ${zoomed ? `<p class="field-note" id="background-pan-note">${overlay
      ? t("Desplaza la muestra con las barras o las flechas.", "Scroll the preview with its scrollbars or the arrow keys.")
      : t("Desplaza cualquiera de las dos vistas con las barras o las flechas. La otra sigue el mismo punto.", "Scroll either view with its scrollbars or the arrow keys. The other follows the same point.")}</p>` : ""}`;
  }

  function bind() {
    if (!zoomed) return;
    const result = document.getElementById("background-result");
    const reference = document.getElementById("background-mask") ?? document.getElementById("background-original");
    if (!result) return;
    bindComparisonPan(reference ? [result, reference] : [result], pan);
  }

  function render() {
    const status = ready() ? "" : `<div class="upscale-component"><div><strong>U²-Net small · Windows ML</strong>
      <p class="field-note">${t("Instala y activa el modelo desde Ajustes. La segmentación se ejecuta en CPU.", "Install and enable the model in Settings. Segmentation runs on the CPU.")}</p>
      ${component ? `<small>${new Intl.NumberFormat(t("es", "en"), { maximumFractionDigits: 1 }).format(component.size / 1048576)} MiB · ${t("modelo local", "local model")}</small>` : ""}</div>
      ${action("background-component", t("Ver componentes", "View components"), "settings", "secondary")}</div>`;
    return `<section class="tool-section image-assets-panel background-tool">
      <header class="asset-panel-heading"><span>${icon("cutout")}</span><div><h2>${t("Eliminar fondo", "Remove background")}</h2>
        <p>${t("Separa el sujeto y revisa el borde antes de exportar una copia.", "Isolate the subject and review its edge before exporting a copy.")}</p></div></header>
      ${status}<form id="background-form">${sources()}${settings()}
        <section class="asset-review background-review" aria-labelledby="background-preview-title">
          <div class="section-heading"><h3 id="background-preview-title">${t("Muestra", "Preview")}</h3><div class="button-group">
            ${action("background-preview", t("Generar muestra", "Generate preview"), "image", "secondary", !ready() || !selected() || request.busy ? "disabled" : "")}
            ${request.requestId ? action("background-cancel", t("Cancelar muestra", "Cancel preview"), "close", "quiet") : ""}
          </div></div>
          <div id="background-sample">${preview ? `<div class="background-view-actions button-group">
            ${action("background-original", t("Comparar con original", "Compare with original"), "image", "quiet", `aria-pressed="${view === "original"}"`)}
            ${action("background-overlay", t("Superponer máscara", "Overlay mask"), "copy", "quiet", `aria-pressed="${view === "overlay"}"`)}
            ${action("background-zoom", t("Ampliar muestra 2×", "Zoom preview 2×"), "search", "quiet", `aria-pressed="${zoomed}"`)}
          </div>` : ""}
          ${comparison()}</div>
          ${request.busy ? `<p role="status" class="field-note">${request.requestId ? t("Separando el sujeto en este equipo…", "Isolating the subject on this device…") : t("Añadiendo a la cola…", "Adding to the queue…")}</p>` : ""}
          ${error && error !== imagePreviewStale ? `<p role="alert" class="asset-error">${h(error)}</p>` : ""}
        </section>
        <div class="asset-destination"><span>${t("Destino", "Destination")}<span class="path">${h(hooks.snapshot().settings.folder)}</span></span>
          ${action("choose-folder", t("Cambiar carpeta", "Change folder"), "folder", "quiet", disabled())}</div>
        <div class="asset-submit"><p class="field-note">${t("La copia aparece en Biblioteca vinculada al original.", "The copy appears in Library linked to the original.")}</p>
          <button type="submit" class="button primary" ${!preview || request.busy || picking || !ready() || !selected() ? "disabled" : ""}>${t("Exportar en la cola", "Queue export")}</button></div>
      </form>${imageExports(hooks.snapshot(), "background", t)}</section>`;
  }

  async function click(kind: string) {
    switch (kind) {
      case "background-component": hooks.components(); return true;
      case "background-picker":
        picking = !picking; hooks.render();
        if (picking) document.getElementById("background-query")?.focus();
        return true;
      case "background-preview":
        if (!request.busy && ready() && selected()) {
          preview = null;
          await request.run("preview", async (requestId, isCurrent) => {
            const { result, mask, original, ...details } = await hooks.command<Preview>("background_preview", { libraryId, options: options(), requestId });
            if (isCurrent()) preview = { ...details, result: pngUrl(result), mask: pngUrl(mask), original: pngUrl(original) };
          });
        }
        return true;
      case "background-cancel":
        request.cancel(); hooks.render();
        document.querySelector<HTMLElement>('[data-action="background-preview"]')?.focus({ preventScroll: true });
        return true;
      case "background-zoom":
        if (preview) { zoomed = !zoomed; hooks.render(); }
        return true;
      case "background-overlay":
        if (preview) { view = view === "overlay" ? "mask" : "overlay"; hooks.render(); }
        return true;
      case "background-original":
        if (preview) { view = view === "original" ? "mask" : "original"; hooks.render(); }
        return true;
      default: return false;
    }
  }

  function adjustEdge(target: HTMLInputElement) {
    let value: string;
    switch (target.id) {
      case "background-edge":
        edge = target.valueAsNumber;
        value = edgeLabel();
        target.setAttribute("aria-valuetext", `${edge} px`);
        target.style.setProperty("--range-start", `${Math.min(50, edgePosition())}%`);
        target.style.setProperty("--range-end", `${Math.max(50, edgePosition())}%`);
        break;
      case "background-softness":
        softness = target.valueAsNumber;
        value = String(softness);
        target.style.setProperty("--range-end", `${softness * 25}%`);
        break;
      default: return false;
    }
    const output = target.parentElement?.querySelector("output");
    if (output) output.value = value;
    if (preview || error) {
      preview = null;
      error = "";
      const sample = document.getElementById("background-sample");
      if (sample) sample.innerHTML = comparison();
      document.querySelector("#background-form .asset-error")?.remove();
      const submit = document.querySelector<HTMLButtonElement>('#background-form button[type="submit"]');
      if (submit) submit.disabled = true;
    }
    return true;
  }

  function input(target: HTMLElement) {
    if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return false;
    if (target.id === "background-query") { query = target.value; hooks.render(); return true; }
    if (target.id === "background-surface") { surface = target.value as Surface; hooks.render(); return true; }
    if (target.name === "background-input") {
      if (selectInput(target.value)) {
        hooks.render();
        document.getElementById("background-edge")?.focus({ preventScroll: true });
      }
      return true;
    }
    else switch (target.id) {
      case "background-fill": transparent = target.value === "transparent"; break;
      case "background-color": color = target.value; break;
      case "background-format": format = target.value as Format; break;
      default: return false;
    }
    preview = null; error = ""; hooks.render();
    return true;
  }

  async function submit(form: HTMLFormElement) {
    if (form.id !== "background-form") return false;
    if (preview && ready() && selected() && !picking) {
      const previewId = preview.previewId;
      await request.run("queue", async () => {
        await hooks.command("queue_background", { libraryId, options: options(), previewId, clientRequest: crypto.randomUUID() });
        preview = null; await hooks.refresh();
        hooks.notify(t("Recorte añadido a Descargas.", "Cutout added to Downloads."));
      });
      if (error === imagePreviewStale) document.querySelector<HTMLElement>('[data-action="background-preview"]')?.focus();
    }
    return true;
  }

  return { render, bind, load, selectInput, click, input, adjustEdge, submit, leave };
}
