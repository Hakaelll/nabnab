# Separar pistas

En **Herramientas → Audio y voz → Separar pistas**, elige un audio o vídeo de Biblioteca. Si la duración está disponible, arrastra el control de la línea de tiempo o muévelo con las flechas para elegir el inicio. La banda clara y sus tiempos indican el tramo que se va a analizar, de hasta ocho segundos. **Inicio (segundos)** permite ajustarlo con precisión y también funciona si falta la duración. Si cambias el inicio, vuelve a generar la muestra.

La interfaz de separación se carga al abrir la herramienta. El bloque principal de JavaScript y CSS pasó de 1.119.050 bytes a 1.096.254 bytes. El frontend completo aumentó 744 bytes al separar el módulo.

**Elegir audio o vídeo** muestra miniaturas de vídeo, portadas disponibles y datos de cada archivo. Puedes buscar por nombre. Al elegir un archivo, su vista previa permanece junto a los controles de entrada.

![Selección de un tramo de ocho segundos en un audio de prueba](stems-sample-window.png)

Puedes reproducir la muestra, buscar una posición y cambiar entre Original, Voz e Instrumental sobre el mismo reloj de reproducción. Al cambiar de pista mientras suena, los niveles se cruzan brevemente para suavizar el corte. [Transiciones de ganancia en Web Audio](https://developer.mozilla.org/en-US/docs/Web/API/AudioParam/setTargetAtTime)

Activa **Repetir muestra** para escuchar el mismo tramo en bucle al comparar las pistas. Las tres vuelven al inicio en el mismo punto. Al desactivar el bucle, la pista sigue sonando desde la posición actual hasta el final de la muestra.

Las tres formas de onda usan la misma escala y comparten un cursor. Puedes ver dónde aparece señal en cada pista y pulsar su fila para escucharla desde el mismo punto. La barra inferior permite buscar con el ratón o las flechas del teclado.

Al reproducir la muestra, nabnab pausa la pista que sonaba en Biblioteca. Si la reanudas desde el reproductor, la muestra queda en pausa en el mismo punto.

![Comparación de las tres formas de onda con audio sintético](stems-waveforms.png)

La separación es una estimación. Puede dejar restos de voz en el instrumental o introducir artefactos. El modelo disponible entrega dos pistas. La exportación genera dos FLAC de 44,1 kHz en una subcarpeta del destino y conserva el original. En Biblioteca ambas pistas se vinculan al original y comparten un conjunto y una colección. Las entradas mono conservan un canal, las estéreo conservan dos y las multicanal se mezclan a estéreo.

## Pistas completas

Al pulsar **Exportar pistas**, el formulario muestra el estado y la carpeta de ese trabajo. **Ver en Descargas** abre su ficha. La muestra sigue disponible en el mismo punto aunque el trabajo se ponga en cola y se liberen los archivos temporales. Para iniciar otra exportación, genera una nueva muestra. Si falla, el formulario muestra el motivo junto al acceso a Descargas.

![Separación pendiente y acceso a Descargas con datos de prueba](stems-job-status.webp)

Selecciona el archivo original en **Separar pistas** para ver su exportación disponible más reciente. Si quedan pistas de varias exportaciones en Biblioteca, usa **Exportación** para elegir por fecha y destino. Al cambiar de exportación, la comparación conserva la posición y el estado de pausa y busca la misma pista en el nuevo conjunto. Puedes alternar entre Original, Voz e Instrumental y usar la barra inferior para pausar o buscar. Las pistas exportadas siguen disponibles aunque desinstales el modelo.

Si mueves un FLAC, usa **Localizar archivo movido** en Biblioteca. La pista conserva su exportación y vuelve a aparecer en **Pistas completas**. La comparación también funciona si el trabajo ya no figura en Descargas.

Si ya tenías una cola de reproducción, **Volver a mi cola** recupera la pista que escuchabas, su posición y el estado de pausa. Salir de la herramienta también recupera la cola. Si entraste con el reproductor vacío, **Terminar comparación** detiene la escucha.

**Enviar las dos pistas** abre la revisión de KDE Connect con los dos FLAC. Si solo queda uno en Biblioteca, puedes enviar la pista disponible. Revisa la selección y elige el dispositivo antes de confirmar.

## Instalación

**Ajustes → Componentes** muestra la procedencia, las licencias y los tamaños antes de instalar. El componente requiere Windows x64, CPU y el runtime de Microsoft Visual C++. Descarga 39,2 MiB y ocupa 53,8 MiB instalado. Los dos paquetes y los cinco archivos instalados tienen tamaños y SHA-256 fijados en el código. Nabnab elimina los paquetes tras extraer los archivos necesarios y permite desinstalar el componente desde Ajustes.

El paquete usa Spleeter de Deezer en FP16, convertido para sherpa-onnx 2.0.1. La inferencia se ejecuta en un proceso de nabnab con un hilo configurado para el modelo. Utiliza el FFmpeg de la aplicación para decodificar, conservar la alineación a nivel de muestra, limitar picos y comprimir los FLAC. Funciona sin conexión después de instalarlo. [Conversión y modelo](https://k2-fsa.github.io/sherpa/onnx/source-separation/models.html) · [Paquete del motor](https://github.com/k2-fsa/sherpa-onnx/releases/tag/v2.0.1) · [Artículo de Spleeter y licencia del modelo](https://github.com/deezer/spleeter/blob/master/paper.md)

La cola comparte el límite de procesamiento con ampliación y transcripción. Cancelar la muestra o la tarea detiene su proceso. Si cancelas mientras la muestra se está cargando en el reproductor, nabnab descarta el resultado y libera sus archivos temporales. Los fragmentos de inferencia solapados acotan la memoria y los archivos intermedios se eliminan al terminar. Si cierras nabnab por la fuerza, el siguiente inicio retira los temporales que quedaron en la carpeta privada de previsualizaciones. Las pistas exportadas siguen disponibles en Biblioteca. El límite de 30 minutos por archivo acota el espacio temporal.

Para detener una exportación activa, pulsa **Cancelar exportación** en Herramientas, junto al estado del trabajo. Si ya preparaste otra muestra, sigue disponible para escucharla o volver a exportar. **Ver en Descargas** abre el detalle de la tarea.

Al recuperar una separación interrumpida, nabnab elimina los temporales de inferencia que quedaron dentro de su carpeta de trabajo. Conserva las salidas y los datos que permiten recuperar una publicación. Puedes reintentar la separación desde Descargas.

## Verificación

En Edge se comprobó el arrastre, el ajuste por teclado y la entrada numérica a 900 y 1180 px con audio sintético. Cambiar el tramo retiró la comparación anterior y deshabilitó la exportación hasta generar otra muestra. En WebView2 se verificó la línea de tiempo con un vídeo local y la comparación de dos FLAC ya exportados.

El recorrido nativo de Windows verificó la instalación desde Ajustes, el cambio de pista durante la reproducción y la vista a 1180 y 900 px. Una mezcla mono sintética de 927 423 muestras conservó el canal y la duración en los dos FLAC. Sus picos quedaron por debajo del máximo PCM y el hash del original se mantuvo. Una muestra estéreo conservó dos canales. Cancelar una segunda tarea en curso eliminó sus archivos temporales.

[Muestra en Herramientas](stems-preview.png)

La prueba de resultados en WebView2 reproduce un MP4 y dos FLAC sintéticos de 21 segundos, cambia de pista en reproducción y en pausa, y verifica los dos archivos que recibe el simulador de KDE Connect después de confirmar.

La misma prueba prepara dos canciones y verifica que la comparación conserva su orden en disco. Comprueba la recuperación de la primera canción en el segundo 7, en pausa con el botón y en reproducción al salir de Herramientas. También comprueba que se puede avanzar a la segunda canción y terminar una comparación iniciada con la cola vacía. El panel se revisó a 900 y 1180 px.

[Pistas completas en Herramientas](stems-results.png)
