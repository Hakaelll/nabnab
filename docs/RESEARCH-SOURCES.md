# Investigación y audiolibros

En **Plataformas → Archivos y documentos**, pega un enlace, un identificador o un DOI. Selecciona los archivos, revisa el tamaño y el destino, y usa **Añadir a Descargas**. También puedes pegar enlaces de estos orígenes en Inicio. Las búsquedas de arXiv y LibriVox se pueden guardar en **Biblioteca → Fuentes** para revisarlas manualmente. Dentro de una ficha, **Volver a resultados** recupera las páginas ya cargadas y devuelve el foco a la fila que abriste.

Desde una copia de arXiv o Zenodo en Biblioteca, pulsa **Consultar origen** para abrir la versión de arXiv o el registro de Zenodo del que procede. **Volver a Biblioteca** recupera los detalles de la copia.

En Inicio también puedes pegar un identificador de arXiv, `zenodo:123` o un DOI de Zenodo. Debajo de la entrada verás el origen reconocido. Pulsa **Intro** para consultar la ficha.

La ficha muestra cuántos archivos aceptó la cola y la carpeta de destino. **Ver en Descargas** abre el trabajo desde ahí. Si se añadieron varios archivos, abre **Ver trabajos añadidos** para elegir uno.

**Filtrar resultados cargados** busca por título o identificador, con o sin tildes, en los catálogos de arXiv y LibriVox y en las comunidades e historiales de Zenodo. **Cargar más** aplica el mismo filtro a la página nueva. Puedes abrir una ficha y volver a la lista con el filtro activo.

arXiv y LibriVox conservan por separado lo que escribes en su buscador mientras la aplicación está abierta. Al volver a un catálogo, puedes editar la consulta anterior y pulsar **Buscar**.

![Un catálogo de LibriVox filtrado después de cargar otra página, con datos de prueba](research-catalog-filter.webp)

Si abriste la ficha con **Elegir archivos** desde una fuente seguida, pulsa **Volver a la fuente** para recuperar la página, los filtros y el foco de la fila.

En **Biblioteca → Fuentes**, pulsa **Ignorar** para retirar un resultado de los pendientes de revisión. Para recuperarlo, filtra por **Ignorado** y pulsa **Volver a revisión**.

## arXiv

- Busca por título, autor o categoría. Puedes abrir un identificador como `arXiv:2401.00001` o un enlace de artículo.
- Cada PDF tiene su propia fila con número de versión, nombre de archivo, fecha y licencia cuando arXiv las informa. **Ver ficha** abre el resumen, los autores y el identificador exacto de esa versión en la misma fila. Puedes consultar la ficha mientras preparas la descarga de otras versiones. **Cerrar ficha** devuelve el foco al botón que la abrió.
- El resumen encima de la lista corresponde a la versión más reciente. La referencia guardada identifica la versión exacta y conserva autores, fecha y licencia cuando los informa el origen.
- Si ya tienes esa versión en Biblioteca, la fila muestra el tamaño y **Abrir copia**. El lector local abre ese PDF en la última página guardada. Al cerrarlo, recuperas la selección y el foco en la misma ficha o en **Fuentes**. La acción **Abrir con el sistema** sigue disponible en el panel para leer el PDF sin el componente MuPDF de nabnab.
- En **Copia local**, elige **En Biblioteca** o **Sin copia local**. **Marcar versiones sin copia** selecciona las versiones visibles que aún faltan. **Solo seleccionados** reúne las marcas aunque hayas cambiado la búsqueda o el filtro. Añadirlas a Descargas sigue siendo una acción separada.
- **Seguir versiones** guarda un artículo en **Biblioteca → Fuentes** para revisarlo manualmente. Cada revisión tiene su propia ficha. **Elegir archivos** abre la versión exacta y **Abrir copia** lleva al PDF que ya está en Biblioteca. Los resultados muestran primero la revisión más reciente. Puedes buscar por identificador o por número de versión. El seguimiento consulta hasta diez versiones por bloque y conserva el punto de continuación cuando la consulta reciente solapa las revisiones ya examinadas.
- La búsqueda consulta hasta 20 resultados por página y 200 por búsqueda. La API Atom se consulta de una en una, con tres segundos entre peticiones y una caché acotada en memoria.

