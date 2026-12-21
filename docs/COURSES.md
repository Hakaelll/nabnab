# Cursos y estudio local

La vista Cursos permite importar una carpeta y organiza sus archivos por subcarpetas, con orden natural para nombres numerados. Los archivos se incorporan a la biblioteca común. Cada lección conserva su estado aprendido, sus notas y la posición del reproductor existente. Una nota temporal también crea un marcador en la biblioteca. Guardado y aprendido son estados diferentes. Volver a importar o actualizar materiales conserva las notas y las lecciones anteriores.

**Mis cursos** reúne los cursos guardados encima del formulario de conexión. Busca por título o plataforma y consulta cuántas lecciones has marcado como aprendidas. Los adjuntos de unidad quedan fuera de ese cálculo. Al volver desde una lección, se conservan la búsqueda y el foco del curso.

Desde cualquier sección, pulsa **Ctrl + K** y escribe el título de un curso guardado o el nombre de su plataforma. El resultado muestra el proveedor y abre la vista de estudio. Si ese curso ya estaba abierto, conserva la lección y el borrador de la nota.

![Cursos guardados y progreso de cada curso con datos de prueba](course-library.png)

Dentro de un curso, busca por unidad, título de lección o nombre del adjunto. La búsqueda admite texto con o sin tildes y agrupa las coincidencias por unidad, incluidas las que estaban cerradas. Cada material que coincide aparece con el nombre de su lección debajo. Pulsa **Intro** sobre un material para llevar el foco a su ficha en **Materiales**. Al borrar el texto se recupera la expansión anterior y queda abierta la unidad de la lección elegida.

**Seleccionar materiales encontrados** añade los resultados que todavía se pueden descargar y abre la revisión del lote. Conserva las marcas anteriores, aunque no coincidan con el filtro, y admite hasta 200 materiales en total.

![Una lección encontrada en una unidad cerrada, con datos de prueba](course-search.png)

[Dos adjuntos encontrados y foco en el material elegido, con datos de prueba](course-material-search.webp)

**Reproducir lección** abre el primer vídeo o audio disponible en el reproductor compartido. El vídeo vuelve a la lección en pausa. El audio continúa en la barra compacta mientras consultas materiales y notas, y recupera su posición aunque sea una lección corta. **Usar tiempo actual** toma la posición del archivo de la lección cuando está en el reproductor. Pulsa el tiempo de una nota para volver a ese punto.

En **Materiales**, **Abrir lectura** muestra los PDF y EPUB guardados en el lector local, desde la última página leída. Usa el botón de cerrar o **Esc** para volver al adjunto con la búsqueda y el borrador de la nota de la lección. El lector usa el componente opcional MuPDF.

Mientras nabnab está abierto, puedes cambiar de curso o de lección y volver a una nota que todavía estabas redactando. El texto y el tiempo se recuerdan para esa lección. Pulsa **Guardar nota** para conservarlos al cerrar la aplicación.

Si la lección pendiente con la posición guardada más reciente es distinta de la que tienes abierta, **Retomar lección** muestra su nombre y el punto de escucha o visionado. Al pulsar el botón se abre esa lección y se reproduce desde ese punto. Cuando ninguna posición tiene fecha, se usa el orden del temario.

Si la lección abierta está aprendida y no hay un punto guardado en otra lección pendiente, **Siguiente lección** propone la primera pendiente que aparece después en el temario. Puedes abrirla para consultar sus materiales o reproducir su grabación local desde el principio.

La prueba `NABNAB_PLAYBACK_COURSE_RESUME=1` en Windows comprueba que el curso reanuda un vídeo local tras reiniciar y propone el audio pendiente al marcar el vídeo como aprendido. Después abre una lectura pendiente con el teclado e inicia la grabación siguiente desde el principio.

![Una lección pendiente con su posición guardada, con datos de prueba](course-resume.png)

![Lección de vídeo y reproductor compacto en Windows con archivos de prueba](course-lesson-playback.png)

Para Udemy, importa una sesión desde Ajustes → Sesiones y abre el enlace de un curso al que tengas acceso. El explorador hace únicamente peticiones GET al curso, currículo y detalles de lecciones autorizados. No ejecuta el extractor de curso de yt-dlp, que puede intentar inscribir una cuenta. Solo ofrece las URL de `download_urls` que entregue Udemy; excluye DRM y materiales marcados como no descargables. El límite inicial es 100 lecciones, editable hasta 1000. Un currículo parcial se identifica en el título.

