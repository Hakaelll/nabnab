# Matriz de plataformas

El catálogo incorpora 37 logotipos vectoriales locales con un tratamiento monocromático. Las fuentes restantes usan el icono de su categoría. La búsqueda admite nombres, categorías y dominios en cualquier orden, con o sin tildes. Si pegas una URL completa, busca por su dominio. [Vista de Plataformas](platform-logos.png)

La presencia de un extractor de yt-dlp y las pruebas con JSON simulado no certifican una plataforma. Esta matriz distingue implementación de pruebas reales. No se usan servicios de extracción intermediarios.

| Plataforma | Contrato y motor | Vídeo/audio | Lotes | Imagen/galería | Sesión opcional | Evidencia de pruebas |
| --- | --- | --- | --- | --- | --- | --- |
| YouTube | Host oficial, yt-dlp + Deno/EJS local | Implementado | Selección hasta 200 | No ofrecido | DPAPI por sitio | Metadatos y vídeo H.264/AAC a 720p/1080p verificados con muestra abierta; audio independiente y subtítulos remotos sin certificar |
| X/Twitter | Host oficial, yt-dlp | Implementado según extractor | Según metadatos | No ofrecido | DPAPI por sitio | Pendiente |
| Instagram | Host oficial, yt-dlp | Implementado según extractor | Según metadatos | No ofrecido | DPAPI por sitio | Pendiente |
| Reddit | Host oficial, yt-dlp | Implementado según extractor | Según metadatos | No ofrecido | DPAPI por sitio | Pendiente |
| TikTok | Host oficial, yt-dlp | Implementado según extractor | Según metadatos | No ofrecido | DPAPI por sitio | Una muestra pública descargada desde Inicio con dos calidades, convertida cuando hizo falta y verificada en Biblioteca |
| Vimeo | Host oficial, yt-dlp | Implementado según extractor | Según metadatos | No ofrecido | DPAPI por sitio | Intento de metadatos fallido; no certificado |
| Twitch | Host oficial, yt-dlp | Vídeos finalizados | Según metadatos | No ofrecido | DPAPI por sitio | Pendiente |
| Pinterest | Detección de host | Sin certificar | Sin certificar | No ofrecido | DPAPI por sitio | Pendiente |
| HTTP/HTTPS directo | Cliente nativo con DNS fijado y validación por salto | MP4 y MP3 verificados con muestra pública; seis perfiles con fixture local real | Enlaces independientes | No ofrecido | No | Recorrido real de Inicio a archivo/biblioteca y reutilización de salida verificados |
| HLS/DASH arbitrario | Rechazado por el proveedor directo; genérico de yt-dlp deshabilitado | No ofrecido | No | No | No | Bloqueo de manifiestos y recursos locales probado |
| Archivos locales | FFmpeg/ffprobe y biblioteca | Cuatro herramientas verificadas | Trabajos separados | Importación local | No necesita | Aplicación Windows, IPC, cola y códecs reales verificados; no se anuncia reproducción universal |

No se anuncian galerías remotas ni un motor adicional sin una carencia y pruebas concretas. Los metadatos de listas conservan calidades desconocidas hasta que el motor analiza cada elemento. No se admiten directos ni emisiones programadas.

El proveedor HTTP directo valida cada salto y fija los destinos DNS aprobados. En proveedores de plataforma se valida el destino inicial; eso no certifica todos los recursos que yt-dlp decide abrir después. Véase la [política de red](NETWORK.md).

## Muestras autorizadas y resultados

