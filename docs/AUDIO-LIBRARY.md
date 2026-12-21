# Biblioteca de audio

En **Biblioteca → Audio** puedes alternar entre Música, Podcasts, Audiolibros y Listas. En Música, elige una tarjeta de **Álbumes** para ver sus pistas, ordenadas por disco y número. La estantería usa portadas locales o incrustadas cuando están disponibles. También puedes filtrar por artista, álbum o género. Si un archivo antiguo aparece sin etiquetas, selecciónalo y usa **Leer etiquetas pendientes**.

**Solo archivos ausentes** filtra las pistas que ya no están en su ruta guardada. Usa **Localizar archivo** en la fila para indicar la nueva ubicación. Si se recupera el archivo, desaparece del filtro de ausentes y vuelve a estar disponible para reproducir.

Al abrir un álbum, la cabecera muestra su artista, la duración disponible y cuántas pistas faltan en disco. **Reproducir álbum** empieza por la primera pista disponible. **Álbum a continuación** coloca las demás en la cola sin interrumpir la pista actual. Ambas acciones usan el orden de disco y pista como base y abarcan el álbum aunque hayas filtrado la tabla. El reproductor aplica su preferencia de reproducción aleatoria al iniciar la escucha.

![Cabecera de un álbum de dos discos con archivos de prueba](audio-album-playback.png)

Al cambiar entre Música, Podcasts y Audiolibros, cada vista recuerda su búsqueda, página y selección mientras nabnab está abierto. El resumen indica cuántas pistas marcadas quedan fuera de la página actual. Las acciones de selección se aplican a la vista activa.

**Solo selección** reúne todas las pistas marcadas en el orden en que las elegiste, incluidas las que quedaron fuera al cambiar un filtro o de página. Puedes quitar pistas antes de ponerlas a continuación, crear una lista o editar etiquetas. Pulsa **Solo selección** otra vez para recuperar tus filtros y la página anterior.

El minirreproductor permanece visible al cambiar de sección. La cola **A continuación** es independiente de Descargas. En música, puedes activar el modo aleatorio y alternar entre repetir toda la cola o repetir una pista. Los controles multimedia de Windows muestran el título, el artista y la carátula disponible. Utilizan la misma cola aunque la ventana principal esté minimizada.

Pulsa **Ctrl + K** y escribe el nombre de una lista guardada para abrirla en **Biblioteca → Audio → Listas**. La pista actual y su cola siguen como estaban. Si estás editando una lista o revisando una importación, termina o cancela esa edición antes de abrir otra desde la búsqueda.

En Música o Podcasts, marca una o varias pistas y pulsa **Reproducir a continuación**. Las pistas se colocan en el orden en que las marcaste, incluidas las que ya estaban en cola. La pista actual sigue sonando y el orden se conserva al reiniciar. La próxima pista aparece junto a la selección y en **A continuación**. Con la cola vacía, la primera pista queda preparada en pausa.

**Quitar de la biblioteca** retira las apariciones del archivo en la cola y conserva el original en disco. Si quitas la pista actual, el reproductor prepara otra pista disponible en pausa. Si quitas la última pista disponible, se cierra la sesión.

En **Ajustes → Sesiones y privacidad → Caché de miniaturas** puedes ver cuánto ocupan las carátulas y otras miniaturas generadas. nabnab retira las más antiguas al superar 512 imágenes o 128 MiB. **Vaciar miniaturas…** pide confirmación. Las imágenes se generan de nuevo al necesitarlas.

La **Estantería** de audiolibros agrupa capítulos de LibriVox y reconoce archivos M4B. **Continuar** recupera el punto guardado del capítulo o abre el siguiente si el anterior llegó al final. La cola de capítulos se limita al libro que estás escuchando. El minirreproductor ofrece velocidad, retroceso de 15 segundos y temporizador por minutos o al final del capítulo. Los marcadores se guardan en Biblioteca. Si hay capítulos incrustados, se puede saltar a ellos.

Si moviste el archivo del capítulo que estabas escuchando, la Estantería muestra el capítulo y el punto guardado. Pulsa **Localizar archivo** y elige el archivo original en su nueva carpeta. **Continuar** vuelve a estar disponible desde el mismo punto.

Abre una edición de LibriVox para ver cuántos capítulos tienes disponibles frente al total publicado, cuando ese dato acompañe a la descarga. La ficha distingue los archivos indexados que faltan y mantiene los recuentos al buscar por título, lector o idioma. **Ver edición en LibriVox** abre el catálogo en nabnab para revisar qué capítulos quedan por guardar. Las ediciones guardadas sin el total muestran el número de capítulos disponibles.

![Ficha de una edición con tres de cinco capítulos disponibles, con datos de prueba](audio-librivox-edition.png)

Al sacar el minirreproductor a una ventana, puedes usar esos controles con nabnab minimizado. El título del capítulo aparece debajo del libro cuando el archivo incluye un índice. Al volver a la barra se mantienen la posición, la velocidad y el temporizador de la sesión.

