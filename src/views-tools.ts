import { toolChoice, toolPoster } from "./tool-preview";
import { bytesLabel, durationLabel } from "./presentation";
import { escapeHtml as h, localMediaUrl, type Copy, type Snapshot, type ToolsView, type ToolKind, type ToolOptions } from "./contracts";
import { action, icon, option, type Icon } from "./views-common";
import { transcriptionModelPanel } from "./transcription-ui";

const toolGroups: { key: string; es: string; en: string; kinds: ToolKind[] }[] = [
  { key: "video", es: "Vídeo", en: "Video", kinds: ["convert", "trim", "compress", "animate", "frame", "contactSheet", "rotate", "crop", "mute"] },
  { key: "audio", es: "Audio", en: "Audio", kinds: ["extractAudio", "audioProcess"] },
  { key: "image", es: "Imágenes", en: "Images", kinds: ["imageConvert"] },
  { key: "subtitles", es: "Voz y subtítulos", en: "Speech and subtitles", kinds: ["transcribe"] },
];
const symbols = {convert:"convert",extractAudio:"audio",trim:"scissors",compress:"compress",animate:"film",frame:"frame",contactSheet:"grid",rotate:"retry",crop:"crop",mute:"muted",audioProcess:"mixer",imageConvert:"image",transcribe:"audio"} satisfies Record<ToolKind,Icon>;

export function toolDestinations(t: Copy) {
  return toolGroups.flatMap(group => group.kinds.map(id => ({
    id, label: toolName(id, t), group: t(group.es, group.en), glyph: symbols[id],
  })));
}

const catalogGroups = [
  ["video", "Vídeo", "Video", "video"],
  ["audio", "Audio y voz", "Audio and voice", "wave"],
  ["image", "Imágenes", "Images", "image"],
  ["subtitles", "Subtítulos", "Subtitles", "captions"],
  ["documents", "Documentos", "Documents", "document"],
  ["files", "Archivos", "Files", "folder"],
  ["capture", "Captura", "Capture", "grid"],
] satisfies [string, string, string, Icon][];

const traces: Record<string, string> = {
  video: "M8 18H204V84H8ZM8 31H204M8 71H204M42 31V71M105 31V71M168 31V71M69 39V63L86 51Z",
  audio: "M8 51H29L35 44L43 63L53 26L63 75L74 34L82 63L93 49H108L117 30L127 70L137 41L149 54L157 51H204M8 25H204M8 77H204",
  image: "M26 32V17H51M160 17H185V32M185 70V85H160M51 85H26V70M41 71L77 43L99 61L130 31L171 71M115 27a6 6 0 1 1-12 0a6 6 0 1 1 12 0",
  subtitles: "M24 29H183V73H24ZM41 48H88M102 48H163M41 60H111M124 60H151M41 83H162",
  documents: "M62 12H127L149 34V91H62ZM127 12V34H149M78 48H132M78 60H132M78 72H113M44 31V83",
  files: "M16 37H54L65 48H102V80H16ZM110 19H148L159 30H195V62H110ZM102 64H152V71",
  capture: "M41 34V17H61M150 17H170V34M170 67V84H150M61 84H41V67M106 39A12 12 0 1 0 106 63A12 12 0 1 0 106 39M106 24V33M106 69V78",
};