Pruebas del 5 de noviembre de 2026, sin cookies. Motores: yt-dlp `2026.10.26`, Deno `2.9.8`, FFmpeg/ffprobe `9.0.2`. Solo se usaron medios sintéticos locales y fragmentos de **Big Buck Bunny**, Blender Foundation / www.bigbuckbunny.org, con licencia [CC BY 3.0 indicada por el proyecto](https://peach.blender.org/about/).

- [YouTube, publicación de Blender Foundation](https://www.youtube.com/watch?v=aqz-KE-bpKQ): metadatos reales, duración 635 s y alturas disponibles hasta 2160p. `smoke::real_engines_public_hd_samples` descargó dos fragmentos de dos segundos a 720p y 1080p, verificó H.264/AAC con ffprobe y decodificó cada archivo completo. Esta prueba no verifica listas, sesiones, audio independiente ni subtítulos de YouTube.
- [Vimeo, publicación de Blender](https://vimeo.com/1084537): el único intento de análisis terminó en error de extracción; el diagnóstico sanitizado no permite asignar una causa más precisa. No se repitió ni eludió el bloqueo. Artefacto local: `artifacts/platforms/open-license-metadata.json`.
- [Fragmento público HTTP de Big Buck Bunny](https://www.w3schools.com/html/mov_bbb.mp4): el recorrido de la aplicación real pegó el enlace, esperó la previsualización y pulsó Descargar. Generó MP4 H.264/AAC de 10.026667 s y 788493 bytes. Otro trabajo generó MP3 a 128 kbps de 10.005333 s y 160990 bytes. Un reenvío con solicitud distinta reutilizó el mismo resultado MP4 verificado sin añadir otro archivo de biblioteca. El proveedor del trabajo se comprobó como `HTTP`. Artefacto final: `artifacts/native/run-pBxlPb/results.json`.

Las demás plataformas no tienen una muestra abierta comprobada en este registro y permanecen sin certificar. Un contrato de host o una sesión protegida no sustituye la descarga real de un contenido autorizado.

## X y TikTok

Al pegar una publicación de X en Inicio, nabnab consulta sus metadatos para detectar vídeo. También lo hace al enviar esa publicación desde el formulario de X en Plataformas. Si contiene vídeo, abre la preparación de descarga. Si yt-dlp confirma que no hay vídeo, abre el selector de adjuntos y permite explorarlos. Las URLs de fotos y perfiles conservan el acceso directo al selector. Los fallos de sesión, red o límites de solicitudes muestran su diagnóstico.

El perfil MP4 reconoce las dos denominaciones de H.264 (`avc1` y `h264`) y AAC (`mp4a` y `aac`). TikTok usa `h264` y `aac`, por lo que ahora puede elegirse su archivo compatible antes de recurrir a HEVC y convertirlo. La resolución elegida se conserva en el selector de formatos. Si esa resolución solo tiene un códec incompatible, sigue siendo necesaria la conversión local.

Si una descarga falla y quieres cambiar el perfil o la resolución, abre **Detalles → Revisar enlace**. Inicio vuelve a analizar el enlace y muestra las opciones disponibles. El trabajo anterior conserva su diagnóstico y la nueva descarga se añade cuando confirmas.

Mientras el trabajo espera que se libere un turno de procesamiento, la fila y **Detalles** muestran **En espera de procesamiento** y permiten cancelarlo. Cuando FFmpeg convierte un vídeo a MP4 compatible, Descargas muestra **Convirtiendo** y el porcentaje calculado con el tiempo de vídeo procesado. El trabajo pasa a **Verificando** antes de guardarlo. En **Biblioteca → Detalles**, **Copiar SHA-256** copia la huella calculada cuando nabnab guardó el resultado. Si el archivo se editó después, la huella guardada sigue correspondiendo a la versión original de ese resultado.

Si yt-dlp informa de que está uniendo pistas, extrayendo audio o cambiando de contenedor, Descargas muestra la operación en curso. El indicador se mantiene sin porcentaje hasta que el motor comunica un avance medible. [Plantillas de progreso de yt-dlp](https://github.com/yt-dlp/yt-dlp#embedding-yt-dlp)

Si la conversión local a MP4 deja de emitir señales de progreso durante cinco minutos, Descargas muestra un error. Desde los detalles del trabajo puedes reintentar o revisar el enlace para elegir otro perfil.

El 30 de noviembre de 2026, la prueba nativa pegó un enlace público de diez segundos en Inicio y usó los controles de la aplicación para descargar en MP4. **Mejor disponible** terminó en unos 10 segundos y la opción de 1280 píxeles de alto en unos 62 segundos, con avance visible de la conversión. Los dos trabajos llegaron a **Completado**, publicaron archivos H.264/AAC y aparecieron en Biblioteca. Se comparó el SHA-256 de cada archivo con la huella guardada. La prueba se limitó a esa muestra, sin sesiones y con un perfil aislado que se eliminó al salir. [Prueba nativa](../tests/native-social-downloads.browser.mjs)

La prueba de interfaz comprueba Inicio y Plataformas, el paso de una publicación sin vídeo a sus adjuntos, los errores de acceso y la sustitución del enlace durante un análisis. Sus respuestas IPC son simuladas. [Prueba de enrutado](../tests/social-routing.browser.mjs)
