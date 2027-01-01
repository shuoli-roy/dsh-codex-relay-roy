# DSH-Codex Relay — 0.4.0

Autor: shuoli-roy · Repositorio: https://github.com/shuoli-roy/dsh-codex-relay · Licencia: MIT

DSH-Codex Relay ejecuta la CLI nativa de Linux Codex en WSL desde DeepSeek Harness. El complemento se llama **DSH-Codex Relay**; en Agent presets el preset aparece como **DSH-Codex relay** (r minúscula). Es un complemento mantenido de forma independiente, no un componente oficial de DSH ni de OpenAI.

## Instalación

1. Abre **Plugins → Add plugin** en la barra lateral izquierda.
2. Recomendado: añade la dirección Git fijada a un commit completo de 40 caracteres:
   `git+https://github.com/shuoli-roy/dsh-codex-relay.git#<commit completo de 40 caracteres>`
   Cada página de versión del repositorio incluye la dirección con el SHA completo real.
3. También puedes descargar el `.tgz` desde **Releases** e instalarlo por la misma entrada. Las copias de Git permiten actualizar con un clic desde la página del complemento; las copias `.tgz` y de Release deben actualizarse manualmente.

Antes de quitar el paquete antiguo `dsh-codex-relay-roy` (0.3.0-roy.40), termina los turnos y trabajos de mantenimiento activos y haz una copia de seguridad de tu perfil de DSH. No habilites a la vez el paquete antiguo y el nuevo: ambos registran el host de Relay y el preset `relay-codex`. La actualización no elimina los archivos de cuenta ni el historial de sesiones existentes. Las sobrescrituras del perfil que citen el antiguo nombre de paquete o de módulo pueden necesitar corrección para los nuevos nombres de fila y módulo; revísalas y haz antes una copia del perfil. Esto no es una migración de configuración con un clic garantizada.

## Ajustes y funciones

Abre **Plugins → DSH-Codex Relay** en la barra lateral. La pestaña **Settings** de la página del complemento contiene **Account**, **Models**, **Network**, **Connection** y **Session import**, seguidas del panel **Plugin updates** y la sección **Advanced Debug**. La acción **Configure** de la fila `relay-codex-host` abre la misma página de Relay. La antigua entrada Settings → ajustes de complementos ya no se utiliza.

Gestiona perfiles de cuenta de Codex aislados e inicia sesión; obtén los modelos de la CLI nativa y elige modelo, esfuerzo y nivel de servicio; revisa y guarda explícitamente los ajustes de proxy admitidos; comprueba el entorno de ejecución Linux y mantén la CLI; y escanea un espacio de trabajo, revisa e importa explícitamente hilos de Codex. Abrir los ajustes o Session import no escanea ni importa nada por sí solo.

Relay también incluye el banco de trabajo (tareas, revisión de archivos, Undo protegido y actividad), entregas de imágenes y documentos, y tarjetas nativas de preguntas. Las imágenes usan el almacén de adjuntos y la galería de DSH. Algunos controles heredados aún dependen de detalles internos de la UI del host, por lo que esta versión no afirma haber eliminado todos los riesgos de interfaz entre versiones.

Para una sesión nueva, elige el preset de agente **DSH-Codex relay**. El nombre del complemento sigue siendo **DSH-Codex Relay**. Las estadísticas pueden mostrar el preset como `Dsh-Codex Relay (relay-codex)`.

## Actualizaciones

La página del complemento lee las etiquetas de GitHub de este repositorio y muestra la versión actual y la última versión publicada. Usa **Volver a comprobar** para actualizar la comprobación. Si existe una versión más reciente y DSH indica que esta copia procede del repositorio Git esperado, aparece **Actualizar a vX**. El gestor de complementos nativo de DSH desactiva brevemente el complemento, quita la copia anterior, instala la especificación Git fijada al commit y restaura la versión anterior si falla la instalación. En algunos casos hay que reiniciar DSH; sigue el aviso de reinicio de la página y espera a que termine el trabajo activo.