export function toolsCatalog(directory: HTMLElement, t: Copy): string {
  const groups = catalogGroups.map(([key, es, en, glyph]) => ({
    key, label: t(es, en), glyph,
    tools: [...directory.querySelectorAll<HTMLButtonElement>(`[data-tool-category="${key}"] button[data-tool-name]`)],
  }));
  return `<section class="tool-catalog" aria-labelledby="tool-catalog-title">
    <div class="tool-catalog-index">
      <div class="tool-catalog-groups" role="group" aria-labelledby="tool-catalog-title">
        <h2 id="tool-catalog-title">${t("Categorías", "Categories")}</h2>
        ${groups.map(({ key, label, glyph, tools }) => `<button class="tool-catalog-item" type="button" data-action="tool-catalog-group"
          data-id="${key}" aria-pressed="false" aria-controls="tool-catalog-${key}">${icon(glyph)}<strong>${label}</strong>
          <small aria-hidden="true">${tools.length}</small></button>`).join("")}
      </div>
      <div class="tool-catalog-panels">
        ${groups.map(({ key, label, tools }) => `<section id="tool-catalog-${key}" class="tool-catalog-panel" data-catalog-panel="${key}" aria-label="${label}" hidden>
          <header><h3>${label}</h3><svg viewBox="-25 0 250 102" aria-hidden="true">
            <g transform="translate(7 5) skewX(-12) scale(.96 .89)">
              ${[5,4,3,2,1,0].map(layer => `<path transform="translate(${-6 * layer} ${3 * layer})" opacity="${layer ? .42 / layer : 1}" d="${traces[key]}"/>`).join("")}
            </g>
          </svg></header>
          <ul>${tools.map(tool => {
            const button = tool.cloneNode(true) as HTMLButtonElement;
            button.removeAttribute("id");
            button.removeAttribute("aria-pressed");
            button.dataset.catalogName = button.dataset.toolName;
            delete button.dataset.toolName;
            button.dataset.catalogGroup = key;
            button.className = "tool-catalog-operation";
            button.insertAdjacentHTML("beforeend", icon("arrow"));
            return `<li>${button.outerHTML}</li>`;
          }).join("")}</ul>
        </section>`).join("")}
        <p class="field-note" id="tool-catalog-empty" role="status" hidden>${t("No hay herramientas para esta búsqueda.", "No tools match this search.")}</p>
      </div>
    </div>
  </section>`;
}

function numeric(id: string, label: string, value: number, min: number, max: number, step = 1): string {
  return `<label>${label}<input id="${id}" type="number" min="${min}" max="${max}" step="${step}" required value="${value}"></label>`;
}