Hotmart y Kiwify tienen adaptadores separados. Elige la plataforma, conecta un token de alumno autorizado, indica el enlace y el identificador numérico del curso o producto. Hotmart necesita además el slug del club. Se consulta el árbol de módulos y lecciones de la cuenta. Los adjuntos se resuelven mediante las rutas de descarga de cada proveedor. Un enlace de reproducción o un código de vídeo no acredita descarga; el vídeo solo se ofrece si la respuesta declara que es descargable y proporciona su URL de descarga. No se descifran recursos ni se usan los endpoints de compradores/vendedores para simular acceso de alumno.

Cada plataforma conserva una conexión de alumno predeterminada. Los tokens de Hotmart y Kiwify se protegen con el almacén de secretos local existente; las cookies de Udemy usan el gestor de sesiones. La conexión se elimina por separado de los archivos. Las peticiones fijan DNS público, restringen HTTPS a una lista concreta de orígenes del proveedor y rechazan redirecciones para impedir reenviar autenticación. Las URL firmadas de materiales se guardan como referencias protegidas y se resuelven dentro del backend al preparar la cola.

Seleccionar una sección añade sus materiales disponibles a la selección. Añadir a la cola crea trabajos reales en Descargas y deposita los resultados en Biblioteca y en la colección del curso. Se omiten los materiales locales o con un trabajo activo o completado existente. Se puede volver a seleccionar lo que falló. Las carpetas de destino usan identificadores estables de curso y sección; actualizar parte del currículo no renombra archivos guardados.

**Seleccionar descargas fallidas** añade a la selección los materiales autorizados del curso cuyo último trabajo falló y que siguen pendientes de guardar. La revisión se abre agrupada por unidad y lección. Conserva lo que ya habías marcado, excluye las descargas pausadas o en curso y respeta el límite de 200 materiales por envío. Puedes quitar materiales antes de confirmar con **Añadir a la cola**.

![Descargas fallidas de dos lecciones preparadas para revisión, con datos de prueba](course-failed-downloads.webp)

**Seleccionar materiales disponibles**, en una unidad, abre la misma revisión. nabnab conserva lo que ya marcaste y completa el lote con los materiales disponibles en orden de lección, hasta 200 en total. Confirma el lote antes de preparar el siguiente.

Si el proveedor mueve una lección a otra unidad, nabnab conserva sus notas y el estado aprendido en la nueva ubicación. Una copia ya guardada sigue vinculada aunque el material deje de figurar en la ficha de esa lección.

**Actualizar materiales** conserva las marcas de los archivos que siguen disponibles con el mismo identificador, nombre y tipo. La lista de marcas retiradas muestra los materiales que cambiaron o dejaron de estar disponibles. Si vuelven a aparecer, puedes seleccionarlos de nuevo.

Tras **Añadir a la cola**, la revisión indica cuántos trabajos se crearon y cuántos se vincularon desde Descargas. **Consultar trabajos** permite abrir cada uno y volver al curso desde su ficha. Los materiales que siguen disponibles tras la confirmación quedan marcados para revisarlos de nuevo.

La ficha del material distingue la espera en cola, la descarga y la verificación. Durante la descarga muestra el porcentaje comunicado por la cola o los bytes recibidos si falta ese porcentaje.

Los adjuntos PDF/EPUB dependen de la lectura y clasificación documental de la biblioteca. El módulo de cursos no ejecuta adjuntos ni contenido HTML de lecciones. No muestra compras ni catálogos externos, y conectar una sesión no descarga todo el curso.

## Materiales de Rocketseat, Coursera, Domestika y Skillshare

Abre **Plataformas → Cursos**, elige el proveedor y pega el enlace del curso. También puedes pegar el enlace en Inicio. Abre el curso en el navegador y elige allí el perfil o la sesión autorizada. Guarda el material desde los controles que la plataforma haya habilitado. En nabnab, indica el nombre del curso y pulsa **Elegir archivos guardados** o **Elegir carpeta del curso**. También puedes arrastrar los archivos o una carpeta desde el Explorador de Windows sobre la vista del curso. Puedes revisar hasta 200 archivos compatibles por operación.

