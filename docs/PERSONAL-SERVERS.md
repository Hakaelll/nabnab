# Servidores personales

Abre **Plataformas → Archivos y documentos → Servidores personales**. Las conexiones también se pueden gestionar en **Ajustes → Conexiones**.

- **Nextcloud / WebDAV.** Indica la URL HTTPS de la carpeta autorizada, el usuario y una contraseña de aplicación. En Nextcloud, copia la URL WebDAV desde los ajustes de Archivos. Por defecto se usan los certificados de confianza de Windows. Para un servidor con una CA privada, abre **Certificado de confianza** y pega el certificado público PEM proporcionado por el administrador. Se usa solo para esa conexión y se verifica también el nombre del servidor. Si cambia el certificado de confianza, verifica el nuevo, desconecta la conexión anterior y vuelve a guardarla. Las credenciales se guardan con DPAPI.
- **SFTP.** Indica host, puerto, usuario y raíz absoluta. Elige una clave privada local que funcione sin interacción con el cliente OpenSSH de Windows. Compara la huella SHA-256 mostrada con la que te haya dado el administrador antes de guardarla. Un cambio de clave detiene la conexión. Verificar y sustituir la identidad del servidor exige retirar primero la conexión anterior.
- **Carpeta de red / NAS.** Elige una carpeta con el selector nativo. Admite carpetas montadas y rutas UNC ya accesibles con la sesión de Windows. Una unidad de red se guarda como su ruta UNC para conservar la identidad de la ubicación aunque cambie la letra asignada.

Abre la conexión, navega por carpetas y marca archivos. **Indexar referencia** guarda los metadatos en **Biblioteca → Referencias**. Una referencia depende del servidor y no contiene una copia. **Copiar a mi biblioteca** muestra el destino y envía la selección a Descargas. Las referencias guardadas también ofrecen **Obtener copia local**.

En **Ruta remota**, elige una carpeta anterior o **Raíz autorizada** para volver directamente. Al volver, el foco queda en la subcarpeta de la que venías si sigue disponible. La selección y las referencias guardadas muestran la carpeta remota y el destino local junto a la acción de copiar.

Durante la sesión, nabnab recuerda las marcas de hasta 12 carpetas que has dejado. Al volver a una carpeta, recupera los archivos que siguen disponibles con los mismos metadatos. Los modificados aparecen en **La selección cambió**. Cada operación de copia o indexado usa la selección de la carpeta abierta.

En **Referencias**, busca por nombre de archivo, carpeta o servidor. Combina la búsqueda con **Con copia local** o **Solo referencia remota**. Al seleccionar una referencia con copia, su panel muestra la ruta del archivo guardado. **Abrir copia local** abre los formatos compatibles en la aplicación predeterminada de Windows. **Mostrar carpeta de la copia** localiza cualquier copia en el Explorador. Ambas acciones funcionan con el servidor desconectado. Si falta el archivo local o la copia corresponde a otra versión, la referencia aparece en **Solo referencia remota**.

**Ver en Biblioteca** abre los detalles de la copia guardada dentro de nabnab. Desde allí puedes organizarla o enviarla a una herramienta. **Volver a la referencia** recupera los filtros, la selección y el foco.

Si abriste la copia directamente desde Biblioteca, pulsa **Buscar referencia de origen**. Si existe una referencia guardada para esa versión, se abre con el foco en su fila. Si la referencia se actualizó a otra versión o se retiró, la copia sigue abierta en Biblioteca.

Al pedir una copia, la ficha conserva la referencia abierta y muestra el estado y el destino del trabajo. Mientras esa versión esté en cola, en curso o en pausa, **Ver en Descargas** abre el trabajo existente para gestionarlo. Si falla, la ficha conserva el acceso a su diagnóstico.

![Filtro de disponibilidad y acceso directo a la copia local, con datos de prueba](personal-server-open-copy.webp)

**Buscar en esta carpeta** filtra por nombre, también si escribes sin tildes. El filtro usa el listado que ya está cargado y conserva las marcas de los archivos que oculta. Pulsa **Solo seleccionados** para revisar esas marcas, el tamaño total y el destino antes de copiar. Pulsa el botón otra vez para recuperar la búsqueda.

**Marcar archivos visibles** añade los resultados del filtro hasta el límite de 200 archivos y abre **Solo seleccionados**. Las subcarpetas quedan fuera del lote y cualquier marca anterior se conserva.

![Ruta navegable, carpeta remota y destino local en una selección de prueba a 900 píxeles](personal-server-selected.png)

Si pulsas **Actualizar** en la carpeta, se conservan las marcas cuyos metadatos visibles coinciden con el listado anterior, aunque cambie el orden. Los archivos modificados o ausentes quedan fuera de la selección. Vuelve a marcar un archivo modificado para elegir la versión actual. Si falla la consulta, **Carpeta no disponible** aparece junto a la ruta y muestra cuántas marcas quedan pendientes de verificar. Pulsa **Volver a intentar** para consultar esa carpeta de nuevo. Al copiar o indexar, nabnab comprueba que los metadatos seleccionados corresponden al último listado.