function expandedFields(options: ToolOptions, input: string | null, t: Copy): string {
  switch (options.kind) {
    case "transcribe": return `<label>${t("Modelo multilingüe", "Multilingual model")}<select id="tool-transcription-model">${option("tiny","Tiny · 77,7 MB",options.model)}${option("small","Small · 487,6 MB",options.model)}</select></label><label>${t("Idioma", "Language")}<select id="tool-transcription-language">${option("es",t("Español", "Spanish"),options.language)}${option("auto",t("Detectar automáticamente", "Detect automatically"),options.language)}${option("en",t("Inglés", "English"),options.language)}${option("fr",t("Francés", "French"),options.language)}${option("de",t("Alemán", "German"),options.language)}${option("pt",t("Portugués", "Portuguese"),options.language)}${option("it",t("Italiano", "Italian"),options.language)}</select></label>${numeric("tool-transcription-threads",t("Máximo de hilos CPU", "Maximum CPU threads"),options.threads,1,8)}<p class="field-note full-width">${t("Transcripción local en CPU. Crea un SRT nuevo, generado automáticamente y potencialmente inexacto. No sustituye los subtítulos del autor. Puedes buscar frases y exportar TXT, SRT o VTT desde Subtítulos en la biblioteca.", "Local CPU transcription. Creates a new automatically generated SRT that may be inaccurate. Does not replace the author's subtitles. Search phrases and export TXT, SRT or VTT from Subtitles in the library.")}</p>${transcriptionModelPanel(t)}`;
    case "animate": return `<label>${t("Formato", "Format")}<select id="tool-animation-format">${option("gif","GIF",options.format)}${option("webp",t("WebP · requiere codificador", "WebP · requires encoder"),options.format)}</select></label>${numeric("tool-start",t("Inicio · segundos", "Start · seconds"),options.start,0,86400,.01)}${numeric("tool-end",t("Fin · segundos", "End · seconds"),options.end,.01,86400,.01)}${numeric("tool-width",t("Ancho · píxeles", "Width · pixels"),options.width,16,1920)}${numeric("tool-fps","FPS",options.fps,1,60)}<p class="field-note full-width">${t("Hasta 5 minutos. El tamaño depende del movimiento, las dimensiones y los FPS. WebP necesita un componente FFmpeg con libwebp; el paquete actual permite GIF.", "Up to 5 minutes. Size depends on motion, dimensions and FPS. WebP needs an FFmpeg component with libwebp; the current bundle supports GIF.")}</p>`;
    case "frame": return `${numeric("tool-at",t("Posición · segundos", "Position · seconds"),options.at,0,86400,.01)}${numeric("tool-width",t("Ancho · píxeles", "Width · pixels"),options.width,16,8192)}<p class="field-note full-width">${t("Guarda un fotograma como PNG, sin modificar el vídeo.", "Saves a frame as PNG without changing the video.")}</p>`;
    case "contactSheet": return `${numeric("tool-columns",t("Columnas", "Columns"),options.columns,1,10)}${numeric("tool-rows",t("Filas", "Rows"),options.rows,1,10)}${numeric("tool-width",t("Ancho de miniatura · píxeles", "Thumbnail width · pixels"),options.width,64,640)}<p class="field-note full-width">${t("Distribuye capturas a lo largo del vídeo en una imagen PNG.", "Arranges snapshots from across the video in one PNG image.")}</p>`;
    case "rotate": return `<label>${t("Rotación en sentido horario", "Clockwise rotation")}<select id="tool-degrees">${[90,180,270].map(degrees=>option(String(degrees),`${degrees}°`,String(options.degrees))).join("")}</select></label><p class="field-note full-width">${t("Crea una copia H.264/AAC del vídeo o PNG de la imagen. No modifica el original.", "Creates an H.264/AAC video copy or a PNG image. Does not change the original.")}</p>`;
    case "crop": return `${numeric("tool-x","X",options.x,0,16384)}${numeric("tool-y","Y",options.y,0,16384)}${numeric("tool-width",t("Ancho · píxeles pares", "Width · even pixels"),options.width,2,16384,2)}${numeric("tool-height",t("Alto · píxeles pares", "Height · even pixels"),options.height,2,16384,2)}<p class="field-note full-width">${t("El encuadre debe quedar dentro de la imagen. El vídeo se recodifica como H.264/AAC; las imágenes se guardan como PNG.", "The crop must fit inside the frame. Video is re-encoded as H.264/AAC; images are saved as PNG.")}</p>`;
    case "mute": return `<p class="field-note full-width">${t("Copia el stream de vídeo a MKV y omite el audio. No recodifica el vídeo.", "Copies the video stream into MKV and omits audio. Does not re-encode video.")}</p>`;
    case "audioProcess": return `<label>${t("Operación", "Operation")}<select id="tool-audio-operation">${option("normalize",t("Normalizar sonoridad", "Normalize loudness"),options.operation)}${option("silence",t("Eliminar silencios", "Remove silence"),options.operation)}${option("denoise",t("Reducción básica de ruido", "Basic noise reduction"),options.operation)}</select></label><label>${t("Perfil de sonoridad", "Loudness profile")}<select id="tool-loudness-profile">${option("podcast",t("Podcast · −16 LUFS", "Podcast · −16 LUFS"),options.profile)}${option("broadcast",t("Emisión · −23 LUFS", "Broadcast · −23 LUFS"),options.profile)}${option("music",t("Música · −14 LUFS", "Music · −14 LUFS"),options.profile)}</select></label><p class="field-note full-width">${t("Genera M4A/AAC a 192 kbps. Normalización de una pasada. El perfil solo afecta a normalizar. Elimina silencios de más de 0,5 s por debajo de −45 dB; puede cortar voz baja. La reducción de ruido es básica.", "Creates M4A/AAC at 192 kbps. Single-pass normalization. The profile only affects normalization. Removes silence longer than 0.5 s below −45 dB; it may cut quiet speech. Noise reduction is basic.")}</p>${input?`<div class="trim-preview full-width"><audio controls preload="metadata" src="${localMediaUrl(input)}"></audio><p class="field-note">${t("Escucha el original antes de quitar silencios. Podrás comparar la copia en la biblioteca.", "Listen to the original before removing silence. Compare the processed copy in the library.")}</p></div>`:""}`;
    case "imageConvert": return `<label>${t("Formato de imagen", "Image format")}<select id="tool-image-format">${option("png","PNG",options.format)}${option("jpg","JPEG",options.format)}${option("webp",t("WebP · requiere codificador", "WebP · requires encoder"),options.format)}</select></label>${numeric("tool-width",t("Ancho · 0 conserva el original", "Width · 0 keeps original"),options.width,0,8192)}${numeric("tool-image-quality",t("Calidad · JPEG/WebP", "Quality · JPEG/WebP"),options.quality,1,100)}<label class="check-label full-width"><input id="tool-strip-metadata" type="checkbox" ${options.stripMetadata?'checked':''}>${t("Eliminar metadatos de la copia", "Remove metadata from the copy")}</label><p class="field-note full-width">${t("Conserva proporciones y aplica la orientación detectada. Rechaza conversiones estáticas de archivos animados y JPEG si no puede conservar transparencia. PNG comprime sin pérdida. WebP requiere un codificador no incluido en el paquete actual.", "Keeps proportions and applies detected orientation. Rejects static conversion of animated files and JPEG when transparency cannot be preserved. PNG compression is lossless. WebP requires an encoder absent from the current bundle.")}</p>`;
    default: return "";
  }
}