[Manual de la API](https://info.arxiv.org/help/api/user-manual.html) · [Condiciones de la API](https://info.arxiv.org/help/api/tou.html) · [Disponibilidad por versión](https://info.arxiv.org/help/versions.html) · [Licencias de arXiv](https://info.arxiv.org/help/license/index.html)

![Ficha exacta de un PDF de arXiv con una versión distinta marcada para descargar](arxiv-version-details.png)

![Lector local abierto en la página guardada de una versión de prueba](arxiv-reader.png)

## Zenodo

- Abre un enlace de registro, un ID numérico o un DOI. La ficha distingue el registro concreto del conjunto al que pertenece. Cada archivo queda ligado al registro concreto, aunque se haya abierto mediante un DOI de conjunto.
- **Historial de versiones** enumera los registros públicos de la familia. Abre una versión para elegir sus archivos o usa **Seguir versiones** para revisar las novedades manualmente desde Biblioteca.
- Pega el enlace principal de una comunidad pública de Zenodo para ver sus registros recientes. **Cargar más** consulta bloques de 20, con un máximo de 200 por exploración. Abre un registro para revisar sus archivos y vuelve a la misma fila con **Volver a la comunidad**.
- Desde un registro de la comunidad, abre **Historial de versiones** para consultar otra versión de la misma familia. **Volver al registro** recupera los archivos marcados y el filtro del registro inicial. **Volver a la comunidad** recupera las páginas cargadas y el foco en la fila de origen.
- **Seguir comunidad** guarda su identificador estable en **Biblioteca → Fuentes**. La revisión es manual. Abre el registro concreto antes de elegir archivos para Descargas.
- Revisa el tipo, la versión, el tamaño y el checksum de los archivos. Si la ficha cambia antes de añadir la selección a la cola, pulsa **Actualizar archivos**. Se conservan las marcas cuando coinciden el identificador, nombre, versión, tamaño y checksum publicado. Marca de nuevo los archivos que sigan disponibles y quieras guardar. Si el cambio se detecta después de encolar, usa **Revisar origen** en Descargas.
- Antes de guardar el archivo en Biblioteca, nabnab comprueba el tamaño publicado y el checksum MD5 o SHA-256 cuando están disponibles. Si el tamaño recibido difiere, Descargas muestra el motivo y permite reintentar.
- La actualización también comprueba las marcas de páginas posteriores. **Ver marcas retiradas** explica qué archivos cambiaron, cuáles ya no figuran en el registro y cuáles carecen de un checksum para confirmar la coincidencia.
- Si la selección suma al menos 1 GiB o incluye archivos de tamaño desconocido, **Revisar descarga** reúne los archivos marcados y muestra el total conocido, cuántos tamaños faltan y el destino. Pulsa **Confirmar descarga** para enviarlos a la cola. Si ya abriste **Solo seleccionados**, puedes confirmar desde esa vista.
- **En Biblioteca** indica que ya tienes una copia de ese archivo del registro abierto. nabnab compara la versión y el checksum con la procedencia guardada, y el tamaño con el que figura en Biblioteca. **Mostrar carpeta** abre la ubicación de la copia en el Explorador. Los archivos de otro registro de la misma familia se revisan por separado.
- Pulsa **Verificar copia** para leer el archivo local y compararlo con el MD5 o SHA-256 publicado. El resultado aparece junto a la copia. Para detener la lectura, pulsa **Cancelar** o sal de la ficha. [Campos de archivo de la API de Zenodo](https://developers.zenodo.org/#deposition-files)
- En Windows, Descargas comprueba el espacio disponible para cada archivo de tamaño conocido antes de escribirlo. Si la descarga puede continuar desde un parcial verificado, solo cuenta los bytes pendientes. Si el disco se llena durante la escritura, la aplicación conserva el parcial y muestra el aviso de espacio insuficiente. Libera espacio y pulsa **Reintentar**. Cuando la comprobación inicial detecta la falta de espacio, **Detalles → Diagnóstico técnico** muestra los bytes necesarios y los disponibles.
- Si el trabajo se interrumpió con todos los bytes en disco, **Reintentar** puede pasar directo a la verificación. Hace falta que coincidan el tamaño publicado, la URL y la etiqueta de versión que devuelve el servidor. [Información de tamaño en respuestas HTTP 416](https://www.rfc-editor.org/rfc/rfc9110.html#section-14.4)
- Si el servidor admite rangos y proporciona un ETag fuerte, **Pausar** conserva los bytes recibidos y **Reanudar** intenta continuar desde ese punto. Cuando el servidor devuelve el archivo completo, nabnab empieza de nuevo con esa respuesta. [Validación HTTP con If-Range](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.5)
- La fila y **Detalles** indican cuánto ocupa un parcial sin verificar. **Descartar parcial** elimina solo ese temporal. El trabajo sigue en Descargas para que puedas reintentarlo desde el principio.
- El filtro **Copia local** muestra todos los archivos, los que no tienen copia local o los que ya están en Biblioteca. **Marcar archivos sin copia** añade los archivos visibles que faltan a la selección. El lote admite hasta 199 archivos y la cola empieza al pulsar **Añadir a Descargas**.
- Puedes ordenar los archivos cargados de mayor a menor tamaño o al revés. Los archivos sin tamaño publicado quedan al final. Las marcas se conservan al ordenar y al cargar otra página.
- Usa **Solo seleccionados** para revisar todos los archivos marcados, incluidos los que el texto de búsqueda había ocultado. Puedes quitar archivos y ver cómo cambia el total. Pulsa el botón de nuevo para recuperar la búsqueda anterior.
- Los registros con archivos restringidos, embargados o sin acceso público declarado muestran metadatos sin permitir la descarga. La cola guarda archivos sin ejecutarlos.

![Archivos sin copia local marcados, con el total conocido y el tamaño pendiente](zenodo-files-without-copy.png)

![Resultado de una comprobación de checksum en la fila de una copia de prueba](zenodo-copy-check.png)

[API de registros y límites](https://developers.zenodo.org/#records) · [Versiones de registros](https://help.zenodo.org/docs/deposit/manage-versions/)

## LibriVox

- Elige un idioma y deja el título vacío para explorar las ediciones recientes en ese idioma. Usa **Cargar más** para pasar de una página a la siguiente. Cada página consulta hasta 25 posiciones y agrupa las fichas repetidas. **Seguir idioma** guarda el catálogo para revisarlo manualmente en Biblioteca → Fuentes.
- También puedes buscar por el comienzo del título y filtrar por idioma. Abre la edición correspondiente. Los capítulos muestran número, lector e idioma cuando están disponibles.
- Puedes combinar **Idioma del capítulo**, **Lectura** y la búsqueda de texto. La ficha muestra cuántos capítulos coinciden de los que ya se cargaron. Al entrar desde un catálogo por idioma, la ficha selecciona ese idioma si figura en los capítulos cargados.
- Marca capítulos individuales o selecciona los visibles. Cambiar de filtro conserva las marcas anteriores y el resumen muestra todo lo que se enviará a Descargas. Biblioteca identifica los archivos como audiolibro, conserva la edición y crea una colección para reunir sus capítulos. El filtro **Audiolibros** está en el selector de contenido de Biblioteca.
- La ficha indica cuántos capítulos de esa edición tienes disponibles en Biblioteca y los señala en la lista. **Abrir en Estantería** muestra la edición en **Biblioteca → Audio → Audiolibros**. La Estantería conserva el recuento total de archivos que publica el catálogo al descargar un capítulo. Desde allí puedes elegir un capítulo, continuar donde lo dejaste o volver a la ficha de esa edición. [Total de archivos en la API de LibriVox](https://librivox.org/api/info)
- Pulsa **Ver capítulo en Estantería** junto a una copia guardada para abrir la página que contiene ese capítulo y enfocar su fila. La reproducción comienza si pulsas la fila. [Acceso al capítulo 61 con datos de prueba](librivox-chapter-in-library.webp)
- En **Copia local**, elige **Sin copia local** para ver qué capítulos te faltan de esa edición. Combínalo con idioma, lector o búsqueda y pulsa **Marcar capítulos sin copia** para añadir los resultados visibles a la selección. Si falta un archivo en disco, su capítulo vuelve a aparecer con este filtro.
- **Cargar más capítulos** aplica los filtros actuales a la página siguiente y enfoca el primer capítulo nuevo que puedes marcar. Si todavía quedan páginas y ninguna de las visibles coincide, el aviso se refiere a los capítulos cargados. Para seguir explorando desde **Solo seleccionados**, desactiva ese modo.
- Si terminas de escuchar los capítulos disponibles y quedan archivos de la edición por guardar, la Estantería muestra el recuento cuando LibriVox lo publica. **Ver capítulos sin copia** abre esa edición con el filtro **Sin copia local** aplicado.
- Antes de añadir los capítulos a Descargas, pulsa **Solo seleccionados** para revisar todas las marcas, incluidas las que quedaron fuera del filtro. Desmarca los capítulos que quieras quitar. Pulsa el botón otra vez para volver a la búsqueda y los filtros anteriores.
- La búsqueda por título usa la API de audiolibros de 20 en 20. La exploración por idioma usa la lista y la paginación de la [búsqueda pública de LibriVox](https://librivox.org/search). Al abrir una edición, la aplicación lee el RSS y, para los archivos alojados en Internet Archive, reutiliza las comprobaciones de acceso y las descargas de ese adaptador. La ficha conserva la declaración de dominio público de LibriVox para Estados Unidos. Comprueba la situación en tu país.

[Catálogo oficial](https://librivox.org/api/info) · [Dominio público](https://librivox.org/pages/public-domain/)

![Un capítulo sin copia local marcado por idioma y lector en una edición de prueba](librivox-missing-chapters.png)

## Cursos

El flujo de Rocketseat, Coursera, Domestika y Skillshare utiliza el sitio oficial para la sesión del alumno y la descarga permitida por ese sitio. En nabnab puedes importar la carpeta elegida y estudiar sus materiales con el orden y el progreso de Cursos. La [guía de cursos](COURSES.md) detalla qué materiales admite cada plataforma y el alcance de esta integración.

## Comprobaciones

La prueba de interfaz usa datos simulados. Recorre la selección por versión, el retorno con teclado tras paginar o encontrar un error, y la selección de capítulos en ventanas de 1180 × 780 y 900 × 620. Las pruebas Rust cubren identidad por versión, lectura de metadatos, capítulos ordenados y seguimiento manual.

Con `NABNAB_RESEARCH_ARXIV_DETAILS_ONLY=1`, la prueba de Windows abre la ficha pública de `2506.08399v1` mientras está marcada la v2. Comprueba que conserva la selección y el foco al cerrar y que la consulta de la ficha por sí sola no prepara una descarga. La prueba de Edge usa dos licencias y resúmenes distintos para verificar a qué versión corresponde cada dato. [Artículo de arXiv](https://arxiv.org/abs/2506.08399v1)

Con `NABNAB_RESEARCH_ARXIV_COPIES_ONLY=1`, la prueba de Windows guarda la v1, comprueba los filtros de copia y revisa la selección de la v2 a 900 y 1180 px. Después guarda el seguimiento manual y abre la v2 exacta desde Fuentes. Solo se descarga la v1.

La prueba nativa descargó dos versiones distintas del mismo PDF de arXiv y comprobó que ambas se conservan. Descargó un CSV de Zenodo de 450 bytes y verificó el MD5 publicado. Descargó dos capítulos de LibriVox en orden inverso y comprobó el orden de lectura en Biblioteca. [Artículo de arXiv](https://arxiv.org/abs/2506.08399) · [Registro de Zenodo](https://zenodo.org/records/14634897) · [Edición de LibriVox](https://librivox.org/aesops-fables-volume-1-fables-1-25/)

Con `NABNAB_RESEARCH_ZENODO_ONLY=1`, la prueba nativa descarga solo ese CSV. Al abrir el DOI del conjunto desde Inicio, comprueba que la ficha identifica la copia descargada y que no se crea otro trabajo. La prueba de Edge verifica la acción **Mostrar carpeta** con teclado a 900 y 1180 px y distingue una copia ausente, una versión distinta y discrepancias de tamaño o checksum.

La prueba por idioma consultó dos páginas reales en español. La primera mostró 23 ediciones distintas y la segunda avanzó aunque sus capítulos pertenecían a una edición ya visible. Se abrieron los capítulos de *La desheredada*, se volvió a la misma fila y se guardó la revisión manual con 23 ediciones y cero trabajos de descarga. [La desheredada en LibriVox](https://librivox.org/la-desheredada-by-benito-perez-galdos/)

Para repetir la prueba nativa, inicia Vite en el puerto 1420 y ejecuta `node tests/native-research.browser.mjs` con Playwright y el ejecutable de depuración de Windows disponibles. Las capturas quedan en `artifacts/native-research` y los resultados se imprimen en la terminal. Al finalizar se eliminan las descargas de prueba, la base temporal y el perfil de WebView2.

Con `NABNAB_RESEARCH_LANGUAGE_ONLY=1` la prueba se limita a consultar el catálogo de LibriVox, abrir una edición y guardar un seguimiento manual con un límite de 25 posiciones.

Con `NABNAB_RESEARCH_COMMUNITY_ONLY=1`, la prueba nativa consultó 14 registros públicos de una comunidad de Zenodo. Abrió un registro concreto, volvió a la misma fila y guardó el seguimiento manual. Guardar de nuevo con el identificador estable reutilizó la misma fuente y Descargas quedó vacía. La prueba de Edge comprobó la paginación y el regreso con datos simulados a 900 y 1180 px. [Comunidad de prueba](https://zenodo.org/communities/cfa)

Con `NABNAB_RESEARCH_CHAPTER_FILTERS_ONLY=1` la prueba combina idioma y lectura en una edición multilingüe, cambia el filtro y recupera el capítulo marcado con **Solo seleccionados**. La cola descargó únicamente el capítulo 3, leído en español por Alexandria Adair, con 1.048.675 bytes. **Abrir en Estantería** enfocó esa edición y mostró un capítulo disponible frente al total de la API, con el reproductor vacío. Edge comprobó a 900 y 1180 px la búsqueda por lector e idioma, el recuento con una copia duplicada y el estado de los archivos ausentes con datos de prueba. [Edición multilingüe en LibriVox](https://librivox.org/mini-multilingual-bedtime-stories-2-by-aesop/)

![Selección de PDF por versión de arXiv](arxiv-versions.png)

![Una versión de arXiv guardada y otra pendiente con datos de prueba](arxiv-saved-copy.png)

![Volumen y checksum antes de descargar un archivo de Zenodo](zenodo-selection.png)

![Selección de Zenodo con un archivo de tamaño desconocido](zenodo-review.png)

![Un archivo guardado junto a los demás archivos de la versión de Zenodo, con datos de prueba](zenodo-saved-copy.png)

![Comunidad pública de Zenodo en la aplicación de Windows](zenodo-community.png)

![Capítulos seleccionados de una edición de LibriVox](librivox-chapters.png)

![Exploración del catálogo oficial de LibriVox por idioma en Windows](librivox-language.png)

![Filtros por idioma y lectura en una edición multilingüe de LibriVox](librivox-chapter-filters.png)

![Capítulo en español seleccionado mientras el filtro de inglés está en pausa](librivox-chapter-review.png)

![Ficha de LibriVox con el capítulo guardado y el acceso a la estantería, con datos de prueba](librivox-shelf-link.png)