Con **Fin del capítulo** activo, si buscas otra posición dentro del archivo, el descanso sigue el capítulo de destino. La reproducción se pausa y guarda la posición en el límite del capítulo.

![Audiolibro en el minirreproductor flotante con el descanso al final del capítulo seleccionado](playback/mini-audiobook.png)

Al reproducir un libro desde la Estantería, la cola se forma con los capítulos consecutivos disponibles alrededor del que elijas. Si tienes los capítulos 1, 2 y 4, la escucha iniciada en el 1 se detiene después del 2. El aviso identifica el capítulo que falta. **Ver edición en LibriVox** abre su ficha para revisar los capítulos. También puedes elegir el capítulo 4 directamente en la Estantería.

Si el siguiente capítulo estaba indexado y moviste su archivo, el aviso ofrece **Localizar capítulo**. Elige el archivo en su nueva ubicación para recuperar **Continuar** desde el punto guardado. La reproducción empieza cuando pulsas **Continuar**.

![Acceso para localizar el siguiente capítulo, con datos de prueba](audio-locate-next-chapter.webp)

![Aviso tras terminar el capítulo 2 cuando el capítulo 3 falta, con datos de prueba](audio-audiobook-gap.png)

Abre un M4B desde la **Estantería** para ver sus capítulos antes de reproducirlo. **Reproducir** abre el capítulo desde el inicio y **Retomar** vuelve al punto guardado de ese capítulo. **Continuar audiolibro** indica el nombre del último capítulo y el tiempo transcurrido dentro de él. Los puntos se conservan al cerrar nabnab y al pasar a otro capítulo desde el índice.

Selecciona pistas para crear una lista, añadirlas a una existente o editar sus etiquetas. Puedes cambiar el orden y quitar entradas desde **Listas → Editar lista**. La previsualización de etiquetas muestra los campos que cambiarán. **Guardar etiquetas** actualiza la base de nabnab. **Crear copias con etiquetas** usa la cola para generar archivos nuevos y compara la huella de los flujos de audio antes de incorporarlos a Biblioteca. Se probaron MP3, M4A, M4B, FLAC, OGG y Opus con los motores de producción. Los originales se conservan.

Al editar una lista, activa el número de una pista y escribe su nueva posición para moverla en un paso. Las flechas permiten ajustar el orden pista a pista con el foco en la misma grabación. Pulsa **Guardar lista** para confirmar el orden.

En un lote, **Archivo para comparar** permite revisar los valores actuales y nuevos de cada pista. La tabla distingue los campos que se borrarán de los que ya coinciden.

Desde la pista actual, **Elegir portada** permite asociar un JPEG, PNG o WebP local. Quitar la asociación vuelve a mostrar la portada incrustada cuando está disponible.

**Letras locales** lee el LRC que acompaña a la pista. **Asociar archivo LRC** permite elegir otro archivo local. El panel marca la línea actual y se actualiza al cambiar de pista. Pulsa una línea para saltar a su marca de tiempo o desactiva **Seguir letra** para recorrer la lista a tu ritmo. Las líneas con la misma marca aparecen juntas.

![Letras locales sincronizadas en el panel de Audio](audio-lyrics.png)

En **Listas → Importar lista** puedes abrir M3U, M3U8, PLS o CSV en UTF-8. En CSV, confirma las columnas y la unidad de duración. nabnab reconoce identificadores y rutas de archivos que ya están en Biblioteca. Abre las sugerencias de una entrada para comparar la duración y la ruta completa de las grabaciones. El indicador de versión compara el texto con el nombre del archivo o del álbum. La referencia remota o ausente queda seleccionada al empezar. Puedes elegir una grabación local y preparar la lista conservando su orden.

**Buscar en la lista** localiza entradas por título, artista o versión. **Solo referencias** oculta las entradas que ya correspondían a un archivo local al importar. Conserva los números de la lista original y las elecciones hechas, incluso si una búsqueda las oculta. **Preparar lista** incluye todas las entradas.

Si una lista solo contiene rutas y las carpetas cambiaron, nabnab usa el nombre del archivo de audio sin la extensión para sugerir pistas de Biblioteca. La ruta original se conserva hasta que elijas una grabación. Si guardaste una lista antigua con la extensión en el título, puedes encontrar las sugerencias en **Revisar referencias**.

![Dos referencias de una lista de 42 entradas con una grabación local elegida, con datos de prueba](audio-playlist-reference-filter.webp)

Pulsa **Escuchar** debajo de una grabación para reproducirla desde el inicio en la barra compartida. La elección sigue en su radio correspondiente. **Terminar escucha**, salir de Audio o llegar al final vuelve a la pista anterior, con su punto de reproducción y estado de pausa. También puedes escuchar los resultados de búsqueda en **Revisar referencias**.

![Comparación de dos grabaciones locales con una escucha activa](audio-playlist-audition.png)

La cabecera de una lista guardada muestra las pistas disponibles, su duración si se conoce y las referencias remotas o ausentes. **Reproducir lista** empieza en la primera pista disponible y usa el orden de la lista cuando el modo aleatorio está desactivado. **Lista a continuación** coloca las pistas disponibles tras la que está sonando. Si la cola está vacía, deja la primera preparada en pausa.