export function readExpandedToolOptions(kind: ToolKind, value: (id: string) => string, checked: (id: string) => boolean): ToolOptions {
  const number = (id: string): number => { const result = Number(value(id)); if (!Number.isFinite(result)) throw new Error("Enter a valid number."); return result; };
  switch (kind) {
    case "transcribe": { const model=value("tool-transcription-model");if(model!=="tiny"&&model!=="small")throw new Error("Choose a multilingual model.");return {kind,model,language:value("tool-transcription-language"),threads:number("tool-transcription-threads")}; }
    case "animate": { const format=value("tool-animation-format"); if(format!=="gif"&&format!=="webp")throw new Error("Choose GIF or WebP."); return {kind,format,start:number("tool-start"),end:number("tool-end"),width:number("tool-width"),fps:number("tool-fps")}; }
    case "frame": return {kind,at:number("tool-at"),width:number("tool-width")};
    case "contactSheet": return {kind,columns:number("tool-columns"),rows:number("tool-rows"),width:number("tool-width")};
    case "rotate": { const degrees=number("tool-degrees"); if(degrees!==90&&degrees!==180&&degrees!==270)throw new Error("Choose a valid rotation."); return {kind,degrees}; }
    case "crop": return {kind,x:number("tool-x"),y:number("tool-y"),width:number("tool-width"),height:number("tool-height")};
    case "mute": return {kind};
    case "audioProcess": { const operation=value("tool-audio-operation"),profile=value("tool-loudness-profile"); if(operation!=="normalize"&&operation!=="silence"&&operation!=="denoise")throw new Error("Choose an audio operation."); if(profile!=="podcast"&&profile!=="broadcast"&&profile!=="music")throw new Error("Choose a loudness profile."); return {kind,operation,profile}; }
    case "imageConvert": { const format=value("tool-image-format");if(format!=="jpg"&&format!=="png"&&format!=="webp")throw new Error("Choose an image format.");return {kind,format,width:number("tool-width"),quality:number("tool-image-quality"),stripMetadata:checked("tool-strip-metadata")}; }
    default: throw new Error("Choose an available tool.");
  }
}