Si falla la copia o el guardado desde esa selección, **Revisar selección** vuelve a consultar la carpeta. Conserva los archivos que siguen coincidiendo y deja los demás en **La selección cambió**. Después puedes confirmar otra vez la copia o el guardado.

![Acción Revisar selección junto al error de una copia de prueba](personal-server-selection-retry.webp)

![Carpeta inaccesible con tres marcas pendientes de comprobar y el foco en Volver a intentar](personal-server-offline.png)

![Selección de servidor después de actualizar una carpeta con un archivo modificado y otro ausente](personal-server-refresh.png)

Desde una referencia, **Revisar en servidor** abre su carpeta y compara los metadatos guardados con los actuales. Si cambia el identificador de versión, el panel lo señala aunque tamaño y fecha coincidan. **Actualizar referencia** guarda los metadatos revisados. **Copiar a mi biblioteca** solicita una copia de la versión seleccionada. Si el archivo desaparece o la carpeta está inaccesible, la referencia sigue disponible para revisarla más tarde.

Al volver a **Referencias**, la fila conserva el resultado de la última revisión durante la sesión. Si la carpeta estaba inaccesible, faltaba el archivo o había cambiado la versión, vuelve a comprobar la referencia antes de pedir una copia. Puedes abrir la carpeta de una copia que ya tienes en Biblioteca.

Cuando una copia falla porque cambió el archivo, pulsa **Revisar versión** en Descargas. El panel compara la versión solicitada con la actual y muestra el destino local. **Copiar versión actual** crea un trabajo nuevo para ese archivo. La confirmación muestra la carpeta asignada y **Ver nueva copia en Descargas** abre los detalles del nuevo trabajo. **Volver a Descargas** devuelve el foco al trabajo anterior. Si la conexión se ha retirado, el panel lo indica.

Si la carpeta cambia después de la comparación, **Volver a revisar** consulta la versión disponible y habilita de nuevo la opción de copiar. La revisión no crea ningún trabajo hasta que confirmas la copia.