**Revisar materiales** agrupa los archivos por carpeta y muestra el tipo, el tamaño y el total seleccionado. Marca archivos individuales o una unidad completa y pulsa **Añadir al curso**. La biblioteca indexa los archivos elegidos en su ubicación actual. Si eliges una carpeta, nabnab incluye las subcarpetas y se detiene si encuentra un enlace simbólico o una unión de directorios. Si cambia el tamaño o la fecha de un archivo seleccionado durante la revisión, vuelve a elegirlo.

Para conservar el orden del curso, guarda cada unidad en una carpeta numerada y numera los nombres de las lecciones. Los archivos con el mismo nombre base en la misma carpeta aparecen juntos, por ejemplo, un vídeo y su subtítulo. Los ZIP, RAR, 7z y archivos de diseño admitidos quedan como adjuntos para consultar en su carpeta. **Añadir carpeta** y **Añadir archivos guardados** amplían el curso existente y conservan las notas, el estado aprendido y la posición asociada a los archivos ya indexados.

Si un documento, subtítulo, imagen o archivo comprimido pertenece a una lección ya importada, ábrela y usa **Materiales → Añadir adjuntos**. La revisión muestra la lección de destino y permite marcar archivos aunque tengan otro nombre o estén en otra carpeta. Al confirmar con **Añadir a la lección**, se vinculan a la lección existente. Repetir la importación conserva la asociación.

Si la lección aún no tiene una grabación, usa **Materiales → Vincular audio o vídeo** y elige un archivo que hayas guardado con autorización. La revisión muestra el destino, el nombre, el tipo y el tamaño. Confirma con **Vincular a la lección** para reproducirlo desde el mismo temario. La grabación se queda en su carpeta y la lección conserva sus notas y el estado aprendido. Si el archivo ya está en Biblioteca, nabnab conserva su posición guardada y sus marcadores.

![Revisión de una grabación local antes de vincularla a una lección, con datos de prueba](course-lesson-recording.png)

La revisión se comprobó en Edge con datos de prueba a 900 y 1180 píxeles. La prueba de Rust vincula una grabación ya indexada con otro nombre, repite la importación y comprueba que se conservan la lección y la posición de reproducción.

Si cambias de carpeta un archivo que sigue en Biblioteca, abre la lección o los recursos de la unidad y elige **Localizar archivo** junto a **Archivo ausente**. Selecciona el mismo archivo en su nueva ubicación. El vínculo, las notas y el punto de reproducción se conservan. Si recuperas un adjunto descargado, nabnab lo sigue reconociendo en el curso al volver a abrirlo.

![Localizar un audio movido desde la lección, con datos de prueba](course-moved-material.png)