export function toolName(kind: ToolsView["kind"], t: Copy): string {
  switch(kind) { case "convert":return t("Convertir", "Convert"); case "extractAudio":return t("Extraer audio", "Extract audio"); case "trim":return t("Recortar", "Trim"); case "compress":return t("Comprimir", "Compress");
    case "animate":return t("GIF / WebP animado", "Animated GIF / WebP");
    case "frame":return t("Capturar fotograma", "Capture frame");
    case "contactSheet":return t("Hoja de contacto", "Contact sheet");
    case "rotate":return t("Rotar", "Rotate");
    case "crop":return t("Recortar encuadre", "Crop frame");
    case "mute":return t("Quitar audio", "Remove audio");
    case "audioProcess":return t("Procesar audio", "Process audio");
    case "imageConvert":return t("Convertir imágenes", "Convert images");
    case "transcribe":return t("Transcribir", "Transcribe"); }
}
export function toolsView(snapshot: Snapshot, view: ToolsView, t: Copy, catalog: boolean): string {
  const inputs=snapshot.library.filter(item=>view.ids.has(item.id)&&(item.kind==='audio'||item.kind==='video'||item.kind==='image'));
  const options=view.options;
  const category = toolGroups.find(group => group.kinds.includes(view.kind));
  const pickInputs = `<div class="button-group">${action("pick-tool-files",t("Importar archivos", "Import files"),"add",inputs.length?"quiet":"secondary")}${action("pick-tool-library",t("Elegir de biblioteca", "Choose from library"),"library","quiet")}</div>`;
  return `<div class="page-heading"><div><h1>${t("Herramientas", "Tools")}</h1><p>${t("Procesa archivos en este equipo. Los originales se conservan.", "Process files on this computer. Originals are preserved.")}</p></div>${catalog ? "" : action("tool-catalog-open", t("Ver categorías", "Browse categories"), "grid", "quiet")}</div><div class="tool-studio"><aside class="tool-directory"><label class="tool-search">${t("Buscar herramienta", "Find a tool")}<input id="tool-search" type="search" placeholder="${t("GIF, audio, imágenes…", "GIF, audio, images…")}"></label>${toolGroups.map(group=>`<section class="tool-group" data-tool-category="${group.key}"><h2>${t(group.es,group.en)}</h2><div class="tool-navigation" role="group" aria-label="${t(group.es,group.en)}">${group.kinds.map(kind=>`<button data-action="tool-kind" data-kind="${kind}" data-tool-name="${h((t(group.es,group.en)+" "+toolName(kind,t)).toLocaleLowerCase())}" aria-pressed="${view.kind===kind}">${icon(symbols[kind])}<span>${toolName(kind,t)}</span></button>`).join("")}</div></section>`).join("")}
    </aside><div class="tool-workspace"><header class="tool-workspace-title"><span class="tool-workspace-symbol">${icon(symbols[view.kind])}</span><div><h2>${toolName(view.kind,t)}</h2>${category ? `<p>${t(category.es,category.en)}</p>` : ""}</div></header><section class="tool-section"><div class="section-heading"><h2><span class="step-number">1</span>${t("Entrada", "Input")}</h2>${inputs.length ? pickInputs : ""}</div>
    ${inputs.length?`<ul class="tool-inputs">${inputs.map(item=>`<li>${toolPoster(item)}<span><strong>${h(item.name)}</strong><small>${item.duration!==null?durationLabel(item.duration)+' · ':''}${bytesLabel(item.size)}${item.videoCodec?' · '+h(item.videoCodec):''}${item.audioCodec?' / '+h(item.audioCodec):''}</small></span>${item.kind==="audio"&&!item.missing?action("play-media",t("Escuchar","Listen"),"play","quiet",`data-id="${h(item.id)}"`):""}${action("remove-tool-input",t("Quitar entrada", "Remove input"),"close","icon-button",`data-id="${h(item.id)}"`)}</li>`).join("")}</ul>`:`<div class="tool-empty"><span class="tool-empty-symbol">${icon("folder")}</span><div><p>${t("Elige los archivos que quieres procesar", "Choose files to process")}</p>${pickInputs}</div></div>`}
    ${view.picking?`<div class="library-picker"><label>${t("Selecciona archivos", "Select files")}<input id="tool-picker-search" type="search" placeholder="${t("Buscar archivo", "Find file")}"></label><ul>${snapshot.library.filter(item=>(item.kind==='video'||item.kind==='audio'||item.kind==='image')).slice(0,200).map(item=>`<li data-picker-name="${h(item.name.toLocaleLowerCase())}"><label><input type="checkbox" data-tool-input="${h(item.id)}" ${view.ids.has(item.id)?'checked':''}>${toolChoice(item,t)}</label></li>`).join("")}</ul>${action("finish-tool-picker",t("Listo", "Done"),"check","secondary")}</div>`:""}</section>
    <form id="tool-form"><section class="tool-section"><h2><span class="step-number">2</span>${t("Opciones", "Options")}</h2><div class="tool-options">
    ${options.kind==='convert'?`<label>${t("Contenedor", "Container")}<select id="tool-container">${["mp4","mkv","webm"].map(value=>option(value,value.toUpperCase(),options.container)).join("")}</select></label><label>${t("Códec de vídeo", "Video codec")}<select id="tool-video-codec">${option("h264","H.264",options.videoCodec)}${option("vp9","VP9",options.videoCodec)}${option("copy",t("Copiar stream · sin recodificar", "Copy stream · no re-encoding"),options.videoCodec)}</select></label><label>${t("Códec de audio", "Audio codec")}<select id="tool-audio-codec">${["aac","opus","mp3"].map(value=>option(value,value.toUpperCase(),options.audioCodec)).join("")}${option("copy",t("Copiar stream", "Copy stream"),options.audioCodec)}</select></label><p class="field-note full-width">${t("Contenedor y códec deben ser compatibles. Se conservan resolución y FPS. Copiar streams no cambia su calidad.", "Container and codec must be compatible. Resolution and FPS are preserved. Stream copying does not change quality.")}</p>`:options.kind==='extractAudio'?`<label>${t("Formato de audio", "Audio format")}<select id="tool-audio-format">${option("original",t("Original · sin recodificar", "Original · no re-encoding"),options.format)}${option("mp3","MP3 · 192 kbps",options.format)}${option("m4a","M4A / AAC · 192 kbps",options.format)}</select></label><p class="field-note full-width">${t("Cambiar de formato o aumentar el bitrate no mejora el audio original.", "Changing format or increasing bitrate does not improve the original audio.")}</p>`:options.kind==='trim'?`<label>${t("Inicio · segundos", "Start · seconds")}<input id="tool-start" type="number" min="0" step="0.01" required value="${options.start}"></label><label>${t("Fin · segundos", "End · seconds")}<input id="tool-end" type="number" min="0.01" step="0.01" required value="${options.end}"></label><label class="check-label full-width"><input id="tool-precise" type="checkbox" ${options.precise?'checked':''}>${t("Corte preciso · recodifica vídeo y audio", "Precise trim · re-encodes video and audio")}</label><p class="field-note full-width">${options.precise?t("El corte preciso vuelve a codificar el segmento seleccionado.", "Precise trim re-encodes the selected segment."):t("El corte rápido copia streams y puede ajustarse al fotograma clave más cercano.", "Fast trim copies streams and may align to the nearest keyframe.")}</p>${inputs.length===1&&inputs[0].kind!=='image'?`<div class="trim-preview full-width"><video controls preload="metadata" src="${localMediaUrl(inputs[0].id)}" id="trim-preview"></video><div class="button-group">${action("trim-start-here",t("Usar posición como inicio", "Set start at playhead"),undefined,"quiet")}${action("trim-end-here",t("Usar posición como fin", "Set end at playhead"),undefined,"quiet")}</div></div>`:""}`:options.kind==='compress'?`<label>${t("Perfil", "Profile")}<select id="tool-compression">${option("balanced",t("Equilibrado", "Balanced"),options.quality)}${option("small",t("Menor tamaño", "Smaller size"),options.quality)}${option("high",t("Mayor calidad", "Higher quality"),options.quality)}</select></label><label>${t("Tamaño objetivo · MB, opcional", "Target size · MB, optional")}<input id="tool-target" type="number" min="1" max="100000" step="1" value="${options.targetMb??''}" placeholder="${t("Sin objetivo", "No target")}"></label><p class="field-note full-width">${t("El tamaño final es aproximado y depende del contenido. Se usa codificación por software compatible.", "Final size is approximate and depends on the content. Uses compatible software encoding.")}</p>`:expandedFields(options,inputs.length===1?inputs[0].id:null,t)}</div></section>
    <section class="tool-section"><h2><span class="step-number">3</span>${t("Destino y resultado", "Destination and output")}</h2><div class="destination-row"><span>${icon("folder")}<span><span class="path">${h(snapshot.settings.folder||t("Elige una carpeta", "Choose a folder"))}</span><small>${t("Se creará un archivo nuevo al terminar la verificación.", "A new file will be created after verification.")}</small></span></span>${action("choose-folder",t("Cambiar", "Change"),undefined,"quiet")}</div><div class="tool-submit">${view.kind==='audioProcess'?`<button type="button" class="button secondary" data-action="tool-audio-preview" ${inputs.length===0?'disabled':''}>${t("Escuchar resultado · primeros 20 s","Preview result · first 20 s")}</button>`:""}<p>${inputs.length} ${t("archivo(s) a procesar", "file(s) to process")}</p><button type="submit" class="button primary" ${inputs.length===0?'disabled':''}>${icon("tools")}${t("Añadir a la cola", "Add to queue")}</button></div></section></form></div></div>`;
}