Para colocar una sola pista tras la actual, usa **Reproducir a continuación** en su fila. Si ya estaba más adelante en la cola, se mueve a la próxima posición.

![Lista con archivos locales, referencias pendientes y la cola de reproducción](audio-playlist-playback.png)

Cuando incorpores más música, abre la lista guardada y pulsa **Revisar referencias**. Verás las entradas remotas o ausentes en su posición original, con las grabaciones disponibles en Biblioteca. Elige una grabación, pulsa **Preparar cambios** y después **Guardar lista**. La lista conserva el título de origen y, si la exportación los incluía, el identificador, el artista, la duración y la versión. Si la copia local deja de estar disponible, nabnab usa esos datos en la siguiente revisión y te deja confirmar la grabación. Las entradas antiguas usan el título, el identificador o la ruta que ya tengan guardados.

Para ir directamente a una entrada, pulsa **Buscar grabación** en su fila. Se abre la página de revisión que le corresponde, con sus sugerencias y la búsqueda local a mano. **Cerrar revisión** vuelve a la misma fila.

Si moviste una pista local que la lista ya tenía asociada, pulsa **Localizar archivo** en su fila y elige esa misma grabación. La lista conserva el orden y la asociación, incluso si la pista aparece más de una vez.

![Acceso a la búsqueda desde dos entradas pendientes de una lista de prueba](audio-playlist-find-recording.png)

Si la grabación está guardada con otro nombre, abre **Buscar en Biblioteca** en su entrada. Puedes buscar por título, artista, álbum o nombre de archivo, tanto al importar como al revisar una lista guardada. Compara la duración y la ruta antes de elegir. La grabación elegida queda visible al cambiar la búsqueda. Usa **Conservar referencia original** para deshacer esa elección antes de guardar.

![Búsqueda manual de una grabación con la copia elegida y otro resultado local](audio-playlist-manual-match.png)

En Windows se comprobó con tres WAV sintéticos. Tras retirar la copia original y reiniciar, la revisión sugirió primero la grabación en directo y conservó los metadatos al confirmar la sustitución con el teclado.

La prueba de interfaz reproduce un WAV silencioso en Edge con almacenamiento de escritorio simulado. Comprueba el orden por disco y pista, la estantería con teclado, la continuidad del reproductor, el descanso de audiolibros, las letras y la edición de listas y etiquetas. La prueba nativa usa audio sintético y verifica que, después de reiniciar nabnab, **Continuar** abre el capítulo siguiente de un libro cuyo capítulo anterior terminó. La integración con Windows se comprueba mediante solicitudes del sistema a la sesión multimedia de prueba.

Con `NABNAB_PLAYBACK_LYRICS=1`, `tests/native-playback.browser.mjs` abre dos LRC locales. Comprueba el desplazamiento de tiempo declarado en el archivo, las líneas simultáneas y el cambio de letra al pasar de pista. La revisión visual se hizo a 900 y 1180 px.

Con `NABNAB_PLAYBACK_EMBEDDED_BOOK=1`, `tests/native-playback.browser.mjs` importa un M4B local de tres capítulos, guarda dos puntos de escucha y comprueba ambos tras reiniciar nabnab. También verifica que el resumen cambia al retomar y pausar otro capítulo. La revisión visual se hizo a 900 y 1180 px. [Índice de capítulos en Windows](audio-embedded-chapters.png)

Con `NABNAB_PLAYBACK_BOOK_GAP=1`, la prueba de Windows usa tres WAV sintéticos. Comprueba que la cola se detiene en el capítulo 2, que el aviso vuelve a aparecer tras reiniciar y que el capítulo 4 sigue disponible para reproducirlo manualmente. En Edge se comprobó el aviso a 900 y 1180 px y la apertura de la ficha con teclado usando datos simulados.

Con `NABNAB_PLAYBACK_ALBUM=1`, la prueba nativa importa MP3 sintéticos de dos discos en orden distinto al del álbum. Comprueba que un archivo ausente queda fuera de la reproducción, que un filtro de la tabla no limita el álbum y que ponerlo a continuación conserva la pista activa y el orden al recargar WebView2. La cabecera se revisó a 900 y 1180 px.

![Biblioteca de audio y minirreproductor persistente con datos de prueba](audio-library-preview.png)

![Estantería de audiolibros y continuación en el capítulo siguiente con datos de prueba](audio-bookshelf.png)

Si el identificador de una pista y su ruta apuntan a grabaciones locales distintas, abre **Comparar ruta e identificador**. La lista conserva la referencia original hasta que elijas una grabación y guardes los cambios.

![Revisión de una lista importada y elección de una grabación local](audio-playlist-matching.png)

![Revisión de las referencias pendientes de una lista guardada](audio-playlist-rematch.png)

![Previsualización de etiquetas y creación explícita de copias](audio-tags-preview.png)

![Selección de audio y próxima pista en una ventana de 900 píxeles](audio-play-next.png)

![Selección de Música con una pista fuera de los resultados visibles](audio-view-selection.png)
