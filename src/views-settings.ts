import { bytesLabel } from "./presentation";
import { escapeHtml as h, type Copy, type SettingsSection, type SettingsView, type Snapshot } from "./contracts";
import { action, icon, option, type Icon } from "./views-common";
import { productName, productVersion } from "./identity";

const sessionSites = [{id:"youtube",label:"YouTube"},{id:"twitter",label:"X / Twitter"},{id:"instagram",label:"Instagram"},{id:"reddit",label:"Reddit"},{id:"tiktok",label:"TikTok"},{id:"vimeo",label:"Vimeo"},{id:"twitch",label:"Twitch"},{id:"pinterest",label:"Pinterest"},{id:"facebook",label:"facebook"},{id:"bilibili",label:"bilibili"},{id:"dailymotion",label:"dailymotion"},{id:"soundcloud",label:"soundcloud"},{id:"bandcamp",label:"bandcamp"},{id:"artstation",label:"artstation"},{id:"deviantart",label:"deviantart"},{id:"pixiv",label:"pixiv"},{id:"flickr",label:"flickr"},{id:"tumblr",label:"tumblr"},{id:"imgur",label:"imgur"},{id:"bluesky",label:"bluesky"},{id:"threads",label:"threads"}];
const settingLabels: Record<SettingsSection,[string,string]>={automation:["Automatización","Automation"],connections:["Conexiones de archivos","File connections"],general:["General","General"],downloads:["Descargas","Downloads"],formats:["Ajustes reutilizables","Reusable presets"],organization:["Organización","Organization"],engines:["Componentes","Components"],sessions:["Sesiones y privacidad","Sessions and privacy"],appearance:["Apariencia","Appearance"],browser:["Navegador","Browser"],about:["Acerca de","About"]};
const settingIcons: Record<SettingsSection,Icon> = {
  general: "settings", downloads: "downloads", formats: "list", organization: "folder", appearance: "image",
  connections: "link", sessions: "file", browser: "grid", automation: "wave", engines: "tools", about: "info",
};
export function settingsView(snapshot: Snapshot, view: SettingsView, t: Copy, desktop: boolean): string {
  const settings=snapshot.settings;
  const playbackShortcuts = desktop ? `<div class="preference-group">
    <h3>${t("Atajos del escritorio", "Desktop shortcuts")}</h3>
    <div class="setting-row"><div><strong>${t("Pegar un enlace", "Paste a link")}</strong>
      <p>${t("Abre una barra flotante para analizar un enlace, incluso con nabnab minimizado.", "Open a floating bar to analyze a link, even when nabnab is minimized.")}</p></div><kbd>${t("Ctrl + Espacio", "Ctrl + Space")}</kbd></div>
    <div class="setting-row"><div><strong>${t("Abrir minirreproductor", "Open mini player")}</strong>
      <p>${t("Abre el audio o vídeo cargado, incluso con nabnab minimizado. Si activas el icono de la bandeja, también puedes abrirlo desde su menú.", "Open the loaded audio or video, even when nabnab is minimized. If the tray icon is enabled, you can also open it from its menu.")}</p></div><kbd>${t("Ctrl + Mayús + M", "Ctrl + Shift + M")}</kbd></div>
    <div class="setting-row"><div><strong>${t("Salto rápido", "Quick skip")}</strong>
      <p>${t("Recorre la cola de audio junto al cursor, incluso con nabnab minimizado. Suelta Alt para reproducir la selección.", "Browse the audio queue at the pointer, even when nabnab is minimized. Release Alt to play the selection.")}</p></div><kbd>${t("Alt + rueda", "Alt + scroll")}</kbd></div>
  </div>` : "";
  let content="";
  switch(view.section) {
    case "automation": case "connections": content="";break;
    case "appearance": content=`<form id="appearance-settings" class="settings-form">
      <div class="preference-group">
        <label class="setting-control-row"><span><strong>${t("Reducir movimiento", "Reduce motion")}</strong><small>${t("Detiene el fondo animado y las transiciones.", "Stops the animated background and transitions.")}</small></span>
          <input id="reduced-motion" type="checkbox" ${settings.reducedMotion ? "checked" : ""}></label>
        <label class="setting-control-row"><span><strong>${t("Reducir transparencias", "Reduce transparency")}</strong><small>${t("Usa superficies opacas, también en la búsqueda.", "Uses opaque surfaces, including in search.")}</small></span>
          <input id="reduced-transparency" type="checkbox" ${settings.reducedTransparency ? "checked" : ""}></label>
      </div>
      <div class="settings-save"><button class="button primary" type="submit">${t("Guardar ajustes", "Save settings")}</button></div>
    </form>`; break;
    case "general": content=`<form id="general-settings" class="settings-form"><div class="preference-group"><label class="setting-control-row"><span><strong>${t("Idioma", "Language")}</strong></span><select id="language">${option("es","Español",settings.language)}${option("en","English",settings.language)}</select></label><div class="setting-row"><div><strong>${t("Carpeta de destino", "Destination folder")}</strong><p class="path">${h(settings.folder||t("Sin elegir", "Not selected"))}</p></div>${action("choose-folder",t("Cambiar", "Change"),"folder","quiet")}</div></div><div class="preference-group"><h3>${t("Comportamiento de la aplicación", "App behavior")}</h3><label class="check-label"><input id="tray-enabled" type="checkbox" ${settings.trayEnabled?"checked":""}>${t("Mostrar icono en la bandeja", "Show tray icon")}</label><label class="check-label"><input id="close-to-tray" type="checkbox" ${settings.closeToTray?"checked":""}>${t("Al cerrar, mantener en la bandeja", "Keep in tray when closing")}</label><label class="check-label"><input id="start-with-windows" type="checkbox" ${settings.startWithWindows?"checked":""}>${t("Iniciar con Windows", "Start with Windows")}</label><p class="field-note">${t("El cierre a la bandeja requiere activar su icono. Salir de nabnab detiene los procesos activos. Los trabajos se recuperan pausados para que puedas revisarlos.", "Keeping the app in the tray requires its icon. Quitting nabnab stops active processes. Jobs are recovered paused so you can review them.")}</p></div>${playbackShortcuts}<div class="settings-save"><button class="button primary" type="submit">${t("Guardar ajustes", "Save settings")}</button></div></form>`;break;
    case "downloads": content=`<form id="download-settings" class="settings-form"><label>${t("Descargas simultáneas", "Concurrent downloads")}<input id="network-limit" type="number" min="1" max="6" value="${settings.networkLimit}" required></label><p class="field-note">${t("Como máximo una descarga por dominio a la vez.", "At most one download per domain at a time.")}</p><label>${t("Procesos multimedia simultáneos", "Concurrent media processes")}<input id="processing-limit" type="number" min="1" max="2" value="${settings.processingLimit}" required></label><p class="field-note">${t("Un proceso es la opción recomendada para mantener la respuesta del equipo.", "One process is recommended to keep the computer responsive.")}</p><button class="button primary" type="submit">${t("Guardar ajustes", "Save settings")}</button></form>`;break;
    case "formats": content=`<div class="settings-prose"><h3>${t("Perfiles de descarga", "Download profiles")}</h3><dl class="profile-list"><div><dt>${t("Vídeo compatible", "Compatible video")}</dt><dd>MP4 · H.264 / AAC. ${t("Recodifica solo los streams incompatibles.", "Re-encodes only incompatible streams.")}</dd></div><div><dt>${t("Calidad original", "Original quality")}</dt><dd>${t("Conserva códecs. Combina pistas en MKV cuando sea necesario.", "Keeps codecs. Merges tracks into MKV when needed.")}</dd></div><div><dt>${t("Audio compatible", "Compatible audio")}</dt><dd>MP3 · 192 kbps / M4A · AAC.</dd></div><div><dt>${t("Audio original", "Original audio")}</dt><dd>${t("Conserva el códec y su extensión real, incluido Opus.", "Keeps the codec and its real extension, including Opus.")}</dd></div></dl><p class="field-note">${t("Elige el perfil al analizar un enlace. La verificación revisa el códec real del resultado.", "Choose a profile when analyzing a link. Verification checks the output's real codec.")}</p></div>`;break;
    case "engines": content=`<p class="section-intro">${t("Motores locales administrados. Sus actualizaciones son independientes de nabnab.", "Managed local engines. Their updates are separate from nabnab.")}</p>${view.engines?`<ul class="engine-list">${view.engines.map(engine=>`<li><div><strong>${h(engine.name)}</strong><p>${h(engine.version??t("Versión desconocida", "Unknown version"))} · ${bytesLabel(engine.size)}</p><small>${h(engine.source)}</small>${engine.path?`<small class="path">${h(engine.path)}</small>`:""}</div><span class="engine-state">${engine.status==='installed'?icon("check"):icon("error")}${engine.status==='installed'?t("Instalado", "Installed"):engine.status==='missing'?t("Ausente", "Missing"):t("Averiado", "Broken")}</span></li>`).join("")}</ul>`:`<p role="status">${t("Consultando motores…", "Checking engines…")}</p>`}<div class="button-group">${action("repair-engines",t("Preparar o reparar motores", "Prepare or repair engines"),"tools","primary",view.working||!desktop?'disabled':'')}${action("check-engine-update",t("Comprobar yt-dlp", "Check yt-dlp"),"retry","secondary",view.working||!desktop?'disabled':'')}</div><details class="advanced-options"><summary>${t("Actualización de yt-dlp", "yt-dlp update")}</summary><p class="field-note">${t("La instalación requiere confirmación y no sustituye motores en uso.", "Installation requires confirmation and does not replace engines in use.")}</p><div class="button-group">${action("install-engine-update",t("Instalar versión comprobada", "Install checked version"),undefined,"secondary",view.working||!desktop?'disabled':'')}${action("rollback-engine-update",t("Volver a la versión anterior", "Restore previous version"),undefined,"quiet",view.working||!desktop?'disabled':'')}</div><div class="button-group">${action("rollback-engines",t("Restaurar conjunto anterior de motores", "Restore previous engine set"),undefined,"quiet",view.working||!desktop?"disabled":"")}</div></details>`;break;
    case "sessions": {
      const cache = view.cache;
      const cacheBusy = Boolean(view.clearingCache || view.refreshingCache);
      const usage = (key: "cache" | "voiceCache") => {
        const status = view[key];
        if (view.clearingCache === key || view.clearingCache === "both") return t("Vaciando caché…", "Clearing cache…");
        if (status === "unavailable") return t("No se pudo consultar la caché.", "The cache could not be read.");
        if (!status) return t("Consultando caché…", "Checking cache…");
        if (!status.files) return t("Caché vacía", "Cache is empty");
        return t(`${bytesLabel(status.bytes)} en uso`, `${bytesLabel(status.bytes)} used`);
      };
      const limit = cache && cache !== "unavailable" && cache.maxBytes && cache.maxFiles
        ? t(`Hasta ${bytesLabel(cache.maxBytes)} o ${cache.maxFiles} miniaturas.`, `Up to ${bytesLabel(cache.maxBytes)} or ${cache.maxFiles} thumbnails.`)
        : "";
      const voiceCache = view.voiceCache;
      const cacheMeter = (key: "cache" | "voiceCache", heading: string) => {
        const status = view[key];
        if (!status || status === "unavailable" || !status.maxBytes) return "";
        const size = bytesLabel(status.bytes), limit = bytesLabel(status.maxBytes);
        const ratio = t(`${size} de ${limit}`, `${size} of ${limit}`);
        return `<meter class="cache-meter" aria-labelledby="${heading}" aria-valuetext="${ratio}"
          min="0" max="${status.maxBytes}" value="${Math.min(status.bytes, status.maxBytes)}"></meter>`;
      };
      const measuredCaches = [cache, voiceCache].filter(status => status !== null && status !== "unavailable");
      const canClearBoth = desktop && !cacheBusy && measuredCaches.length === 2 && measuredCaches.every(status => status.files > 0);
      const measuredBytes = bytesLabel(measuredCaches.reduce((bytes, status) => bytes + status.bytes, 0));
      const cacheSummary = view.refreshingCache || view.clearingCache
        ? t("Actualizando el uso de caché…", "Updating cache usage…")
        : measuredCaches.length === 2 ? t(`${measuredBytes} en las dos cachés`, `${measuredBytes} across both caches`)
        : measuredCaches.length === 1 ? t(`${measuredBytes} medidos · falta una caché`, `${measuredBytes} measured · one cache unavailable`)
        : t("Sin medición de caché", "Cache usage unavailable");
      const voiceLimit = voiceCache && voiceCache !== "unavailable" && voiceCache.maxBytes && voiceCache.maxFiles
        ? t(`Al quedar libre, nabnab conserva hasta ${bytesLabel(voiceCache.maxBytes)} o ${voiceCache.maxFiles / 2} segmentos.`,
          `When idle, nabnab keeps up to ${bytesLabel(voiceCache.maxBytes)} or ${voiceCache.maxFiles / 2} segments.`)
        : "";
      content=`<div class="settings-prose"><p>${t("Las sesiones se importan solo con tu permiso y se protegen mediante Windows. Nunca se incluyen en los diagnósticos.", "Sessions are imported only with your permission and protected by Windows. They are never included in diagnostics.")}</p><form id="session-form" class="inline-form"><label>${t("Sitio", "Site")}<select id="session-site">${sessionSites.map(site=>option(site.id,site.label,"youtube")).join("")}</select></label><button class="button secondary" type="submit" ${!desktop?'disabled':''}>${t("Importar archivo de cookies", "Import cookie file")}</button></form>${view.sessions?.length?`<ul class="simple-list">${view.sessions.map(session=>`<li><span>${h(sessionSites.find(site=>site.id===session.site)?.label??session.site)}</span>${action("revoke-session",t("Eliminar sesión", "Remove session"),"close","quiet",`data-site="${h(session.site)}"`)}</li>`).join("")}</ul>`:`<p class="field-note">${t("No hay sesiones guardadas.", "No saved sessions.")}</p>`}<hr><p>${t("Sin telemetría, fuentes remotas ni servicios de conversión externos. No se vigila el portapapeles. La biblioteca y las herramientas preparadas funcionan sin conexión.", "No telemetry, remote fonts or external conversion services. The clipboard is not monitored. The library and prepared tools work offline.")}</p>
        <section class="preference-group" aria-labelledby="cache-storage-heading">
          <div class="cache-storage-heading">
            <div><h3 id="cache-storage-heading" tabindex="-1">${t("Almacenamiento temporal", "Temporary storage")}</h3>
              <p id="cache-storage-total" class="field-note" role="status">${cacheSummary}</p></div>
            <div class="button-group">
              ${action("refresh-cache-usage", view.refreshingCache ? t("Comprobando…", "Checking…") : t("Actualizar tamaños", "Refresh sizes"),
                "retry", "quiet", desktop ? `aria-disabled="${cacheBusy}"` : "disabled")}
              ${action("clear-both-caches", t("Vaciar ambas cachés…", "Clear both caches…"), undefined, "secondary", canClearBoth ? "" : "disabled")}
            </div>
          </div>
          <dialog id="both-caches-confirm" class="action-confirm" aria-labelledby="both-caches-confirm-title" aria-describedby="both-caches-confirm-description">
            <h2 id="both-caches-confirm-title">${t("¿Vaciar las dos cachés?", "Clear both caches?")}</h2>
            <p id="both-caches-confirm-description">${measuredBytes} ${t("en miniaturas y segmentos de voz. Los archivos exportados, los borradores y las sesiones se conservan.", "in thumbnails and voice segments. Exported files, drafts, and sessions are kept.")}</p>
            <form method="dialog" class="button-group">
              <button class="button secondary" autofocus>${t("Cancelar", "Cancel")}</button>
              ${action("confirm-clear-both-caches", t("Vaciar ambas cachés", "Clear both caches"), undefined, "primary")}
            </form>
          </dialog>
          <section class="cache-storage-row" aria-labelledby="thumbnail-cache-heading">
            <div><h4 id="thumbnail-cache-heading" tabindex="-1">${t("Caché de miniaturas", "Thumbnail cache")}</h4>
            <p class="field-note" role="status"><strong>${usage("cache")}</strong>${view.clearingCache !== "cache" && view.clearingCache !== "both" && cache && cache !== "unavailable" && cache.files ? ` · ${cache.files} ${cache.files === 1 ? t("miniatura", "thumbnail") : t("miniaturas", "thumbnails")}` : ""}</p>
            ${cacheMeter("cache", "thumbnail-cache-heading")}
            <p>${limit} ${t("nabnab retira las miniaturas más antiguas al alcanzar el límite.", "nabnab removes the oldest thumbnails when the limit is reached.")}</p></div>
            ${action("clear-cache",t("Vaciar miniaturas…", "Clear thumbnails…"),undefined,"secondary",desktop && cache && cache !== "unavailable" && cache.files && !cacheBusy ? "" : "disabled")}
            <dialog id="thumbnail-cache-confirm" class="action-confirm" aria-labelledby="thumbnail-cache-confirm-title" aria-describedby="thumbnail-cache-confirm-description">
              <h2 id="thumbnail-cache-confirm-title">${t("¿Vaciar la caché de miniaturas?", "Clear the thumbnail cache?")}</h2>
              <p id="thumbnail-cache-confirm-description">${usage("cache")}. ${t("nabnab volverá a generar las miniaturas que necesites. Tus archivos y sesiones se conservan.", "nabnab regenerates thumbnails when needed. Your files and sessions are kept.")}</p>
              <form method="dialog" class="button-group">
                <button class="button secondary" autofocus>${t("Cancelar", "Cancel")}</button>
                ${action("confirm-clear-cache",t("Vaciar miniaturas", "Clear thumbnails"),undefined,"primary")}
              </form>
            </dialog>
          </section>
          <section class="cache-storage-row" aria-labelledby="voice-cache-heading">
            <div><h4 id="voice-cache-heading" tabindex="-1">${t("Caché de voz", "Voice cache")}</h4>
            <p class="field-note" role="status"><strong>${usage("voiceCache")}</strong></p>
            ${cacheMeter("voiceCache", "voice-cache-heading")}
            <p>${t("Segmentos reutilizables de narración y doblaje.", "Reusable narration and dubbing segments.")} ${voiceLimit}</p></div>
            ${action("clear-voice-cache", t("Vaciar caché de voz…", "Clear voice cache…"), undefined, "secondary", desktop && voiceCache && voiceCache !== "unavailable" && voiceCache.files && !cacheBusy ? "" : "disabled")}
            <dialog id="voice-cache-confirm" class="action-confirm" aria-labelledby="voice-cache-confirm-title" aria-describedby="voice-cache-confirm-description">
              <h2 id="voice-cache-confirm-title">${t("¿Vaciar la caché de voz?", "Clear the voice cache?")}</h2>
              <p id="voice-cache-confirm-description">${usage("voiceCache")}. ${t("Se conservan los borradores y los archivos exportados. Al reanudar una narración, los segmentos guardados se volverán a generar.", "Drafts and exported files are kept. When you resume a narration, nabnab regenerates its saved segments.")}</p>
              <form method="dialog" class="button-group">
                <button class="button secondary" autofocus>${t("Cancelar", "Cancel")}</button>
                ${action("confirm-clear-voice-cache", t("Vaciar caché de voz", "Clear voice cache"), undefined, "primary")}
              </form>
            </dialog>
          </section>
        </section>
        <section class="preference-group" aria-labelledby="diagnostics-heading">
          <h3 id="diagnostics-heading">${t("Diagnóstico", "Diagnostics")}</h3>
          <p>${t("Guarda un informe local de la aplicación y sus componentes.", "Save a local report about the app and its components.")}</p>
          ${action("export-diagnostics",t("Exportar diagnóstico", "Export diagnostic"),undefined,"secondary",!desktop?"disabled":"")}
        </section>
      </div>`;
      break;
    }
    case "browser":content=`<div class="settings-prose"><p>${t("La extensión envía enlaces a esta aplicación y usa sus perfiles. No lee tus cookies ni descarga por su cuenta.", "The extension sends links to this app and uses its profiles. It does not read cookies or download on its own.")}</p><p class="field-note">${t("Carga la carpeta browser-extension como extensión sin empaquetar en Chrome o Edge. Copia su ID para emparejarla.", "Load the browser-extension folder as an unpacked extension in Chrome or Edge. Copy its ID to pair it.")}</p><form id="bridge-form" class="settings-form"><label>${t("ID de la extensión", "Extension ID")}<input id="extension-id" type="text" pattern="[a-p]{32}" minlength="32" maxlength="32" required spellcheck="false" autocomplete="off" placeholder="abcdefghijklmnopabcdefghijklmnop"></label><button class="button primary" type="submit" ${!desktop?'disabled':''}>${t("Emparejar extensión", "Pair extension")}</button></form>${view.pairing?`<div class="pairing-result" role="status"><p>${t("Pega este código en las opciones de la extensión. Trátalo como una contraseña.", "Paste this code into the extension options. Treat it as a password.")}</p><label>${t("Código de emparejamiento", "Pairing code")}<input id="pairing-token" type="password" readonly value="${h(view.pairing.token)}" autocomplete="off"></label>${action("copy-pairing",t("Copiar código", "Copy code"),"copy","secondary")}<p class="field-note">${t("Puerto local", "Local port")}: ${view.pairing.port}</p></div>`:""}${view.bridge?.clients.length?`<h3>${t("Clientes autorizados", "Authorized clients")}</h3><ul class="simple-list">${view.bridge.clients.map(id=>`<li><code>${h(id)}</code>${action("revoke-bridge",t("Revocar", "Revoke"),"close","quiet",`data-id="${h(id)}"`)}</li>`).join("")}</ul>`:`<p class="field-note">${t("No hay extensiones emparejadas.", "No paired extensions.")}</p>`}</div>`;break;
    case "about":content=`<div class="about-mark"><img src="/emblem.png" alt="" width="64" height="64"><h3>${h(productName)}</h3><p class="field-note">${h(productVersion)}</p></div><p>${t("Descarga, organiza y transforma tus archivos multimedia en este equipo.", "Download, organize and transform your media on this computer.")}</p><p class="field-note">${t("Usa únicamente contenido que tengas autorización para guardar. nabnab no elimina DRM ni restricciones de acceso.", "Use only content you are authorized to save. nabnab does not remove DRM or access restrictions.")}</p><p class="field-note">Tauri 2 · yt-dlp · FFmpeg / ffprobe · Deno</p><p class="field-note">${t("Las licencias y los avisos de los motores se incluyen junto a la aplicación.", "Engine licenses and notices are included with the application.")}</p>`;break;
  }
  return `<div class="page-heading"><div><h1>${t("Ajustes", "Settings")}</h1><p>${t("Preferencias y componentes de este equipo.", "Preferences and components on this computer.")}</p></div></div><div class="settings-layout"><nav class="settings-navigation" aria-label="${t("Secciones de ajustes", "Settings sections")}">${[{title:t("Preferencias","Preferences"),sections:["general","downloads","formats","organization","appearance"] satisfies SettingsSection[]},{title:t("Conexiones y componentes","Connections and components"),sections:["connections","sessions","browser","automation","engines","about"] satisfies SettingsSection[]}].map(group=>`<div class="settings-nav-group"><h2>${group.title}</h2>${group.sections.map(section=>`<button data-action="settings-section" data-section="${section}" aria-current="${view.section===section?'page':'false'}">${icon(settingIcons[section])}<span>${t(...settingLabels[section])}</span></button>`).join("")}</div>`).join("")}</nav><section class="settings-content" aria-labelledby="settings-title"><h2 id="settings-title">${t(...settingLabels[view.section])}</h2>${content}</section></div>`;
}
