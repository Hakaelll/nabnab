import {createFederatedAuthController} from "./federated-auth-ui";
import {createGalleryAuth} from "./gallery-auth-ui";
import {escapeHtml as h, type Copy, type Job, type Snapshot} from './contracts';
import {icon, option, type Icon} from './views-common';
import {isTwitterPost, searchKey} from './presentation';

type Group = 'social'|'images'|'audio'|'telegram'|'courses'|'files';
interface Platform {module?:'telegram'|'courses'|'torrent'|'podcasts'|'files'|'fileSources';federated?:'peertube'|'mastodon';id:string;name:string;host:string;group:Group;operations:string;engine:string;session:string;gallery?:boolean}
const platformLogos = new Set(
  "archive artstation arxiv bandcamp bilibili bluesky commons coursera dailymotion deviantart drive dropbox facebook flickr github imgur instagram librivox mastodon onedrive peertube pinterest pixiv reddit skillshare soundcloud telegram threads tiktok torrent tumblr twitch twitter udemy vimeo youtube zenodo".split(" "),
);
const platformFallback: Record<Group, Icon> = {
  audio: "audio", courses: "library", files: "folder", images: "image", social: "video", telegram: "send",
};

function platformLogo(id: string, size = 24) {
  return platformLogos.has(id) ? `<img class="platform-logo" src="${import.meta.env.BASE_URL}platform-logos/${id}.svg"
    width="${size}" height="${size}" alt="" loading="lazy" decoding="async">` : "";
}

