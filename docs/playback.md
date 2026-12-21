# Reproducción local

Biblioteca, descargas y marcadores usan una sesión con un elemento multimedia estable. La aplicación sirve los archivos autorizados por la ruta local `nabmedia`, que admite lectura por rangos sin copiar el archivo completo a memoria. El motor es el WebView2 instalado en Windows.

El vídeo abre una vista de borde a borde con ajuste de proporción, subtítulos locales, velocidad, volumen y pantalla completa. Los controles se ocultan durante la reproducción y vuelven con el puntero o el teclado. La barra distingue la preparación indeterminada del progreso temporal. Volver de esta vista pausa el vídeo y conserva su posición en la barra compacta. La cola y las preferencias se restauran en pausa al reiniciar. Las posiciones inferiores a tres segundos o dentro del tramo final del archivo no se ofrecen para reanudar.

Abre el **minirreproductor** desde la barra o la vista grande. Se queda en una esquina mientras navegas por nabnab. El vídeo conserva la imagen y los controles básicos. El audio reúne portada, título, volumen y tiempo con una onda dibujada con la señal real de reproducción. [Referencia del mini de audio](https://spotifast.rocks/winamp/)

Pulsa **Detener reproducción** para cerrar la sesión de audio o vídeo. Si el mini está flotando, nabnab recupera la ventana principal. **Volver a la barra de reproducción** minimiza los controles y mantiene la sesión.

La **Cola de reproducción** de la barra y de la visualización musical muestra 30 posiciones por página. Puedes recorrer la cola completa y mover una pista al otro lado de un salto de página. El foco acompaña a la pista y el orden se guarda sin interrumpir la reproducción.

Pulsa **Sacar a una ventana** o minimiza nabnab con el mini abierto. La ventana flotante se queda sobre el escritorio y puedes arrastrarla desde el título de la pista. Al volver desde la barra de tareas, el reproductor regresa a la barra compacta. El mismo WebView2 conserva el archivo, la posición y la cola. Los títulos largos se muestran con puntos suspensivos y puedes leerlos completos al colocar el puntero encima.

Para audiolibros, la ventana flotante muestra el capítulo incrustado cuando está disponible y ofrece velocidad, retroceso de 15 segundos y temporizador de descanso. [Minirreproductor de audiolibros](playback/mini-audiobook.png)

En Windows, pulsa **Ctrl + Mayús + M** para abrir el mini de audio o vídeo con un archivo cargado, aunque nabnab esté minimizado. Si el mini ya está flotando, el atajo le da el foco. Con **Ajustes → General → Mostrar icono en la bandeja** activado, también puedes elegir **Abrir minirreproductor** en el menú del icono junto al reloj.

Con una pista de audio en la sesión, abre **Salto rápido** desde la barra de reproducción o el mini de audio. También puedes mantener **Alt** y girar la rueda. En Windows, el gesto funciona con nabnab minimizado y el mini cerrado. Las portadas aparecen junto al puntero y el escritorio se ve entre las tarjetas y los controles. Suelta **Alt** para reproducir la tarjeta central o pulsa **Esc** para cancelar. Puedes pulsar una tarjeta o usar **↑**, **↓** e **Intro**. **Volver a la pista** deshace el último salto dentro de la misma cola. Los atajos están en **Ajustes → General → Atajos del escritorio**. [Referencia de la rueda](https://github.com/ffoouuaadd/skip-dat)

En el mini flotante de audio, **Salto rápido** sustituye temporalmente los controles del reproductor por la rueda compacta. Pulsa **Esc** o **Cerrar salto rápido** para volver a los controles sin interrumpir la pista.

Usa **↑** y **↓** para subir o bajar el volumen cinco puntos en vídeo o música. En la barra y el mini, el atajo funciona cuando el foco está en el reproductor. El mini de vídeo y el de audio muestran el deslizador junto a **Silenciar**. Cuando el deslizador de volumen tiene el foco, las flechas ajustan de uno en uno y el valor accesible se expresa en porcentaje en las tres vistas. En silencio, el atajo general **↓** conserva el silencio y **↑** empieza en el 5 %. El botón **Activar sonido** recupera el último nivel audible, incluso tras reiniciar con el volumen a cero.

Con el foco en el reproductor, **K** alterna entre reproducir y pausar, **←** y **→** buscan cinco segundos, **J** y **L** buscan diez y **M** activa o desactiva el silencio. **Ctrl + ←** y **Ctrl + →** recorren la cola. **Espacio** activa el botón enfocado. En la barra de progreso, **←** y **↓** retroceden cinco segundos, **→** y **↑** avanzan cinco segundos, e **Inicio** y **Fin** saltan a los extremos. El arrastre mantiene su ajuste fino.

| Muestra verificada en Windows | Resultado |
| --- | --- |
| MP4 vertical, H.264 y AAC, 360 × 640 | Vídeo, búsqueda temporal y reanudación |
| WebM ultrapanorámico, VP9 y Opus, 720 × 248 | Vídeo |
| MKV ultrapanorámico, VP9 y Opus, 720 × 248 | Vídeo en el WebView2 probado |
| MP4 con AV1, 256 × 144 | Vídeo en el WebView2 probado |
| MP3 con portada integrada | Audio clasificado correctamente y reproducido en la misma sesión |
| WAV PCM, M4A AAC, Ogg Opus y FLAC | Audio local |
| MP4 dañado | Error recuperable con conversión explícita o apertura en Windows |
| MP4 movido tras importarlo | Aviso de archivo no disponible |

En **Opciones de reproducción → Pista de audio** aparecen el nombre y el idioma declarados por el archivo. Se usa el selector del motor cuando está disponible. En MP4 y M4V locales no fragmentados, nabnab también puede seleccionar audio cuando WebView2 no ofrece ese selector. La reproducción usa el mismo elemento y los datos del original. Al cambiar de pista hay una breve recarga y se recuperan la posición, la velocidad, el volumen y el estado de pausa. Los códecs disponibles dependen de WebView2. [Estructura de las pistas de un archivo MP4](https://developer.apple.com/documentation/quicktime-file-format/track_atom)

Los subtítulos SRT y VTT locales se renderizan como texto, con ajuste de tamaño, contraste y desfase. Cuando coinciden varias líneas, aparecen juntas en orden de inicio y cada una desaparece al llegar a su propio final.

En Windows, **Subtítulos → Cargar ASS o SSA con estilos** abre un archivo local en UTF-8 de hasta 2 MiB. Al abrir el panel en un MKV, el grupo **Integradas · con estilos** muestra las pistas ASS/SSA con el título e idioma que declare el archivo. Al elegir una, FFmpeg copia el subtítulo a memoria con el mismo límite de 2 MiB. Las otras pistas integradas dependen de lo que exponga WebView2. [Selección de pistas en FFmpeg](https://github.com/FFmpeg/FFmpeg/blob/master/doc/ffmpeg.texi)

El libass incluido dibuja posiciones, colores, capas y animaciones sobre el vídeo. El tamaño y el desfase se ajustan en el mismo panel. Las líneas de diálogo pueden subir al mostrar los controles, mientras las posiciones explícitas conservan el encuadre del autor. Se usan las fuentes disponibles en el equipo. Al salir del reproductor se cancela la lectura pendiente y se libera la pista. [Interfaz de libass](https://raw.githubusercontent.com/libass/libass/0.17.4/libass/ass.h)

El renderizado usa un hilo dedicado, un lienzo de hasta 480.000 píxeles y una solicitud de imagen a la vez desde el reproductor. El puente transmite el rectángulo de subtítulos solo cuando cambia. Los fotogramas se mantienen en memoria durante la vista activa.

Al detener el puntero sobre el progreso, FFmpeg extrae un fotograma del vídeo en el equipo. La petición anterior se cancela al cambiar de posición o de archivo. Durante el arrastre se muestran el tiempo y el capítulo. Si sueltas el puntero sobre la barra, se solicita el fotograma de esa posición. La caché conserva hasta 28 JPEG de 48 KiB como máximo por fotograma, en memoria durante la sesión.

La barra distingue el tramo reproducido, los tramos que el motor ha cargado y los huecos que quedan entre ellos. Al saltar en el vídeo, un tramo cargado más adelante puede verse separado del resto.

Si el vídeo contiene capítulos, la barra marca dónde comienza cada uno. La previsualización muestra el título del capítulo junto al tiempo y la miniatura. Al recorrer la barra con teclado, el valor accesible incluye el título. En **Opciones de reproducción → Capítulos** puedes ir directamente al inicio de uno.

Si la extracción de la miniatura agota su plazo o se interrumpe, nabnab vuelve a intentarlo una vez mientras el puntero siga en el mismo tramo. El tiempo sigue visible y el intento pendiente se cancela al salir de ese tramo.

![Capítulos y previsualización de la barra en un MP4 sintético](playback/video-chapters.png)

## Música inmersiva

Pulsa **Abrir visualización** o la portada en la barra compacta. El transporte queda centrado debajo de la escena, con el tiempo transcurrido y la duración a ambos lados de la línea de progreso. Dentro de **Escenas**, **Galería** reúne las 13 visualizaciones. Filtra por **Abstractas**, **Retro** o **Favoritas**. Los botones **Anterior** y **Siguiente** recorren las tarjetas visibles. La cabecera permanece visible al recorrer la galería.

Abre **Ajustes** desde la cabecera para cambiar el color, la intensidad, la calidad o la rotación. Al activar **Cambio automático**, el intervalo inicial es de 45 segundos. Al cumplirse, la rotación espera hasta dos segundos a que la señal del audio marque un nuevo ataque. Pasado ese plazo, cambia de escena aunque la música sea ambiental. El selector mantiene el foco y el valor que estés editando durante el cambio. El fundido gráfico dura 3,6 segundos y conserva el audio.

Activa **Solo escenas favoritas** para limitar la rotación automática, incluido el orden aleatorio, a las escenas que has marcado. Si no queda ninguna favorita, se mantiene la escena actual. Puedes seguir explorando toda la galería.

[Galería de escenas en una ventana de 900 píxeles](playback/music-scene-gallery.webp) · [Filtro Retro](playback/music-scenes-retro.webp)

La vista de música conecta el elemento de la sesión a un solo `AudioContext`. La forma de onda, la energía por bandas y los ataques se leen antes de la ganancia de salida. Volver a la biblioteca mantiene la misma pista y detiene el dibujo. Al abrir la vista se comprueba enseguida si la ventana está visible. Las respuestas de una vista anterior se descartan. Un fallo gráfico conserva el audio y muestra la imagen local de la escena.

Las escenas usan un shader propio en `src/music-scenes.glsl`, con una función por escena y dos texturas para realimentar el fotograma anterior. Si eliges otra escena durante un fundido, una textura temporal conserva la composición visible y la usa como inicio del nuevo fundido. La copia permanece en la GPU y se libera cuando termina la transición o se oculta el visualizador. El orden de las funciones debe corresponder a la tabla `scenes` de `src/music-visualizer.ts`. Las miniaturas de 384 × 216 se generan con el mismo renderizador en WebView2 mediante `NABNAB_RENDER_SCENES=1` al ejecutar `tests/native-playback.browser.mjs`. El script escribe los WebP en `artifacts/playback/previews`. Revisa los dos tratamientos antes de copiarlos a `public/playback`.

Las escenas y sus miniaturas son recursos propios. **Moiré** cruza dos ondas de interferencia. **Nácar** pliega bandas de luz con los graves y perfila los bordes con los agudos. **Vectorial** recorre un túnel geométrico que acelera con el ritmo. **Fósforo** dibuja dos trazas a partir de la forma de onda y ajusta su pantalla CRT al lienzo. **Casete** usa la energía de los graves y el volumen para mover los carretes y los surcos que llenan la escena. Las estelas y la lectura de bandas toman como referencia la guía de autoría de MilkDrop. El tratamiento de las líneas de barrido de Fósforo sigue la documentación de Libretro. [Autoría de MilkDrop](https://www.geisswerks.com/milkdrop/milkdrop_preset_authoring.html) · [Shaders CRT de Libretro](https://docs.libretro.com/shader/crt/)

## Verificación

La prueba guarda las capturas en `artifacts/playback/native-run-…/output`. Al cerrar la aplicación de prueba, elimina su perfil, los archivos multimedia generados y la carpeta de descargas de esa ejecución. Define `NABNAB_PLAYBACK_KEEP_FIXTURES=1` para conservar las muestras y el estado de prueba en `workspace` para depurar.

En WebView2, la prueba deja el vídeo en pausa a los 0,5 segundos y pulsa **→** con el foco en la barra de progreso. A los 5,5 segundos se ven las dos líneas del VTT importado. A los 6,5 segundos queda la línea que sigue vigente. [Subtítulos simultáneos en Windows](playback/video-overlapping-captions.webp)

Si falla el dibujo de la escena, la música sigue sonando con una imagen fija. Volver a abrir la visualización intenta dibujar de nuevo. Si se pierde el contexto WebGL, la escena espera hasta que el navegador lo restaure.

En las comprobaciones de reanudación, la prueba reutiliza el mismo perfil para conservar la sesión guardada. Antes de volver a abrirlo espera tanto la salida del proceso de WebView2 como el cierre de su puerto de depuración. [Ciclo de vida de WebView2](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/process-related-events#clearing-the-user-data-folder)

En el modo `NABNAB_RENDER_SCENES=1`, antes de generar las miniaturas, el selector recibe una señal y un reloj controlados en WebView2. Se comprueba que un ataque anterior no dispare el cambio, que un ataque nuevo sí lo haga y que el plazo de dos segundos funcione con música sin ataques. También se prueban la reanudación, el bloqueo de escena y la continuidad del fotograma al interrumpir un fundido.

La prueba `tests/native-playback.browser.mjs` genera las muestras con FFmpeg y, cuando está disponible, WebCodecs para AV1. Abre la aplicación con un perfil aislado y comprueba vídeo, subtítulos, búsquedas rápidas en pausa, cambio de archivo durante la carga, pantalla completa y reanudación tras reiniciar. Para los ASS/SSA externos, entrega una ruta de prueba en lugar de abrir el diálogo del sistema. Con un MKV verifica títulos e idiomas, rechaza seleccionar el flujo de vídeo como subtítulo y alterna dos pistas. Las pruebas de ambos orígenes usan el renderizador real y comprueban colores, capas, movimiento y conservación del elemento de vídeo. En música verifica tres cambios entre vistas con el mismo elemento, etiquetas ausentes, respuesta a ritmos distintos, silencio real, señal antes del volumen maestro, minimización y pérdida y recuperación del contexto gráfico. El reproductor y las escenas se probaron bloqueando peticiones externas del WebView. El codificador Media Foundation de HEVC no estaba disponible en el equipo de pruebas.

Con `NABNAB_PLAYBACK_LIVE_DOWNLOAD=1`, la misma prueba descarga una muestra pública a través de la cola nativa mientras suena un archivo local. Con la pila normal de Windows se guardaron 1.128.375 bytes y la pista avanzó 1,74 segundos entre el inicio de la transferencia y su final, sin cambiar de archivo ni pasar a pausa. [Muestra de vídeo de MDN](https://developer.mozilla.org/shared-assets/videos/flower.mp4)

Con `NABNAB_PLAYBACK_DESKTOP_GESTURE=1`, la prueba usa la rueda y el teclado de Windows con el mini flotante enfocado y con una ventana de prueba independiente. Comprueba el foco, la selección al soltar Alt, la cancelación con Esc y que el gesto deja de abrir la rueda al detener la sesión.

Con `NABNAB_PLAYBACK_DESKTOP_TRAY=1`, abre el menú nativo de bandeja con audio y vídeo en reproducción. Comprueba que el mini aparece con la ventana principal minimizada, que conserva el mismo elemento multimedia y que el menú desactiva la acción cuando se cierra la sesión.

Con `NABNAB_PLAYBACK_DESKTOP_MINI_KEY=1` y la bandeja desactivada, envía **Ctrl + Mayús + M** desde Windows y comprueba el mismo recorrido para audio y vídeo.

Con `NABNAB_PLAYBACK_DESKTOP_RESTORE=1`, la prueba usa un MP3 con un título largo y restaura dos veces la ventana principal maximizada con el comando nativo de Windows. Comprueba que todos los controles del mini queden a la vista, que la interfaz y la barra compacta vuelvan y que una solicitud de minimizar obsoleta no vuelva a separar la ventana.

Con `NABNAB_PLAYBACK_MINI_WHEEL=1`, abre la rueda compacta con cinco pistas en el mini flotante. Comprueba que las tarjetas caben, que cerrar devuelve el foco y que se puede cambiar de pista con el teclado antes de restaurar la ventana principal. También detiene una pista de audio y un vídeo desde el mini flotante y verifica que la ventana principal vuelve a mostrarse con la sesión cerrada.

Con `NABNAB_PLAYBACK_WINDOWS_MEDIA=1`, la prueba busca la sesión multimedia de los archivos de prueba y verifica la carátula, la pausa, la reanudación, la búsqueda y los saltos de pista con la ventana minimizada. [Controles multimedia de Windows](https://learn.microsoft.com/en-us/uwp/api/windows.media.control.globalsystemmediatransportcontrolssession)

En Windows, compilación 26200, con Intel Iris Xe y ANGLE/D3D11, se observaron 60 FPS en Automática y 30 FPS en Ahorro, en la escena Órbita a 900 × 620 px CSS. Se midieron los fotogramas dibujados durante 2,3 segundos en cada modo, con la música activa y el selector de escenas abierto. Ahorro usó un lienzo interno de 610 × 420 px. Las cifras corresponden a ese equipo y esas condiciones.

El frontend de producción ocupa 2.221.082 bytes, 7.602 menos que `e191ff3` con el mismo compilador. Las 16 vistas previas bajaron de 65.850 a 55.240 bytes. El código de escenas se carga al abrir la vista musical. Se mantuvieron WebView2 y FFmpeg como motores existentes. La medida corresponde al frontend compilado. El instalador requiere su propia medición.

Una segunda comparación con Vite 7.3.7 mide 1.542.609 bytes para el frontend de 0.4.0 (`eea85f6`) y 1.606.605 bytes para `c3cf4cc`, un aumento de 63.996 bytes (4,15 %). Para repetir la medición tras compilar, ejecuta `npm run size:release -- --frontend`. El comando suma el tamaño de los archivos de salida sin compresión y separa JavaScript, CSS y recursos estáticos. La medida del instalador usa `npm run size:release`.

Las pruebas de navegador de audio y biblioteca cubren las listas, los capítulos, los marcadores y la búsqueda de subtítulos.

[Vídeo con controles](playback/video-controls.png) · [Pistas de audio](playback/video-audio-tracks.png) · [Vídeo con los controles ocultos](playback/video-clean.png) · [Subtítulos ASS externos](playback/video-ass.png) · [Subtítulos integrados en MKV](playback/video-embedded.png) · [Previsualización al buscar](playback/video-seek.png) · [Música a 900 px](playback/music.png) · [Fósforo](playback/phosphor-full.png) · [Galería de escenas](playback/scenes.webp) · [Ajustes de escena](playback/scene-settings.webp) · [Barra compacta a 900 px](playback/compact.png)

[Salto rápido sobre el escritorio](playback/quick-skip-desktop.png) · [Salto rápido en el mini flotante](playback/mini-quick-skip.png) · [Mini flotante de audio](playback/mini-audio.png) · [Mini flotante de vídeo](playback/mini-video.png)