Los resultados de la comprobación se guardan en caché durante aproximadamente una hora. Los fallos de red o por límite de la API de GitHub muestran un mensaje y mantienen disponibles las descargas de Releases; una comprobación fallida no demuestra que la versión instalada esté al día. En las copias `.tgz` y de Release, la página explica que la actualización es manual: descarga el nuevo archivo desde **Releases** y sustituye el paquete mediante el gestor de complementos de DSH. No edites el perfil a mano ni elimines módulos instalados.

## Preguntas, respuestas asíncronas y facturación

- Cerrar u omitir una tarjeta de pregunta nunca concede permisos. Las solicitudes RPC sensibles y los desafíos de secreto o autorización no deben introducirse en la tarjeta general de preguntas; las peticiones de permiso de ámbito de sesión siguen usando el servicio de aprobación de DSH.
- Una pregunta síncrona de Codex espera su respuesta RPC correspondiente. Una tarjeta asíncrona puede responderse mientras continúa el trabajo nativo. Si el turno ya ha terminado, las respuestas enviadas se combinan en un seguimiento normal de DSH cuando se resuelven las tarjetas, lo que puede iniciar un nuevo turno facturable. Los envíos agotados o no confirmados no se reintentan automáticamente; comprueba la sesión antes de reenviar.
- Una tarjeta asíncrona activa caduca 15 minutos después de completarse, en un turno nuevo, al cambiar la vinculación, la cuenta o la conexión, al cancelar o al desmontarse. Reabrir el historial nunca reenvía una respuesta.

## Seguridad y notas de cuenta

- Usa solo un entorno WSL, una CLI de Linux Codex y software local de confianza. Las comprobaciones de diseño del paquete no son una atestación criptográfica.
- El perfil opcional de OpenAI API se factura de forma independiente a una suscripción de ChatGPT y no muestra cuota ni saldo de ChatGPT. Introduce la clave solo en el campo enmascarado de Account. La CLI oficial seleccionada la guarda en texto plano en el `auth.json` del perfil privado dedicado; Relay no mantiene un segundo almacén de credenciales. Nunca uses un `CODEX_HOME` predeterminado o compartido para este perfil.
- **Show full key** es una acción explícita y separada del propietario para el perfil de API dedicado. Se borra al ocultar, perder el foco, cambiar de pestaña, cerrar los ajustes, cambiar de perfil o a los 30 segundos. Evita compartir pantalla mientras esté visible y no pegues claves en el chat ni en registros.
- Cambiar de cuenta o de modo, refrescar el estado, obtener modelos o deshabilitar Relay no cierra la sesión ni elimina archivos de cuenta o historial. Instalar Relay no inicia sesión, no cambia el modelo predeterminado ni actualiza la CLI. El mantenimiento de la CLI exige confirmación aparte y un entorno inactivo; las instalaciones no admitidas o personalizadas requieren actualización manual.
- Una respuesta asíncrona enviada después de completar el turno puede facturarse como un turno nuevo. No introduzcas secretos en ninguna respuesta.

## Atribución

Upstream: relay-dsh-plugin-codex v0.2.4 de yangbobo2021 y Relay contributors (MIT, Copyright (c) 2026 yangbobo2021 and Relay contributors); base dsh-codex-native-wsl 0.3.0-wsl.2 proporcionada por el usuario. La interacción de ajustes de red y la clasificación de sondas se inspiran en DSH-Codex Connect (Frank Song, Apache-2.0); la clasificación del estado de actualización y la comparación de versiones se adaptaron de DS Harness Remote 0.7.0 (MIT, Copyright (c) liguobao). Se conservan la licencia MIT, NOTICE, PROVENANCE, docs/licenses y los avisos de origen de componentes. Autor: shuoli-roy.