| Plataforma | Vía disponible |
| --- | --- |
| Rocketseat | Pega un enlace de [formación](https://app.rocketseat.com.br/journey/discover/contents) o de [aula](https://app.rocketseat.com.br/classroom/git-e-github). Cada uno tiene su propio índice en nabnab. Abre el enlace en el navegador con tu sesión e importa únicamente archivos que se te haya autorizado a guardar. Sus [condiciones de uso](https://www.rocketseat.com.br/termos-de-uso) prohíben descargar las videoclases. |
| Coursera | Usa los controles habilitados en cada lección. La [API documentada](https://dev.coursera.com/get-started) requiere credenciales de una organización Business, Campus o Government. Las [condiciones de uso](https://www.coursera.org/about/terms) requieren autorización previa para extraer contenido automáticamente. |
| Domestika | Guarda los [recursos adicionales](https://support.domestika.org/hc/en-us/articles/360003129937-I-can-t-download-the-additional-resources) desde la web. Los [vídeos offline](https://support.domestika.org/hc/en-us/articles/360003651177-Can-I-download-the-courses) se reproducen en la app de Domestika. |
| Skillshare | Copia los enlaces a archivos de [Proyectos y recursos → Descargar recursos](https://help.skillshare.com/hc/en-us/articles/217440617-How-do-I-access-class-materials-or-additional-resources), o importa los archivos guardados. Los [vídeos offline](https://help.skillshare.com/hc/en-us/articles/205221147-How-do-I-download-videos-for-offline-viewing) se reproducen en la app de Skillshare. |

En Rocketseat, Coursera y Domestika, la sesión de alumno y la descarga se gestionan en el sitio oficial. El índice local asocia los archivos elegidos con su curso. En Skillshare, el flujo de enlaces directos que se describe abajo permite enviar adjuntos públicos a Descargas después de revisarlos. Los usuarios autorizados de Coursera Business pueden consultar el temario con su token de organización.

### Temario manual

En Rocketseat, Domestika y Skillshare puedes organizar el curso antes de añadir archivos. Indica el enlace y el nombre del curso y abre **Temario manual**. Escribe `# ` antes de cada título de unidad y pon una lección por línea. Usa títulos distintos dentro de cada unidad. **Revisar temario** muestra el orden y el total antes de guardar. La sesión y la consulta del curso se hacen en el sitio oficial.

Puedes añadir adjuntos a cada lección desde la vista de estudio. En Domestika también puedes añadir recursos a la unidad. En Skillshare puedes revisar enlaces directos y asociarlos a una lección del temario. Guardar el temario no crea trabajos en Descargas.

Abre una lección y pulsa **Editar títulos** para corregir el nombre de la lección o de su unidad. Se conservan las notas, el estado de aprendizaje, los archivos vinculados y su posición de reproducción. El formulario **Temario manual** se actualiza con los títulos guardados y permite reordenar las entradas. Cada título nuevo que añadas desde ese formulario crea una entrada y los elementos que omitas se conservan al final.

En Domestika y en un aula de Rocketseat puedes usar **Añadir enlace de lección**. Pega el enlace oficial de la lección del mismo curso y guarda. **Abrir lección en Domestika** o **Abrir lección en Rocketseat** te lleva a esa página en el navegador del sistema. nabnab guarda la ruta de la lección y descarta los parámetros y el fragmento del enlace. Puedes corregirlo o retirarlo desde **Editar títulos**. Si la plataforma pide iniciar sesión, hazlo en el navegador. [Temario de ejemplo en Domestika](https://www.domestika.org/en/courses/262-creative-drawing-techniques-for-beginners/course) · [Página de lección de Rocketseat](https://app.rocketseat.com.br/classroom/jornada-primeira-vaga-01/group/jornada-primeira-vaga-01/lesson/land-aula-01-como-comecar-na-programacao)

También puedes pegar varias lecciones con enlaces de una vez. En **Temario manual**, escribe una línea `Título | URL` por cada lección que quieras enlazar. La revisión muestra las direcciones que se guardarán y avisa si un enlace se repite o corresponde a otro curso. Si corriges el título de una lección dentro de la misma unidad, su enlace guardado permite conservar los archivos, las notas y el progreso.

![Revisión en Windows de un temario con enlaces oficiales, con datos de prueba](course-outline-links.png)

![Enlace oficial integrado en la vista de estudio con datos de prueba](course-official-lesson-link.png)

![Edición de los títulos de una unidad y una lección en Windows con datos de prueba](course-outline-titles.png)

![Revisión de un temario manual de Domestika con datos de prueba](course-manual-outline.png)

La prueba nativa de Windows guarda temarios sintéticos de los tres proveedores y comprueba que la revisión no escribe en el índice. Verifica el editor con teclado a 900 y 1180 px, el rechazo de títulos duplicados y la conservación de las notas, el estado de aprendizaje y un adjunto de Skillshare al cambiar los títulos y reordenar el temario. Usa datos locales de prueba.

![Enlace de aula de Rocketseat pegado desde Inicio, a 900 × 620 con IPC simulado](course-rocketseat-classroom.png)

La prueba de Rocketseat en Edge pega un enlace público de aula en Inicio y comprueba el formulario a 900 y 1180 px. La prueba de Rust importa dos veces el mismo archivo sintético, conserva una sola copia en el índice y distingue el aula de una formación con el mismo nombre en la URL.

### Recursos por unidad de Domestika

Guarda los archivos habilitados en **Recursos adicionales** desde tu sesión de Domestika. Abre la unidad correspondiente en el curso de nabnab y pulsa **Añadir recursos a la unidad**. Revisa el nombre de la unidad, marca los archivos y confirma con **Añadir a la unidad**. Los archivos quedan en su ubicación original y aparecen en **Recursos de la unidad**, junto a las lecciones. Puedes buscar por el nombre del archivo y volver a la lección con sus notas y su progreso. [Recursos adicionales de Domestika](https://support.domestika.org/hc/en-us/articles/360003408898-I-can-t-download-the-additional-resources-from-the-app) · [Condiciones de uso](https://www.domestika.org/es/terms)

![Selección de un ZIP para una unidad de Domestika con datos de prueba](course-domestika-unit.png)

Las pruebas usan materiales sintéticos. Rust verifica la asociación tras reabrir el índice, la importación repetida, el rechazo de unidades ajenas al destino y la conservación de notas y progreso. Edge comprueba la selección, la búsqueda y el foco a 900 y 1180 px con IPC simulado.

### Revisión de archivos guardados

![Apertura del curso e importación de adjuntos, a 1180 × 780 con IPC simulado](course-materials-form.png)

![Aviso al arrastrar archivos sobre el curso, a 900 × 620 con un evento simulado](course-materials-drop.png)

![Revisión de archivos de una unidad, a 900 × 620 con IPC simulado](course-materials-review.png)

![Estudio de materiales importados, a 900 × 620 con IPC simulado](course-materials-study.png)

![Revisión de adjuntos para una lección existente, a 900 × 620 con IPC simulado](course-lesson-attachments.png)

`tests/native-course-materials.browser.mjs` abre un perfil aislado de Windows y comprueba que el comando de revisión rechaza un archivo local cuando no hay un arrastre nativo que lo autorice. La biblioteca y los cursos quedan vacíos y el perfil temporal se elimina al terminar. Ejecuta `node tests/native-course-materials.browser.mjs` con Vite en el puerto 1420 y el ejecutable de depuración actualizado. El recorrido de arrastre entre ventanas sigue pendiente de comprobar con el Explorador.

La prueba de Edge simula cancelar el selector y recuperar el audio de una lección a 900 y 1180 px. Comprueba el foco, la nota y la posición guardada. Las pruebas Rust mueven archivos reales de prueba, reabren el índice y comprueban que el adjunto recuperado no se vuelve a añadir a Descargas.

### Temario de Coursera Business

1. En **Plataformas → Cursos**, selecciona **Coursera**, pega el enlace del curso e indica su nombre.
2. Abre **Temario de Coursera Business**. Introduce los identificadores de organización, programa y curso. Usa un token de acceso emitido para una aplicación autorizada de Business, Campus o Government. [Cómo obtener un token en Coursera](https://dev.coursera.com/get-started)
3. Pulsa **Consultar temario**. nabnab guarda módulos, lecciones y materiales en el orden de la API. Si la respuesta incluye un enlace de continuación con un desplazamiento numérico hacia delante, la consulta sigue ese enlace dentro del mismo curso. El token se envía a `api.coursera.com` durante la consulta y se borra del formulario. [API de materiales del curso](https://dev.coursera.com/docs/coursera-for-business-api-product/1/routes/api%2Fbusinesses.v1%2F%7BorgId%7D%2Fprograms%2F%7BprogramId%7D%2FcourseMaterials%2F%7BcourseId%7D/get)
4. Usa **Abrir curso en el navegador** para consultar las lecturas, vídeos y actividades con tu sesión de alumno. Guarda los archivos que el sitio permita descargar y vincúlalos a su lección con **Añadir adjuntos**. Actualizar el temario conserva las notas, el estado aprendido y los adjuntos locales de las lecciones que ya están guardadas.

Cada consulta admite hasta ocho páginas y 60 segundos. Si Coursera anuncia más páginas y se alcanza el límite, no hay un enlace de continuación válido o una página repite los resultados, el panel muestra **Consulta parcial** junto al número de páginas consultadas. Una actualización parcial conserva las fichas de materiales guardadas que faltan en la respuesta, incluso si la lección sí aparece. Un error de red o de autorización deja el temario guardado en su estado anterior. Los enlaces de acceso a lecciones pueden inscribir al alumno. nabnab guarda el tipo y el nombre de cada material y abre el enlace general del curso.

Las pruebas de Rust usan respuestas sintéticas y cubren la unión de páginas con elementos repetidos, el orden y la persistencia. La prueba de Edge revisa el estado a 900 y 1180 px, el regreso desde la lista de cursos y el reintento tras un token caducado simulado. La consulta con un token real de organización queda pendiente.

![Temario parcial y número de páginas consultadas con datos de prueba](course-coursera-pagination.png)

![Lección con los tipos de material del temario de Coursera Business, con datos de prueba](course-coursera-business.png)

### Adjuntos de Skillshare

Abre el curso en Skillshare con tu sesión. En **Proyectos y recursos → Descargar recursos**, copia el enlace directo de cada archivo que el docente haya habilitado para descargar. En nabnab, abre **Descargar adjuntos de Skillshare**, pega un enlace por línea y pulsa **Revisar enlaces**. Puedes revisar hasta 30 enlaces por operación. La lista distingue los enlaces compatibles, duplicados e incompatibles. Marca los que quieras guardar y confirma con **Añadir al curso** o **Añadir a la lección**. Ya en el curso, selecciona los archivos que quieras descargar y pulsa **Añadir a la cola**. Los trabajos guardan los archivos en la carpeta de Descargas configurada y los asocian al curso. [Descargas autorizadas en las condiciones de Skillshare](https://learn.skillshare.com/en/terms)

![Revisión de enlaces compatibles, duplicados e incompatibles con datos de prueba](course-skillshare-link-review.png)

Si ya importaste las lecciones del curso, usa **Guardar en** para elegir una de ellas. Tras confirmar la selección, los adjuntos aparecen en **Materiales** junto al contenido y las notas de esa lección. **Recursos generales del curso** guarda los enlaces en la sección común. Si un adjunto ya está asociado a otro destino, nabnab indica dónde se encuentra.

![Destino de un adjunto de Skillshare antes de enviarlo a la cola](course-skillshare-lesson.png)

La cola acepta documentos, imágenes y archivos comprimidos desde el CDN oficial `static.skillshare.com`, con un límite de 104 MiB por archivo. Los adjuntos conservan su nombre y se ordenan como se pegaron. Volver a revisar el mismo adjunto conserva su estado y sus notas. Para un recurso que solo se pueda guardar en el navegador, usa **Elegir archivos guardados**. El flujo de enlaces revisa los adjuntos elegidos y deja el currículo y las videolecciones en Skillshare.

Desde **Materiales**, usa **Reanudar** o **Reintentar** para recuperar el trabajo del adjunto sin salir de la lección. **Ver en Descargas** abre el detalle del trabajo, incluido el motivo del error. **Volver al material** recupera la lección y devuelve el foco a su adjunto.

Antes de pulsar **Añadir a la cola**, abre **Revisar selección** para ver todos los archivos marcados, agrupados por unidad y lección. Puedes quitar un archivo desde esa lista y enviar hasta 200 materiales en una operación.

![Selección de dos archivos de lecciones distintas con datos de prueba](course-queue-selection.webp)

![Detalle de una descarga de curso fallida con datos de prueba](course-attachment-download.png)

Las pruebas usan enlaces y archivos sintéticos. Rust comprueba la selección persistente y la conservación de notas, y la interfaz en Edge comprueba la revisión y el envío selectivo a la cola a 900 y 1180 px. Queda por verificar la transferencia contra el CDN de Skillshare desde una clase autorizada.

![Selección de adjuntos de Skillshare con datos de prueba](course-skillshare-resources.png)

## Referencias y límites

Se consultaron las interfaces de [cursos de Omniget](https://github.com/OpenSelena/omniget/tree/main/src-tauri/plugins/courses/src/platforms), bajo [GPL-3.0](https://github.com/OpenSelena/omniget/blob/main/LICENSE), y el [extractor oficial de Udemy de yt-dlp](https://github.com/yt-dlp/yt-dlp/blob/master/yt_dlp/extractor/udemy.py). No se copiaron código, recursos ni credenciales. Las rutas de alumno observadas en Hotmart y Kiwify requieren comprobación con cuentas autorizadas y pueden cambiar. La [API pública documentada de Kiwify](https://docs.kiwify.com.br/api-reference/general) es una API de negocio y no sustituye la sesión de alumno.

No hubo cuentas autorizadas de prueba ni descargas personales. Los fixtures verifican el árbol real de respuesta, el orden y los identificadores, la selección de descargas explícitas frente a streams y DRM, la conservación de notas y las carpetas locales. Queda pendiente comprobar en vivo la sesión, paginación y descarga de materiales de cada proveedor. Los errores de acceso o cambios de API se muestran y no se convierten en cursos ficticios.

La prueba nativa `tests/native-playback.browser.mjs` usa archivos sintéticos. Comprueba que una lección sustituye a la música en la misma sesión, que su nota temporal se guarda en el vídeo aunque la lista empiece con un documento y que una lección corta de audio conserva la posición al reiniciar la aplicación.