function platformMark(platform: Platform) {
  return `<span class="platform-symbol" aria-hidden="true">${platformLogo(platform.id)
    || icon(platform.id === "http" ? "link" : platformFallback[platform.group])}</span>`;
}
const platforms:Platform[] = [
  ...[{id:"github",name:"GitHub Releases",host:"github.com",session:"Versiones estables y prerelease"},{id:"archive",name:"Internet Archive",host:"archive.org",session:"Originales y derivados autorizados"},{id:"commons",name:"Wikimedia Commons",host:"commons.wikimedia.org",session:"Autor y licencia por archivo"},{id:"drive",name:"Google Drive",host:"drive.google.com",session:"OAuth de escritorio requerido"},{id:"onedrive",name:"OneDrive",host:"onedrive.live.com",session:"OAuth de escritorio requerido"},{id:"dropbox",name:"Dropbox",host:"dropbox.com",session:"OAuth de escritorio requerido"}].map<Platform>(p=>({...p,group:"files",module:"fileSources",engine:"API oficial",operations:"Explorar · seleccionar · descargar a Biblioteca"})),
  {id:'telegram',name:'Telegram',host:'t.me · cuenta MTProto autorizada',group:'telegram',operations:'Medios de mensajes y chats accesibles · selección paginada',engine:'TDLib opcional',session:'api_id, api_hash y cuenta propia',module:'telegram'},
  {id:'personal',name:'Servidores personales',host:'Nextcloud · WebDAV · SFTP · NAS',group:'files',operations:'Navegar · guardar referencias · copiar archivos',engine:'Solo lectura',session:'Raíz autorizada por ti',module:'fileSources'},
  {id:'arxiv',name:'arXiv',host:'arxiv.org',group:'files',operations:'Buscar artículos · comparar versiones · guardar PDF',engine:'API oficial',session:'Sin cuenta',module:'fileSources'},
  {id:'zenodo',name:'Zenodo',host:'zenodo.org',group:'files',operations:'Registros, DOI y comunidades · selección de archivos',engine:'API oficial',session:'Archivos públicos',module:'fileSources'},
  {id:'librivox',name:'LibriVox',host:'librivox.org',group:'audio',operations:'Catálogo · ediciones · capítulos de audiolibros',engine:'API oficial',session:'Sin cuenta',module:'fileSources'},
  {id:'udemy',name:'Udemy',host:'udemy.com',group:'courses',operations:'Secciones · lecciones · materiales con descarga autorizada',engine:'Integrado',session:'Sesión autorizada necesaria',module:'courses'},
  {id:'hotmart',name:'Hotmart',host:'hotmart.com',group:'courses',operations:'Lecciones · adjuntos autorizados',engine:'Integrado',session:'Token de alumno necesario',module:'courses'},
  {id:'kiwify',name:'Kiwify',host:'kiwify.com',group:'courses',operations:'Lecciones · archivos descargables autorizados',engine:'Integrado',session:'Token de alumno necesario',module:'courses'},
  {id:'rocketseat',name:'Rocketseat',host:'app.rocketseat.com.br',group:'courses',operations:'Abrir formación · importar archivos con permiso',engine:'Navegador + Biblioteca',session:'Sesión en tu navegador',module:'courses'},
  {id:'coursera',name:'Coursera',host:'coursera.org',group:'courses',operations:'Abrir curso · importar archivos guardados',engine:'Navegador + Biblioteca',session:'Sesión en tu navegador',module:'courses'},
  {id:'domestika',name:'Domestika',host:'domestika.org',group:'courses',operations:'Importar archivos de Recursos adicionales',engine:'Navegador + Biblioteca',session:'Sesión en tu navegador',module:'courses'},
  {id:'skillshare',name:'Skillshare',host:'skillshare.com',group:'courses',operations:'Importar archivos de Proyectos y recursos',engine:'Navegador + Biblioteca',session:'Sesión en tu navegador',module:'courses'},
  {id:'podcasts',name:'Podcasts RSS',host:'Feed RSS con archivos enclosure',group:'audio',operations:'Episodios · suscripciones · OPML · M3U',engine:'Integrado',session:'Feeds privados protegidos localmente',module:'podcasts'},
  {id:'torrent',name:'BitTorrent',host:'.torrent · magnet v1',group:'files',operations:'Metadatos · selección de archivos · verificación',engine:'aria2 opcional',session:'Activación P2P explícita',module:'torrent'},
  {id:'peertube',name:'PeerTube',host:'Instancias públicas · /w/… · /videos/watch/…',group:'social',operations:'Vídeo y listas · archivos directos disponibles',engine:'API pública',session:'Sin sesión; permiso por instancia',gallery:true,federated:'peertube'},
  {id:'mastodon',name:'Mastodon',host:'Instancias públicas · /@usuario/…',group:'social',operations:'Adjuntos de publicaciones públicas o no listadas',engine:'API pública',session:'OAuth opcional por instancia',gallery:true,federated:'mastodon'},
  {id:'youtube',name:'YouTube',host:'youtube.com · youtu.be',group:'social',operations:'Vídeo · audio · listas · subtítulos',engine:'yt-dlp',session:'Opcional'},
  ...['Instagram','X / Twitter','Reddit','Facebook','Bluesky','Threads'].map<Platform>((name,index)=>({id:['instagram','twitter','reddit','facebook','bluesky','threads'][index],name,host:['instagram.com','x.com · twitter.com','reddit.com','facebook.com','bsky.app','threads.net · threads.com'][index],group:'social' satisfies Group,operations:'Publicaciones · adjuntos · selección de perfil',engine:'gallery-dl',session:'Según acceso del origen',gallery:true})),
  ...['Twitch','Bilibili','Dailymotion','Vimeo','TikTok'].map<Platform>((name,index)=>({id:name.toLowerCase(),name,host:['twitch.tv','bilibili.com · b23.tv','dailymotion.com · dai.ly','vimeo.com','tiktok.com'][index],group:'social' satisfies Group,operations:'Vídeo · listas que el motor pueda enumerar',engine:'yt-dlp',session:'Según acceso del origen'})),
  ...['Pinterest','ArtStation','DeviantArt','Pixiv','Flickr','Tumblr','Imgur'].map<Platform>((name,index)=>({id:name.toLowerCase(),name,host:['pinterest.com · pin.it','artstation.com','deviantart.com','pixiv.net','flickr.com','tumblr.com','imgur.com'][index],group:'images' satisfies Group,operations:index===0?'Pin · tablero · sección':'Obras · álbumes · selección de perfil',engine:'gallery-dl',session:index===3?'Token de actualización Pixiv necesario':'Según acceso del origen',gallery:true})),
  {id:'soundcloud',name:'SoundCloud',host:'soundcloud.com',group:'audio',operations:'Pistas · listas accesibles',engine:'yt-dlp',session:'Según acceso del origen'},
  {id:'bandcamp',name:'Bandcamp',host:'bandcamp.com',group:'audio',operations:'Pistas · álbumes públicos, calidad del stream',engine:'yt-dlp',session:'No equivale a formatos de compra'},
  {id:'http',module:'files',name:'HTTP / HTTPS',host:'Enlace directo a un archivo',group:'files',operations:'Conexiones · reanudación · SHA-256',engine:'aria2 opcional',session:'Enlace autorizado sin cookies compartidas'},
];
interface Asset {id:string;position:number;title:string;author:string|null;kind:string;width:number|null;height:number|null;date:string|null}
interface Gallery {warnings?:string[];id:string;origin:string;assets:Asset[];offset:number;hasMore:boolean}
interface Component {id:string;name:string;version:string;size:number;installedSize?:number;sharedTranslationSize?:number;license:string;source:string;installed:boolean;enabled:boolean;available:boolean;note?:string|null}
type ComponentScope = "all" | "installed" | "disabled" | "uninstalled";
const isRemovable = (component: Component) => component.installed && component.id !== "voice" && component.id !== "capture";
const isTranslation = (component: Component) => component.id.startsWith("translate-");
interface Hooks {command:<T>(name:string,args?:Record<string,unknown>)=>Promise<T>;snapshot:()=>Snapshot;render:()=>void;refresh:()=>Promise<void>;t:Copy;openLink:(url:string,videoOnly?:boolean)=>void;notify:(message:string)=>void;showError:(error:unknown)=>void}
export function createPlatformsController(hooks:Hooks){
  const {t}=hooks;const federatedAuth=createFederatedAuthController({command:hooks.command,render:hooks.render,notify:hooks.notify,showError:hooks.showError,t});const galleryAuth=createGalleryAuth({command:hooks.command,render:hooks.render,notify:hooks.notify,t});let consent=false;let query='',group:Group|'all'='all',current:Platform|null=null,url='',gallery:Gallery|null=null,busy=false,collection='',kind='all',minimum='',minimumHeight='',fromDate='',toDate='',components:Component[]|null=null;
  let installingComponent: string | null = null;
  let componentScope: ComponentScope = "all";
  let inspectedVideoUrl: string | null = null;
  const selected=new Set<string>();
  function showCatalog(){current=null;gallery=null;inspectedVideoUrl=null;selected.clear();}
  const previews=new Map<string,string>();const previewing=new Set<string>();const attempted=new Set<string>();
  const labels:Record<Group,[string,string]>={social:['Redes y vídeo','Social and video'],images:['Imágenes','Images'],audio:['Audio','Audio'],telegram:['Telegram','Telegram'],courses:['Cursos','Courses'],files:['Archivos y documentos','Files and documents']};
  function assetVisible(a:Asset){const date=a.date?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];return(kind==='all'||a.kind===kind)&&(!minimum||(a.width!==null&&a.width>=Number(minimum)))&&(!minimumHeight||(a.height!==null&&a.height>=Number(minimumHeight)))&&(!fromDate||(date!==undefined&&date>=fromDate))&&(!toDate||(date!==undefined&&date<=toDate));}
  function render():string{
    if(current){
      const visible=gallery?.assets.filter(assetVisible)??[];
      return `<div class="page-heading"><div><button class="button quiet" data-action="platform-back">${t('← Plataformas','← Platforms')}</button><div class="platform-heading-identity">${platformMark(current)}<div><h1>${h(current.name)}</h1><p>${h(current.operations)}</p></div></div></div><span class="platform-engine">${h(current.engine)}</span></div>
      <form id="platform-form" class="platform-form"><label>${t('Enlace de origen','Source link')}<input id="platform-url" type="url" required placeholder="https://…" value="${h(url)}" autocomplete="off"></label>${current.federated?`<label class="federated-consent"><span><input id="federated-consent" type="checkbox" ${consent?"checked":""} required>${t("Permitir consultar esta instancia para esta exploración","Allow contacting this instance for this inspection")}</span></label>`:""}${current.gallery?`<label>${t('Colección de destino','Destination collection')}<input id="gallery-collection" required maxlength="120" value="${h(collection)}" placeholder="${t('Referencias','References')}"></label><button class="button primary" ${busy?'disabled':''}>${busy?t('Explorando…','Inspecting…'):t('Explorar 50 archivos','Inspect 50 files')}</button>`:`<button class="button primary">${t('Preparar descarga','Prepare download')}</button>`}</form>${current.gallery&&current.group==="social"&&!current.federated?`<button type="button" class="button quiet" data-action="gallery-video">${t("Solo vídeo en Inicio","Video only in Home")}</button>`:""}
      <p class="field-note">${h(current.session)} · ${t('Las sesiones disponibles se gestionan en Ajustes → Sesiones. El componente no inicia sesión.','Available sessions are managed in Settings → Sessions. A component does not sign you in.')}</p>
      ${current.id==='pixiv'?galleryAuth.render():""}${current.federated==='mastodon'?federatedAuth.render():""}${gallery?.warnings?.length?`<div class="notice" role="status"><p>${gallery.warnings.map(w=>h(w)).join("<br>")}</p></div>`:""}${gallery?`<div class="view-toolbar"><label>${t('Tipo','Type')}<select id="gallery-kind">${option('all',t('Todos','All'),kind)}${option('image',t('Imágenes','Images'),kind)}${option('video',t('Vídeos','Videos'),kind)}${option('animation',t('Animación o WebP','Animation or WebP'),kind)}</select></label><label>${t('Anchura mínima conocida','Minimum known width')}<input id="gallery-minimum" type="number" min="0" max="65536" value="${h(minimum)}"></label><span class="result-count">${visible.length} ${t('archivos en este bloque','files in this page')}</span></div><details class="gallery-filters"><summary>${t("Dimensiones y fecha","Dimensions and date")}</summary><div class="form-grid"><label>${t("Altura mínima conocida","Minimum known height")}<input id="gallery-minimum-height" type="number" min="0" max="65536" value="${h(minimumHeight)}"></label><label>${t("Desde","From")}<input id="gallery-from-date" type="date" value="${h(fromDate)}"></label><label>${t("Hasta","To")}<input id="gallery-to-date" type="date" value="${h(toDate)}"></label></div><p class="field-note">${t("Un filtro excluye los valores desconocidos que necesita. No se inventan dimensiones ni fechas.","A filter excludes the unknown values it needs. Dimensions and dates are never invented.")}</p></details><div class="selection-toolbar"><button class="button quiet" data-action="gallery-select">${t('Seleccionar visibles','Select visible')}</button><button class="button quiet" data-action="gallery-clear">${t('Quitar selección','Clear selection')}</button><span>${selected.size} ${t('seleccionados','selected')}</span><button class="button primary" data-action="gallery-queue" ${!selected.size||busy?'disabled':''}>${t('Añadir a la cola','Add to queue')}</button></div><div class="gallery-grid">${visible.map(a=>`<label class="gallery-asset"><div class="gallery-visual">${icon(a.kind==='video'?'video':'image')}<img data-gallery-preview="${h(a.id)}" alt="" hidden><span>${String(a.position).padStart(3,'0')}</span><input type="checkbox" data-gallery-asset="${h(a.id)}" ${selected.has(a.id)?'checked':''} aria-label="${h(t('Seleccionar ','Select ')+a.title)}"></div><strong>${h(a.title)}</strong><span>${h(a.author??t('Autor desconocido','Unknown author'))}</span><small>${a.width??'?'} × ${a.height??'?'} · ${h(a.kind)}${a.date?` · ${h(a.date)}`:''}</small></label>`).join('')}</div>${!visible.length?`<div class="empty-state"><h2>${t('Sin archivos en este bloque','No files in this page')}</h2><p>${t('Prueba otro filtro o revisa los permisos del origen.','Try another filter or review source permissions.')}</p></div>`:''}<div class="library-pagination"><p>${t('Exploración parcial. Solo se descargará la selección.','Partial inspection. Only selected files will download.')}</p>${gallery.hasMore?`<button class="button secondary" data-action="gallery-next" ${busy?'disabled':''}>${t('Siguiente bloque','Next page')}</button>`:''}</div>`:`<div class="platform-guidance">${icon(current.gallery?'grid':'link')}<h2>${t(current.gallery?'Explora antes de descargar':'Continúa en Inicio',current.gallery?'Inspect before downloading':'Continue in Home')}</h2><p>${t(current.gallery?'Revisa hasta 50 adjuntos por bloque. Las dimensiones ausentes se muestran como desconocidas. Los originales conservan su formato.':'Reutiliza las opciones de calidad, subtítulos y lotes existentes.',current.gallery?'Review up to 50 attachments per page. Missing dimensions remain unknown. Originals keep their format.':'Uses existing quality, subtitle and batch options.')}</p></div>`}`;
    }
    const terms = searchKey(query).split(/\s+/).filter(Boolean).map(term => {
      if (!/^https?:\/\//.test(term)) return term;
      try { return new URL(term).hostname.replace(/^www\./, ""); }
      catch { return term; }
    });
    const visible = platforms.filter(platform => {
      if (group !== "all" && platform.group !== group) return false;
      const description = searchKey([
        platform.name, platform.host, platform.operations, platform.engine, platform.session, ...labels[platform.group],
      ].join(" "));
      return terms.every(term => description.includes(term));
    });
    return `<div class="page-heading"><div><h1>${t('Plataformas','Platforms')}</h1><p>${t('Elige una fuente y revisa qué puedes guardar.','Choose a source and review what you can save.')}</p></div></div><div class="view-toolbar platform-view-toolbar"><label class="search-control">${icon('search')}<input id="platform-search" type="search" value="${h(query)}" placeholder="${t('Nombre, URL o tipo de contenido','Name, URL or content type')}" aria-label="${t('Buscar plataformas','Search platforms')}"></label></div><div class="platform-shortcuts"><button class="button secondary" data-action="open-podcasts">${icon("audio")}${t("Podcast RSS","RSS podcast")}</button><button class="button secondary" data-action="open-torrents">${platformLogo("torrent",16)}BitTorrent</button><button class="button secondary" data-action="open-source-exports">${icon("list")}${t("Archivar publicación","Archive post")}</button><button class="button secondary" data-action="open-live">${icon("video")}${t("Directos","Live")}</button><button class="button secondary" data-action="open-telegram">${platformLogo("telegram",16)}Telegram</button><button class="button secondary" data-action="open-courses">${icon("library")}${t("Cursos","Courses")}</button></div><div class="platform-directory"><nav class="filter-tabs platform-filters" aria-label="${t('Tipos de plataforma','Platform groups')}"><button data-action="platform-group" data-id="all" aria-current="${group==='all'?'page':'false'}">${icon("grid")}${t('Todas','All')}</button>${Object.entries(labels).map(([key,label])=>`<button data-action="platform-group" data-id="${key}" aria-current="${group===key?'page':'false'}">${icon(platformFallback[key as Group])}${t(...label)}</button>`).join('')}</nav><div class="platform-list">${visible.map(p=>`<button class="platform-row" data-action="${p.module?`open-${p.module}`:"platform-open"}" data-id="${p.id}">${platformMark(p)}<span class="platform-main"><strong>${h(p.name)}</strong><span>${h(p.operations)}</span><small>${h(p.host)}</small></span><span class="platform-requirements"><span>${h(p.engine)}</span><small>${h(p.session)}</small></span>${icon('arrow')}</button>`).join('')}</div></div>${visible.length?'':`<div class="empty-state">${icon('search')}<h2>${t('Sin plataformas en esta vista','No platforms in this view')}</h2><p>${t('Prueba otro nombre o categoría. Las integraciones en desarrollo aparecerán cuando tengan un recorrido disponible.','Try another name or group. Integrations in development appear when a usable workflow is available.')}</p></div>`}<p class="field-note platform-footnote">${t('La disponibilidad depende del enlace, los permisos y la versión del motor. Ninguna plataforma se considera verificada por tener un extractor.','Availability depends on the link, permissions and engine version. An extractor alone does not mean a platform is verified.')}</p>`;
  }
  async function inspect(offset=0){if(!current?.gallery)return;busy=true;hooks.render();try{gallery=await hooks.command<Gallery>(current.federated?'inspect_federated':'inspect_gallery',{url,offset,limit:50,...(current.federated?{kind:current.federated,consent}:{})});selected.clear();}finally{busy=false;hooks.render();}}
  async function handleClick(action:string,button:HTMLButtonElement):Promise<boolean>{
    if(await federatedAuth.handleClick(action)||await galleryAuth.handleClick(action))return true;
    switch(action){
      case 'platform-open':current=platforms.find(p=>p.id===button.dataset.id)??null;gallery=null;url='';collection=current?.name??'';consent=false;hooks.render();if(current?.id==='pixiv')await galleryAuth.load();if(current?.federated==='mastodon')federatedAuth.open(url);return true;
      case 'platform-back':showCatalog();hooks.render();return true;
      case 'platform-group':{const key=button.dataset.id;if(key==='all'||key==='social'||key==='images'||key==='audio'||key==='telegram'||key==='courses'||key==='files')group=key;hooks.render();return true;}
      case 'gallery-video':hooks.openLink(url,true);return true;
      case 'gallery-next':await inspect((gallery?.offset??0)+50);return true;
      case 'gallery-select':for(const a of gallery?.assets??[])if(assetVisible(a))selected.add(a.id);hooks.render();return true;
      case 'gallery-clear':selected.clear();hooks.render();return true;
      case 'gallery-queue':if(gallery){busy=true;hooks.render();try{const jobs=await hooks.command<Job[]>('queue_gallery',{galleryId:gallery.id,ids:[...selected],collection:collection.trim()||current?.name||'Galería',clientRequest:crypto.randomUUID()});await hooks.refresh();selected.clear();hooks.notify(jobs.length?t('Selección añadida a Descargas.','Selection added to Downloads.'):t('Estos archivos ya están en la cola.','These files are already queued.'));}finally{busy=false;hooks.render();}}return true;
      case 'component-scope': {
        const scope = button.dataset.id;
        if (scope === "all" || scope === "installed" || scope === "disabled" || scope === "uninstalled") {
          componentScope = scope;
          hooks.render();
        }
        return true;
      }
      case 'component-remove': {
        const restoreFocus = document.activeElement === button;
        const id = button.dataset.id;
        const removed = await hooks.command<boolean>('remove_component', { id });
        if (!removed) return true;
        await loadComponents();
        hooks.render();
        if (restoreFocus) focusComponent(id);
        return true;
      }
      case 'component-install': {
        const id = button.dataset.id;
        if (!id || installingComponent) return true;
        const restoreFocus = document.activeElement === button;
        installingComponent = id;
        hooks.render();
        try {
          await hooks.command('install_component', { id });
          await loadComponents();
        } finally {
          installingComponent = null;
          hooks.render();
          if (restoreFocus && document.activeElement === document.body) {
            focusComponent(id);
          }
        }
        return true;
      }
      case 'component-toggle': {
        const restoreFocus = document.activeElement === button;
        const id = button.dataset.id;
        await hooks.command('enable_component', { id, enabled: button.dataset.enabled === 'true' });
        await loadComponents();
        hooks.render();
        if (restoreFocus && document.activeElement === document.body) focusComponent(id);
        return true;
      }
      default:return false;
    }
  }
  function handleInput(target:HTMLElement):boolean{
    if(federatedAuth.handleInput(target))return true;
    if(target instanceof HTMLInputElement){if(target.id==='federated-consent'){consent=target.checked;return true;}if(target.id==='platform-search'){query=target.value;hooks.render();return true;}if(target.id==='platform-url'){url=target.value;inspectedVideoUrl=null;return true;}if(target.id==='gallery-collection'){collection=target.value;return true;}if(target.id==='gallery-minimum-height'){minimumHeight=target.value;hooks.render();return true;}if(target.id==='gallery-from-date'){fromDate=target.value;hooks.render();return true;}if(target.id==='gallery-to-date'){toDate=target.value;hooks.render();return true;}if(target.id==='gallery-minimum'){minimum=target.value;hooks.render();return true;}if(target.dataset.galleryAsset){target.checked?selected.add(target.dataset.galleryAsset):selected.delete(target.dataset.galleryAsset);hooks.render();return true;}}
    if(target instanceof HTMLSelectElement&&target.id==='gallery-kind'){kind=target.value;hooks.render();return true;}return false;
  }
  async function handleSubmit(form:HTMLFormElement){if(await federatedAuth.handleSubmit(form)||await galleryAuth.handleSubmit(form))return true;if(form.id!=='platform-form')return false;if(current?.gallery&&(!isTwitterPost(url)||inspectedVideoUrl===url))await inspect();else hooks.openLink(url);return true;}
  function openGallery(input:string,videoInspected=false){inspectedVideoUrl=videoInspected?input:null;current=platforms.find(p=>p.gallery&&p.host.split(' · ').some(host=>{try{const actual=new URL(input).hostname;return actual===host||actual.endsWith(`.${host}`);}catch{return false;}}))??null;if(!current)return false;url=input;gallery=null;selected.clear();consent=false;collection=current.name;if(current.id==='pixiv')void galleryAuth.load().catch(hooks.showError);return true;}
  async function loadComponents(){components=await hooks.command<Component[]>('optional_components');}
  function showComponent(target: string): string {
    const matches = components?.filter(component => target === "translation"
      ? isTranslation(component) : component.id === target) ?? [];
    const component = matches.find(item => !item.installed || !item.enabled) ?? matches[0];
    if (!component) return "optional-components-title";
    if (componentScope === "installed" && !component.installed
      || componentScope === "uninstalled" && component.installed
      || componentScope === "disabled" && (!component.installed || component.enabled)) componentScope = "all";
    return `component-name-${component.id}`;
  }
  function focusComponent(id: string | undefined) {
    (document.getElementById(`component-primary-${id}`)
      ?? document.getElementById(`component-scope-${componentScope}`))?.focus({ preventScroll: true });
  }

  function renderComponents() {
    const mib = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MiB`;
    const translationStorage = components?.find(component => component.sharedTranslationSize !== undefined)?.sharedTranslationSize;
    const installed = components?.filter(component => component.installed) ?? [];
    const uninstalled = components?.filter(component => !component.installed) ?? [];
    const disabled = installed.filter(component => !component.enabled);
    const measuringDisabled = componentScope === "disabled";
    const measuredComponents = measuringDisabled ? disabled.filter(isRemovable) : installed;
    const disabledTranslation = disabled.some(isTranslation);
    const includeShared = !measuringDisabled || disabledTranslation && !installed.some(component => component.enabled && isTranslation(component));
    const measured = measuredComponents.reduce((sum, component) => sum + (component.installedSize ?? 0),
      includeShared ? translationStorage ?? 0 : 0);
    const hasUnknown = measuredComponents.some(component => component.size > 0 && component.installedSize == null);
    const storageLabel = measuringDisabled
      ? hasUnknown ? t("Espacio recuperable medido", "Measured reclaimable space") : t("Espacio recuperable", "Reclaimable space")
      : hasUnknown ? t("Espacio medido", "Measured space") : t("En disco", "On disk");
    const filters = [
      ["all", t("Todos", "All"), components?.length ?? 0],
      ["installed", t("Instalados", "Installed"), installed.length],
      ["disabled", t("Desactivados", "Disabled"), disabled.length],
      ["uninstalled", t("Sin instalar", "Not installed"), uninstalled.length],
    ] as const;
    const sorted = (entries: Component[]) => entries.sort((left, right) => (right.installedSize ?? -1) - (left.installedSize ?? -1));
    const visible = componentScope === "installed" ? sorted(installed) : measuringDisabled ? sorted(disabled)
      : componentScope === "uninstalled" ? uninstalled : components;
    const rows = visible?.map(component => {
      const id = h(component.id);
      const installing = installingComponent === component.id;
      const status = component.installed
        ? component.enabled ? t("Activado", "Enabled") : t("Desactivado", "Disabled")
        : t("No instalado", "Not installed");
      const size = component.installed && component.installedSize != null
        ? t(`${mib(component.installedSize)} en disco`, `${mib(component.installedSize)} on disk`)
        : component.installed && component.size > 0 ? t("Tamaño instalado no disponible", "Installed size unavailable")
        : component.size > 0 ? t(`${mib(component.size)} de descarga`, `${mib(component.size)} download`) : "";
      const estimate = !component.installed && component.installedSize != null
        ? t(`${mib(component.installedSize)} tras instalar`, `${mib(component.installedSize)} after installation`) : "";
      const installLabel = !component.available ? t("Preparación requerida", "Setup required")
        : installing ? t("Instalando…", "Installing…") : t("Instalar", "Install");
      return `<article class="component-row" aria-labelledby="component-name-${id}">
        <header class="component-heading"><h4 id="component-name-${id}" tabindex="-1">${h(component.name)}</h4>
          <span class="component-status" data-enabled="${component.enabled}">${component.enabled ? icon("check") : ""}${status}</span></header>
        <p class="component-size">${[size, estimate].filter(Boolean).join(" · ") || t("Usa archivos del sistema o de nabnab", "Uses system or bundled files")}</p>
        ${component.note ? `<p class="component-requirements">${h(component.note)}</p>` : ""}
        <div class="component-footer">
          <details id="component-details-${id}"><summary>${t("Procedencia y licencia", "Source and license")}</summary>
            <p>${h(component.version)} · ${h(component.license)}</p><small>${h(component.source)}</small></details>
          <div class="component-actions">${component.installed
            ? `<button type="button" id="component-primary-${id}" class="button secondary" data-action="component-toggle" data-id="${id}" data-enabled="${!component.enabled}">${component.enabled ? t("Desactivar", "Disable") : t("Activar", "Enable")}</button>`
            : `<button type="button" id="component-primary-${id}" class="button secondary" data-action="component-install" data-id="${id}" ${installingComponent || !component.available ? "disabled" : ""}>${installLabel}</button>`}
            ${isRemovable(component) ? `<button type="button" class="button quiet" data-action="component-remove" data-id="${id}">${t("Eliminar", "Remove")}</button>` : ""}</div>
        </div></article>`;
    }).join("");
    return `<section class="optional-components" aria-labelledby="optional-components-title">
      <h3 id="optional-components-title" tabindex="-1">${t("Componentes opcionales", "Optional components")}</h3>
      <p class="field-note">${t("Desactiva un componente para dejar de usarlo. Elimínalo para liberar espacio.", "Disable a component to stop using it. Remove it to free disk space.")}</p>
      ${components?.length ? `<div class="component-toolbar">
        <div class="segmented component-scopes" role="group" aria-label="${t("Filtrar componentes", "Filter components")}">${filters.map(([id, label, count]) => `
          <button type="button" class="button quiet" id="component-scope-${id}" data-action="component-scope" data-id="${id}" aria-pressed="${componentScope === id}">${label}<small aria-hidden="true">${count}</small></button>`).join("")}</div>
        ${(componentScope === "installed" || measuringDisabled) && measured > 0 ? `<p class="component-measure" role="status"><strong>${mib(measured)}</strong><span>${storageLabel}</span></p>` : ""}
      </div>` : ""}
      ${translationStorage !== undefined && componentScope !== "uninstalled" && (!measuringDisabled || disabledTranslation) ? `<p class="field-note component-size">${t(
        `${mib(translationStorage)} en disco para el motor y el vocabulario compartidos de traducción. Se liberan al quitar la última dirección instalada.`,
        `${mib(translationStorage)} on disk for the shared translation engine and vocabulary. Remove the last installed language direction to reclaim it.`)}</p>` : ""}
      <div class="component-list">${visible ? rows || `<p class="field-note" role="status">${t("No hay componentes en esta vista.", "No components in this view.")}</p>`
        : `<p role="status">${t("Cargando componentes…", "Loading components…")}</p>`}</div></section>`;
  }
  function bind(){if(!gallery)return;const galleryId=gallery.id;for(const image of document.querySelectorAll<HTMLImageElement>('[data-gallery-preview]')){const id=image.dataset.galleryPreview;if(!id)continue;const cached=previews.get(id);if(cached){image.src=cached;image.hidden=false;continue;}if(attempted.has(id)||previewing.size>=4)continue;attempted.add(id);previewing.add(id);void hooks.command<[string,number[]]>('gallery_preview',{galleryId,assetId:id}).then(([mime,bytes])=>{if(!['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(mime)||bytes.length>2097152)return;let binary='';for(let index=0;index<bytes.length;index+=8192)binary+=String.fromCharCode(...bytes.slice(index,index+8192));const source='data:'+mime+';base64,'+btoa(binary);if(previews.size>=100)previews.clear();previews.set(id,source);if(image.isConnected){image.src=source;image.hidden=false;}}).catch(()=>{}).finally(()=>{previewing.delete(id);queueMicrotask(bind);});}}
  return {render,bind,handleClick,handleInput,handleSubmit,openGallery,showCatalog,loadComponents,renderComponents,showComponent};
}