Las copias verifican los metadatos seleccionados y comprueban el recurso al finalizar. En WebDAV, **Pausar** está disponible cuando el servidor informa un ETag fuerte y un tamaño conocido. Descargas muestra los bytes guardados y ofrece **Reanudar** o **Descartar parcial**. Al reanudar tras una pausa o un corte, nabnab vuelve a comprobar la versión y solicita los bytes pendientes. Si el servidor devuelve el mismo archivo completo, la copia vuelve a empezar. [Rangos HTTP y combinación de fragmentos](https://www.rfc-editor.org/rfc/rfc9110.html#name-combining-parts)

En una carpeta montada puedes **Pausar** la copia desde Descargas. Si se interrumpe después de guardar datos, vuelve a conectar la carpeta en Windows y pulsa **Reanudar**. La aplicación comprueba el volumen, la identidad del archivo, el tamaño y las marcas de escritura y cambio antes de saltar a los bytes pendientes y al terminar. **Descartar parcial** elimina los datos guardados por el trabajo. Si cambia la versión, nabnab descarta el parcial y pide elegir el archivo de nuevo. [Identidad del archivo en Windows](https://learn.microsoft.com/en-us/windows/win32/api/winbase/ns-winbase-file_id_info) · [Marcas del archivo abierto](https://learn.microsoft.com/en-us/windows/win32/api/winbase/ns-winbase-file_basic_info)

Para copiar desde WebDAV se exige un ETag fuerte o un tamaño y una fecha de modificación comprobables. En SFTP, Descargas muestra los bytes copiados y el total. SFTP v3 comprueba tamaño y fecha de modificación en el archivo abierto y en la ruta e inicia una copia nueva al reintentar. La precisión de la fecha depende del servidor. Un archivo con metadatos insuficientes se puede indexar como referencia.

La exploración consulta una carpeta a la vez y tiene límites de profundidad y tamaño. Las conexiones se limitan a lectura. Desconectar conserva las referencias y copias existentes. El índice de referencias se consulta en la interfaz local.

[WebDAV de Nextcloud](https://docs.nextcloud.com/server/stable/developer_manual/client_apis/WebDAV/basic.html) · [Certificados de confianza en reqwest 0.13.5](https://docs.rs/reqwest/0.13.5/reqwest/struct.ClientBuilder.html#method.tls_certs_only) · [OpenSSH](https://www.openssh.com/manual.html) · [Rutas UNC en Windows](https://learn.microsoft.com/dotnet/standard/io/file-path-formats)

![Configuración WebDAV y certificado opcional en una ventana compacta con datos de prueba](personal-server-webdav.png)

La prueba nativa en Windows guardó dos versiones de un archivo en una carpeta montada sintética y dos versiones a través de un servidor WebDAV HTTPS local. En ambos casos rechazó la referencia antigua aunque coincidían tamaño y fecha, y conservó las dos copias tras actualizar la referencia. En WebDAV también comprobó el certificado y el nombre antes de enviar credenciales, el rechazo de rutas fuera de la raíz y el bloqueo de redirecciones. Queda por verificar una transferencia con una instancia Nextcloud o un NAS en red.

El ensayo SFTP conecta OpenSSH de Windows a un servidor local de prueba con claves efímeras. Verifica la confirmación de la huella, la exclusión de enlaces, el rechazo de rutas fuera de la raíz y la distinción entre indexar y copiar. Interrumpe una copia tras el primer bloque, comprueba que se retira el parcial y que el reintento parte del byte cero, y compara el archivo final byte a byte. La transferencia muestra el progreso real en Descargas. El ensayo también rechaza un archivo modificado y bloquea un cambio de clave antes de autenticar. El selector de archivos recibe la ruta sintética de prueba. [Servidor de prueba ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0)

La suite nativa actual comprueba la identidad de archivo y la recuperación de una copia interrumpida al reabrir la cola. Ejecuta `cargo test --manifest-path src-tauri/Cargo.toml`. Con Vite en el puerto 1420, la prueba de Edge `tests/social-routing.browser.mjs` comprueba las acciones de la fila de Descargas con respuestas simuladas.

La prueba también cortó una copia HTTPS después de 96.000 bytes. Verificó el rango de reanudación, el resultado byte a byte, el reinicio ante una respuesta completa y el descarte de rangos o versiones incompatibles.

La prueba de pausa manual usa el teclado en Descargas y comprueba que el foco pasa a **Reanudar**. Comprueba los bytes guardados a 900 y 1180 píxeles, que cancelar una copia en curso retira el parcial y que un cambio de versión durante la pausa impide reutilizarlo.

Si nabnab se cierra durante una copia reanudable, al volver a abrirlo la fila queda en **En pausa**. El contador usa el tamaño que tiene el archivo temporal del trabajo en disco. **Reanudar** vuelve a comprobar la versión antes de pedir los bytes pendientes. **Descartar parcial** permite liberar ese espacio desde Descargas.

Al reabrir la aplicación tras un error de copia, Descargas comprueba de nuevo los bytes del temporal. Si ya no puede localizar un parcial reanudable, ofrece **Reintentar**.

Si la copia necesita volver a descargar el archivo completo, por ejemplo en SFTP o en WebDAV con un ETag débil, el arranque retira el temporal de transferencia del trabajo. **Sin parcial reanudable** y **Reintentar** identifican este caso en Descargas. La prueba nativa interrumpe una copia WebDAV con un ETag débil, comprueba que el temporal desaparece y verifica que el reintento pide el archivo completo.

![Copia WebDAV sin parcial reanudable tras volver a abrir nabnab](personal-server-retry.png)

![Copia WebDAV recuperada tras un cierre inesperado en Windows](personal-server-recovered.png)

![Copia WebDAV en pausa con los bytes guardados y las acciones para reanudar o descartar](personal-server-paused.png)

![Copia WebDAV interrumpida y acciones de recuperación en Windows, con datos de prueba](personal-server-resume.png)

La prueba de la copia montada pausa el lector de Windows tras 65.536 bytes. Comprueba que una carpeta desconectada conserva esos bytes, que la copia continúa desde ese punto y que un reemplazo con el mismo tamaño y fecha invalida el parcial. La prueba de escritorio introduce un parcial de tamaño conocido en el trabajo y verifica el aviso, las acciones y el archivo publicado al volver a conectar la carpeta de prueba.

La prueba de Edge simula una carpeta desconectada y luego cambia, elimina y reordena sus archivos. Verifica las marcas y los avisos a 900 y 1180 px. En Windows, después de cargar un listado nuevo, los comandos de copia e indexación rechazan la selección antigua sin crear trabajos ni modificar la referencia guardada.

Edge también comprueba que escribir y cambiar de vista mantiene el foco y usa el mismo listado. En WebView2, una carpeta montada de prueba contiene dos archivos. El ensayo busca por nombre, revisa la selección, guarda una referencia y verifica los bytes del único archivo copiado.

![Copia de una carpeta montada interrumpida con 64 KB guardados, en Descargas](personal-server-mounted-resume.png)

![Selección de un archivo remoto y destino de una copia, con datos de prueba](personal-server-selection.png)

![Revisión de una versión distinta en la aplicación nativa de Windows](personal-server-review.png)

![Comparación de una versión y confirmación de la copia, con la ruta local oculta en la captura](personal-server-copy-review.png)
