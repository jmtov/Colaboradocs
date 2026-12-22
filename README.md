# Colaboradocs

Un espacio de trabajo para que un equipo **revise documentos y presentaciones** antes de darlos por buenos. Acceso con PIN, comentarios por bloque con respuestas, OK por bloque y tareas con fecha. Un solo Worker de Cloudflare (API + D1) sirve la página. Pensado para borradores internos que un grupo revisa desde el celular.

## Qué incluye

| Área | Qué hace | Ruta |
|---|---|---|
| **Documentos** | Texto con secciones que el equipo revisa: comentarios e hilos por bloque, OK por bloque, glosario, fuentes. Se suben (Word, Markdown, JSON) o se editan en la web, con **borrador, publicar y versiones**. | `/d/<id>`, `/d/<id>/editar` |
| **Presentaciones** | Decks como datos (JSON + tema), con editor web, vista previa en vivo, borrador y publicación. Se ven como un HTML autocontenido (teclas, táctil, PDF) y se comentan igual que un documento. | `/p/<id>`, `/p/<id>/editar` |
| **Temas** | Colores claro y oscuro, categorías, tokens y fuentes por organización o evento. Son datos en la base, no código. | (API y CLI) |
| **Tareas** | Algo que una persona hace para una fecha, con un estado (por hacer, en curso, hecha) y etiquetas; puede colgar de un documento o bloque. El tab «Tareas» de la home (las mías o las del equipo) y la sección Tareas en el editor. | `/tareas` |
| **Eventos** | Reuniones con fecha, lugar o enlace, etiquetas y materiales (documentos y presentaciones). Lista de invitadxs para marcar asistencia en la puerta; los admins descargan el CSV. La ven solo admins y quienes marcan. | `/eventos` |
| **Accesos** | Una persona = un PIN (máx. 3 dispositivos, configurable por persona). Los admins crean, reemisan, revocan y resetean desde la app. Hay tres niveles: persona, **agente** y admin. | `/configuracion/accesos` (admin) |
| **Espacio** | Nombre y descripción de la home y cómo se llama el rol de cada persona. | home |
| **Home** | Tres tabs: **Documentos** (una lista con su tipo y fecha, con buscador y filtro por tipo; los admins ven al final los archivados), **Presentaciones** (con buscador) y **Tareas** (las de quien entró o las del equipo, por fecha o por estado). Cada tab es una ruta, así que atrás, recargar y compartir el enlace funcionan; el de Presentaciones solo aparece si hay alguna o si eres admin. | `/`, `/presentaciones`, `/tareas` |

![Arquitectura: navegador, Worker con assets, auth y API Hono, D1 y CLI](diagramas/arquitectura.svg)

> **Para agentes y contribuciones:** cada módulo tiene su README con mapa, contrato y reglas → [`review-core`](packages/review-core/README.md) · [`review-worker`](packages/review-worker/README.md) · [`review-ui`](packages/review-ui/README.md) · [`doc-import`](packages/doc-import/README.md) · [`web`](apps/web/README.md).

## Estructura

| Carpeta | Qué es |
|---|---|
| `packages/review-core` | TypeScript puro, sin dependencias: tipos del API y del documento, **validación y limpieza de documentos**, ids estables de bloque, hilos, OK y PIN. Con tests. |
| `packages/review-worker` | API en Cloudflare Worker (Hono) + D1: login por PIN, **documentos**, comentarios, OK, accesos. También sirve la página estática. CLI de PIN y de documentos. |
| `packages/review-ui` | Componentes Solid reusables: `ReviewProvider`, `PinGate`, `BlockLayer`, `AccessPanel`, `BottomSheet`, `OverlayProvider`, y el estado (sesión, documentos, accesos). El contenido solo tiene que marcar sus bloques con `data-block-id` (ver `assignBlockIds` en `review-core`). |
| `packages/deck-core`, `deck-render`, `themes` | Presentaciones como datos: esquema, validación y descriptores de campos (`deck-core`), datos → HTML autocontenido (`deck-render`) y el tema neutro (`themes`). Los temas de cada organización son JSON en la base. Ver [`ESQUEMA.md`](packages/deck-core/ESQUEMA.md). |
| `packages/doc-import` | Convierte Word (.docx), Markdown y JSON a un documento válido. Lo usan el CLI y la pantalla de subida (en el navegador). |
| `apps/web` | La página (Vite + Solid): home, documentos y pantallas de administración. **No trae documentos**: los pide a la API. |
| `diagramas/` | Los SVG de este README. Se regeneran con `python3 diagramas/generar.py`. |
| `documents/` | Documentos de ejemplo/origen para importar por CLI. El de ejemplo se versiona; los propios no (están en `.gitignore`). |

![Paquetes: apps/web usa review-ui, doc-import, deck-render y review-worker; todos descansan en review-core, deck-core y themes](diagramas/paquetes.svg)

## Cómo funciona

Los documentos, presentaciones, temas, comentarios, OK, tareas y personas viven en **D1**. El Worker no guarda archivos y la página tampoco: pide el contenido a la API **después** de ingresar el PIN, así que el texto no es público.

![Tablas de D1 agrupadas: accesos, revisión, documentos, tareas, presentaciones, temas y espacio](diagramas/datos.svg)

### Documentos

- `/` es la home y `/d/<id>` abre un documento. Con un solo documento, `/` redirige a él.
- Un admin sube documentos desde el menú ⋮ → «Documentos» (Word, Markdown o JSON), con vista previa y avisos de lo que no se pudo conservar, o los escribe en el editor (`/d/<id>/editar`).
- **Cualquier persona con PIN crea documentos** (permiso `documents:create`, regla «C»): «Nuevo documento» en la home, desde cero (subir Word, Markdown o JSON sigue siendo de admins). Quien crea solo ve y toca **los borradores que empezó** («Mis borradores»; un admin ve todos), no puede usar el id de un documento que ya existe (publicado o archivado) y **publica únicamente su documento nuevo**, sin `force`. Reemplazar, archivar o etiquetar algo publicado lo hace un admin; si un admin toca su borrador después, lo publica un admin. Las rutas son las mismas de `/admin/documents/:id/draft|publish` más `GET /admin/drafts`; la regla vive en `review-core/src/access/author.permissions.utils.ts`.
- **Historial** (`audit_events`, tareas y documentos): cada cambio escribe una fila (campo, antes, después, quién, cuándo) en el mismo lote que el cambio. Tareas: cada campo, más `created` y `deleted`. Documentos: `created`, `published` (con la versión de antes y de después) y `archived`. Falta el endpoint y la pantalla. También dejan fila los **cambios de acceso**: de una persona (`reviewer`: creada, reactivada, admin sí o no, máximo de dispositivos, PIN nuevo, dispositivos soltados, eliminada), de quién tiene qué rol en una etiqueta (`label`) y de los roles de etiqueta (`label_role`), y los enlaces compartidos (creados y anulados, en la fila de su recurso). Migración `0046`. Toda columna de registro (`*_at`) lleva fecha **y hora** en UTC (`toISOString()`); una guarda en las pruebas del servidor lo revisa tras cada prueba.
- Hay **un borrador por documento**, compartido por los admins y con control de revisión para que nadie pise a otro. Publicar lo convierte en la versión vigente; la anterior pasa a las versiones. «Archivar» oculta un documento sin borrar sus comentarios.

![Del archivo o el editor, al borrador, a publicar, a la revisión y a las tareas](diagramas/documento.svg)

### Novedades en los comentarios

`GET /api/comments?since=<cursor>` (con sesión) trae los comentarios nuevos de documentos y tareas que esa persona ve, hasta 100, cada uno con su `entity` (tipo, id, título y ruta), y el `cursor` para la siguiente consulta. `GET /api/comments/:id/thread` da el hilo y `POST /api/comments/:id/replies` responde en él. Sin `since` devuelve solo el cursor actual, sin repasar la historia. Lo usa claude-comments para avisar a una sesión cuando alguien etiqueta a `@claude`.

### Avisos en vivo y notificaciones

Un Durable Object por instancia (`LiveHub`, WebSocket con hibernación) avisa qué cambió, sin contenido; la web y claude-comments lo vuelven a pedir por la API. Se entra con un ticket de un solo uso (`POST /api/live/ticket` y `GET /api/live?ticket=`). Es **opcional**: pide en el `wrangler.jsonc` de la instancia los bloques `durable_objects` y `migrations` de `wrangler.example.jsonc`; sin ellos, la web sondea cada 30 s.

La campana del encabezado cuenta los comentarios de otras personas sin leer, en todos los documentos; su lista muestra lo sin leer y los hilos sin resolver (también los que quedaron huérfanos). Abrir un hilo lo marca leído, en todos los dispositivos. Endpoints: `GET /api/notifications`, `PUT /api/documents/:id/threads/:threadId/read` y `POST /api/notifications/read-all`. Migración `0033` (aditiva): **aplicarla antes del deploy**.

### Presentaciones

Un deck es un JSON (una cuadrícula de hasta 4×4 con bloques) que se dibuja con un tema. El editor (`/p/<id>/editar`) guarda un borrador, muestra la vista previa en vivo y publica; lo publicado se ve en `/p/<id>` como un HTML autocontenido. Sus comentarios y OK usan las mismas tablas que los de un documento (`document_id = 'deck:<id>'`). Esquema completo en [`ESQUEMA.md`](packages/deck-core/ESQUEMA.md).

**Quién edita:** admins, quien creó la presentación, y las personas o etiquetas elegidas (`PUT /api/admin/decks/:id/editors`, `GET /api/decks/:id/access`); es la misma regla que en documentos (`review-worker/src/access/editors.queries.ts`, tabla `resource_editors`). Quien tiene `label:content` en una etiqueta crea presentaciones en ella (`PUT /api/admin/decks/:id?labelId=`). El borrador lleva revisión: guardar y publicar mandan `expectedRevision` y dan 409 si cambió. Archivar, etiquetar, subir archivos y los temas son de admins. Migraciones `0038` y `0039`: **aplicarlas antes del deploy**.

**Compartir con enlace** («⋯» → «Compartir con enlace» en el visor; quien edita la presentación, nunca el agente). `POST /api/shares/deck/:id` (`{ days: 7 | 30 | 90 }`, 30 por omisión) devuelve el enlace **una sola vez**; en la base queda solo su hash (`share_links`, migración `0047`). Se lista (`GET`) y se anula (`DELETE /api/shares/deck/:id/:linkId`) y deja de servir al instante. Quien lo abre (`/compartido#<token>`, sin PIN ni sesión) ve la versión **publicada vigente**, sin notas del orador, comentarios, etiquetas ni borradores: `GET /api/public/share/:token` y `/files/deck/<ruta>` o `/files/theme/<fuente>`, con `no-store`, `noindex` y sin `Referer`. Vencido, anulado, archivado o inventado da el mismo 404. El módulo `share/` solo sabe de enlaces: cada tipo de recurso registra su «resolver» (qué muestra y qué oculta) en `index.ts`; hoy, solo presentaciones.

![Editor, borrador, deck publicado, tema y deck-render producen el HTML](diagramas/presentaciones.svg)

### Tareas

Una tarea es un título, una persona y una fecha (`AAAA-MM-DD`), y puede colgar de un documento y de un bloque. Cualquiera se las asigna a sí misma; asignar a otra persona es de admins. `POST /api/tasks/batch` (`{ tasks: [...] }`, hasta 50) crea varias con las mismas reglas: si una falla no se crea ninguna.

- **Estado:** `status` es `todo` (por omisión), `doing` o `done`. `doneAt` se llena al pasar a `done`: `status = 'done'` ⇔ hay `doneAt`. El campo `done` del cambio sigue valiendo como atajo (`true` → `done`, `false` → `todo`); si vienen los dos, tienen que coincidir. Lo cambia quien tiene la tarea o un admin.
- **Agrupar y vista (tab «Tareas», hoja «Filtros»):** se agrupa por fecha, por estado o por etiqueta (una sección por etiqueta del catálogo y «Sin etiqueta» al final; una tarea con varias etiquetas sale en cada una, y la tarjeta de tarea no muestra etiquetas: están en el detalle y se filtra o agrupa por ellas; la marca «En curso» tampoco se repite al agrupar por estado). «Vista» es **Lista** (grupos apilados) o **Columnas** (cada grupo, una columna, de solo lectura: se desliza de lado y se detiene al borde, y en el celular asoma la siguiente).
- **Imagen de quien tiene la tarea:** cada tarea trae `assigneeAvatarAt` (la versión de la imagen de su responsable, o `null` si no tiene), y `GET /api/people/:id/avatar` entrega la imagen a cualquier persona con sesión. La web la pide una vez por versión y la muestra en la fila (en «Equipo»), en el detalle y en la ficha de la persona; sin imagen, sus iniciales.
- **Sin asignado:** `assigneeId: null` (al crear o editar; solo `tasks:assign`) deja la tarea sin responsable; sin `assigneeId` al crear sigue siendo para quien la crea. Sale en el listado del equipo y en el grupo «Sin asignar» del documento, no en «Mías». Su estado lo cambia quien la creó o un admin. En el formulario, «Responsable» (solo admins) es una hoja con la opción «Nadie».
- **Descripción:** cada tarea puede llevar una (`description`), con formato básico: encabezados (nivel 3, «Sección», y nivel 4, «Subsección»: p. ej. «Criterio de aceptación»), negrita, cursiva, enlaces (solo http, https o mailto) y listas. Se guarda como JSON de TipTap y el Worker lo valida contra una lista fija de nodos y marcas (con topes de texto, nodos y anidación); nada fuera de ella se guarda. Al crear o editar acepta también **texto plano** (párrafos con una línea en blanco; líneas con «- » o «1. » son listas; «### Título» y «#### Título», encabezados), que es lo que usa el agente por UTCP; `null` la quita. Toda tarea trae además `descriptionText`, la versión en texto plano (para buscar y para el agente). En la web: tocar el título de una tarea abre el detalle con la descripción completa y «Editar»; la fila no la muestra (una descripción larga la deformaría). La edita quien creó la tarea o un admin.
- **Etiquetas:** varias por tarea (`labelIds`), de una **lista cerrada por instancia** que es **la misma para tareas, documentos y presentaciones** (ver «Etiquetas» abajo). Las eligen al crear o editar una tarea quien la creó o un admin.
- **Qué se ve:** `GET /api/tasks` trae las mías; `?scope=team`, las de **todas las personas** (cualquiera con PIN; solo para verlas: cambiarlas sigue como siempre); `?scope=all`, también todas, de quien puede asignar; `?document=<id>`, las de un documento. `?label=<id>` (la lleve entre varias) y `?status=todo,doing` filtran y se combinan con lo anterior. En `/tareas` hay dos subpestañas, «Mías» y «Equipo» (`/tareas?vista=equipo`, enlazable), y la hoja de filtros ofrece documento, etiqueta, estado y «Agrupar» por fecha o por estado (solo cambia cómo se agrupa en la pantalla).
- **Etiquetas (tareas, documentos y presentaciones):** una sola lista por instancia. Las crean, renombran y borran los admins (`/api/admin/labels`, permiso `labels:admin`; en la web, menú ⋮ → «Configuración» → «Etiquetas», `/configuracion/etiquetas`); todas las personas la ven (`GET /api/labels`, con el `groupId` de cada una). Cada elemento lleva varias: las tareas, con `labelIds` al crear o editar; los documentos y las presentaciones, con `PUT /api/admin/documents/:id/labels` y `PUT /api/admin/decks/:id/labels` (`{ labelIds }`, la lista completa; vacía las quita; solo admins, desde el menú de la tarjeta → «Etiquetas»). Viven **aparte del contenido**: volver a subir un documento o una presentación no las pierde. `GET /api/documents`, `/api/decks` y `/api/tasks` traen `labels` y aceptan `?label=<id>`; en la web, los tres tabs filtran por etiqueta desde «Filtros» y el buscador también las encuentra. Borrar una etiqueta en uso la suelta de todo lo que la llevaba, sin borrarlo. El nombre no se repite sin distinguir mayúsculas ni acentos.
- **Responsables y página de etiqueta:** cada etiqueta lleva una **descripción** y personas con un **rol de etiqueta** (`label_roles`: lo crean, renombran y borran los admins en Configuración → Etiquetas → «Roles de etiqueta», `/api/admin/label-roles`; todas las personas los ven en `GET /api/label-roles`). Un rol da permisos **solo dentro de esa etiqueta** (`label:edit`: cambiar la descripción; `label:assign`: cambiar quién tiene qué rol; `label:tasks`: gestionar las tareas que llevan la etiqueta, o sea crearlas sin asignar o para otra persona, asignarlas, reasignarlas y editarlas, sin borrarlas; `managesTaskLabels` y `canManageTask` de `review-core` lo deciden, el Worker lee las etiquetas que cuida la persona (`GET /api/tasks/managed-labels`) y la web lo pregunta con `useTaskPermissions`). **Orden de la lista:** cada tarea lleva su lugar en cada etiqueta (`item_labels.position`, migración `0025`); `PUT /api/tasks/order` (`{ labelId, taskIds }`, pide `label:tasks` en esa etiqueta o ser admin) lo guarda y `GET /api/tasks?label=<id>` devuelve en ese orden (las hechas al fondo, las sin lugar después de las ordenadas). **Bloqueada y comentarios:** `tasks.blocked_reason` (migración `0026`; `PATCH` con `blockedReason`, texto o `null`) marca la tarea como frenada y muestra el motivo; la tabla `comments` (`entity_kind = 'task'`, la misma de los documentos) guarda los comentarios (`GET/POST /api/tasks/:id/comments`, `DELETE /api/tasks/:id/comments/:commentId` de quien lo escribió o un admin); el catálogo de permisos válidos vive en `review-core` (`LABEL_PERMISSIONS`) y el rol solo elige cuáles lleva. Una persona puede tener roles distintos en etiquetas distintas y varias pueden compartir un rol (`label_assignments`: `label_id`, `role_id`, `person_id`). `GET /api/labels/:id` trae la etiqueta con sus asignaciones y `canEdit`/`canAssign` de quien pregunta; `PATCH /api/labels/:id` (`{ description }`, `null` o vacío la quita) y `PUT /api/labels/:id/assignments` (`{ assignments: [{ roleId, personId }] }`, la lista completa) los decide `canOnLabel` (`review-core/src/access/label.permissions.utils.ts`): vale si el rol de acceso global tiene el permiso (un admin, todos) o un rol que la persona tiene en **esa** etiqueta lo lleva. Nombre, grupo y borrado siguen siendo de `labels:admin`; el agente no edita etiquetas ni se le pueden asignar. Una persona revocada no sale entre los responsables ni conserva el permiso. Una etiqueta sin responsable es válida (la página avisa). Borrar un rol o una etiqueta suelta sus asignaciones sin borrar nada más. La web: `/etiquetas/:id` (descripción, responsables por rol y los documentos, presentaciones y tareas que lleva; los de la lista de la home, filtrados por la etiqueta); el nombre en Configuración → Etiquetas y en el detalle de una tarea llevan a ella. `list_labels` (UTCP) trae la `description`.
- **Grupos de etiquetas:** cada etiqueta está en a lo más un grupo (o en ninguno). Los crean, renombran y borran los admins (`/api/admin/label-groups`, mismo permiso `labels:admin`; todas las personas los ven en `GET /api/label-groups`) y una etiqueta se mueve de grupo con `PATCH /api/admin/labels/:id` (`groupId`, `null` la deja sin grupo). Los admins también crean etiquetas y grupos desde el propio selector de etiquetas («Nueva etiqueta», «Nuevo grupo»; la nueva queda elegida). Sirven para ordenar el selector de etiquetas (con buscador, en un cajón) y la lista de administración por secciones. Borrar un grupo deja a sus etiquetas sin grupo. Filtrar por un grupo entero no está hecho (ver el [ROADMAP](ROADMAP.md)).
- **Bloques de código y citas:** el HTML del documento admite `<pre>` (texto tal cual, con sus saltos de línea, sin resaltado; el `<code>` de adentro se quita) y `<blockquote>` (una cita, con párrafos). En el editor van en la barra («Bloque de cita», «Bloque de código») y en la hoja «Estilo» de la barra angosta. Al importar un `.md`: ``` ``` ``` y `>` se conservan; el frontmatter se ignora (salvo su `title:`) y lo que va antes del primer `## ` queda como sección «Introducción», con aviso.
- **Imágenes y tablas en documentos:** el editor admite tablas simples (encabezado opcional, un texto por celda, sin celdas combinadas ni listas dentro) e imágenes adjuntas. Una imagen se reduce en el navegador (lado mayor 1600 px, WebP o JPEG, máx. 1 MB); un **SVG** se sube tal cual (máx. 200 KB, migración `0022`): el Worker lo acepta solo si es un dibujo autónomo (sin scripts, `foreignObject`, eventos `on*` ni referencias a recursos externos o `data:`), y lo sirve con `Content-Security-Policy: sandbox`. Es siempre un adjunto dentro de un `<img>`; el SVG inline no se admite, se sube con `POST /api/admin/images` (permiso `documents:draft`; el Worker comprueba por los bytes que sea WebP, JPEG o PNG) y queda en `document_images` (migración `0021`). El HTML guarda solo `<img src="/api/images/<id>" alt="…">`: `sanitizeSectionHtml` rechaza cualquier otro `src` (URL externa o `data:`). `GET /api/images/:id` pide sesión, así que la página las carga como `blob:` (`review.images`). Dónde se guardan los bytes es una interfaz (`ImageStorage` en `review-worker/src/document/image.storage.ts`: D1 hoy, memoria para probar; R2 sería otra implementación sin tocar la ruta). El JSON de importación no lleva imágenes; un .docx conserva sus tablas y sus imágenes (se reducen y se suben como adjuntos al leerlo; las que no se pueden se quitan con aviso).
- **Configuración** (`/configuracion`, menú ⋮ → «Configuración»): **Perfil** (todas las personas: quién eres, tu **imagen de perfil**, el tema y tus dispositivos con sesión, que puedes cerrar con `GET /api/me/devices` y `DELETE /api/me/devices/:id`), **Accesos** (con buscador por nombre o rol) y **Etiquetas** (solo admins). `/accesos` y `/etiquetas` redirigen a `/configuracion/accesos` y `/configuracion/etiquetas`.
- **Imagen de perfil:** una por persona, en la base (tabla `avatars`, migración `0015`). El navegador la recorta al centro y la reduce a 256 px (WebP, o JPEG) antes de subirla; el Worker acepta hasta 150 KB y comprueba por los bytes que sea WebP, JPEG o PNG (un SVG o HTML disfrazado se rechaza). `GET`, `PUT` y `DELETE /api/me/avatar`: cada quien toca solo la suya. Hoy solo se ve en el perfil y en el menú ⋮ de quien la subió; verla en comentarios o en la lista de accesos no está hecho.
- **Quién ve y quién cambia:** lo deciden `canSeeTask`, `canManageTask` y `canDeleteTask` (`review-core/src/task/task.permissions.utils.ts`); las rutas y la web las llaman y nadie lo decide a mano. Hoy todas las personas ven todas las tareas. Más adelante una etiqueta podría ser un **ámbito** (cada persona ve y gestiona solo las de sus etiquetas): ver el [ROADMAP](ROADMAP.md).

## Montar tu propia copia

Necesitas Node 20+ y una cuenta de Cloudflare (el plan gratuito alcanza).

```
npm install
npx wrangler login
npm run setup -w @colaboradocs/review-worker -- mi-revision
```

`setup` crea la base D1, escribe `packages/review-worker/wrangler.jsonc` (no se versiona), aplica migraciones, compila, despliega, sube un `TOKEN_SECRET` nuevo (queda en `packages/review-worker/.prod.vars`) y carga el documento de ejemplo. **Respalda `.prod.vars` fuera del repo:** sin él no se pueden crear PIN válidos (si se pierde: generar otro, `secret put` y `reissue` de cada persona).

Luego:

1. **Tu primer admin** (por CLI; los demás se crean desde la app):
   `npm run pins -w @colaboradocs/review-worker -- add "Tu nombre" --admin --municipality="Tu rol" --remote`
2. Entra a la URL `*.workers.dev` que imprimió el deploy y pega el PIN. Un `workers.dev` nuevo tarda unos minutos en tener certificado TLS.
3. **Sube tus documentos** desde el menú ⋮ → «Documentos». O por CLI: `npm run documents -w @colaboradocs/review-worker -- import documents/mi-doc.json --remote`.
4. **Nombre del espacio y rol** (ver «El espacio»).

Para actualizar la app (no los documentos): `npm run build && npm run deploy -w @colaboradocs/review-worker`. Cambios de esquema: agregar `migrations/000N_*.sql` y `npx wrangler d1 migrations apply <base> --remote` **antes** del deploy.

### Eventos

Un admin crea el evento (fecha, hora, lugar o enlace, descripción y etiquetas), elige en «Quién marca» quién lleva la asistencia y le asocia materiales. Cada **persona** (nombre, teléfono, barrio o vereda, municipio y autorización) se guarda una sola vez y sirve para otros eventos; puede estar enlazada a alguien del equipo. Si el teléfono ya existe, se ofrece a esa persona en vez de duplicarla. Quien marca sin ser admin solo ve al equipo en la lista para agregar. Marcar pide señal en el lugar. Los datos de contacto se editan también fuera del evento: cada quien los suyos en Configuración → Perfil (`/api/me/person`, que nunca busca ni enlaza por teléfono) y un admin, en la ficha de cada persona en Accesos, donde también enlaza a alguien ya guardado o junta dos fichas repetidas. Migraciones `0040` a `0043`: rehacen tablas, así que **respaldo antes, y aplicarlas antes del deploy**.

### Inscripción pública

Un admin la abre por evento («⋯» → «Abrir la inscripción») y comparte `/inscripcion/<dirección>`; la dirección sale del nombre y se cambia al editar el evento. Sin PIN solo se ve el nombre del evento y el formulario, y la respuesta es la misma esté o no el teléfono guardado. Cada inscripción espera cifrada en «Pendientes» hasta que un admin o quien marca la apruebe (rechazarla la borra, y pasada la fecha se borran solas al abrir el evento). Quien está invitado puede recibir un **enlace personal** (`/invitacion#…`) con fecha y lugar, que se puede anular y deja de servir pasada la fecha. Límites: 5 envíos por hora y por conexión, y 200 pendientes por evento. **No hay Turnstile:** un bot que cambie de conexión puede llenar los pendientes. Migraciones `0044` y `0045`.

### Datos personales de los eventos

El nombre y el contacto de quienes asisten a eventos se guardan cifrados con el secreto `DATA_KEY` (32 caracteres o más), que no está en la base: un respaldo de D1 no los revela. Sí quedan legibles los eventos y qué id fue a cuál, y el cifrado no protege de quien entre con el PIN de un admin ni de un Worker comprometido. **Respalda `DATA_KEY` junto a `TOKEN_SECRET`: si se pierde, esos datos no se recuperan.** Una instancia que ya existía lo necesita antes de desplegar (`wrangler secret put DATA_KEY`) y en su `.prod.vars`. Cada descarga del CSV queda en `audit_events` (`field = 'exported'`).

### Varias instancias con un solo código

Si el mismo código sirve a varios despliegues (cada uno con su cuenta de Cloudflare, su base y su dominio), la configuración de cada uno vive **fuera de este repo**, en una carpeta con su `wrangler.jsonc`, `.prod.vars`, `pins.private*` y `backups/`. Los CLI (`pins`, `documents`, `decks`, `setup`) la usan con `NODE_DIR=<esa carpeta>`, **siempre con `--remote`** (la base local no es de ningún nodo):

```
NODE_DIR=/ruta/al/nodo npm run pins -w @colaboradocs/review-worker -- list --remote
NODE_DIR=/ruta/al/nodo npm run documents -w @colaboradocs/review-worker -- list --remote
```

**App instalable (PWA).** Cada nodo es una app instalable con su nombre e ícono. La identidad vive en `<NODE_DIR>/pwa.json` (`name`, `initials` de una a tres letras y `colors`: `bg`, `face`, `ink`, `shadow`, en hexadecimal); el build (`apps/web/pwa/`) genera de ahí el manifiesto, los íconos PNG (192, 512, 512 maskable, 180 de iOS y 32 de pestaña), y las etiquetas del `<head>`. El service worker lo escribe [`offline-kit`](https://github.com/jmtov/offline-kit) (privado; `github:jmtov/offline-kit#v0.3.0`): guarda el shell para abrir sin red, deja pasar `/api/` y no precachea `/documentos/` (se sirve sin PIN y es de cada nodo). Una versión nueva **no toma el control sola**: `UpdateNotice` avisa y «Actualizar» recarga. Solo corre en la versión publicada; con `npm run dev` no hay service worker. Los **datos** también se pueden leer sin red (ver «Sin conexión» abajo): mis tareas y la lista de documentos se guardan siempre; un documento o una tarea, solo si la persona lo descarga («Disponible sin conexión»). Escribir sin red: un cambio simple de tarea (estado, título, descripción, fecha, bloqueo), un comentario (de tarea o de bloque) y el OK de un bloque se guardan en una cola en el dispositivo, se ven ya puestos («pendiente de enviar») y se envían al volver la red; lo que el servidor no acepta queda en una bandeja para decidir. Crear, asignar a otra persona, borrar, publicar, archivar, accesos y etiquetas siguen pidiendo conexión. Sin `pwa.json` (o sin `NODE_DIR`, como en desarrollo) usa la identidad neutra de la app. Un `pwa.json` inválido detiene el build. Los íconos se dibujan con Geist Mono Bold (`apps/web/pwa/fonts/`, licencia OFL).

Con `NODE_DIR` el CLI toma la cuenta de Cloudflare del `wrangler.jsonc` del nodo (sin tener que fijar `CLOUDFLARE_ACCOUNT_ID`). El `wrangler.jsonc` del nodo apunta al código con rutas relativas a su carpeta (`setup` las escribe solo cuando se le pasa `NODE_DIR`); se despliega con `wrangler deploy --config <nodo>/wrangler.jsonc`. Una trampa: `apps/web/public/documentos/` se copia al build y se sirve **sin PIN**, así que cada instancia necesita su propio build (`NODE_DIR=/ruta/al/nodo npm run build -w @colaboradocs/web`, que deja la página en `<nodo>/dist`). Un build hecho para otra publicaría sus archivos. Sin `NODE_DIR`, todo funciona como antes, desde `packages/review-worker`.

## Documentos

Un documento es un JSON (ver `documents/example.json` y los tipos en `packages/review-core/src/document/document.types.ts`). Puedes escribirlo a mano o generarlo desde un archivo:

- **Word (.docx):** estilos «Título 1» (título), «Título 2» (secciones) y «Título 3» (grupos). Si no hay «Título 2», cada «Título 1» es una sección. Las tablas pasan a un párrafo por fila y las imágenes se quitan.
- **Markdown:** `# Título`, un `## Sección` por sección, `### Grupo`, párrafos, listas, **negrita** y *cursiva*.
- **JSON:** el documento completo, con todo lo avanzado (glosario, fuentes, estados).

La pantalla de subida ofrece dos descargas para quien no tiene su documento en un formato que la página lea: `formato-colaboradocs.md` (guía para adjuntar a una conversación con Claude u otro asistente, con las reglas y el ejemplo) y `ejemplo.json`. Se arman desde `documents/example.json` y `buildFormatGuide` (`doc-import`).

Por CLI: `npm run convert -w @colaboradocs/doc-import -- mi.docx --id mi-doc > documents/mi-doc.json`. Todo lo que se sube se valida y se limpia (solo quedan las etiquetas HTML que entiende la página).

Campos del JSON:

- `id` (obligatorio): va en la URL (`/d/<id>`) y es la clave de sus comentarios. **Cambiarlo empieza de cero** (sin comentarios ni OK) y rompe los enlaces. Solo minúsculas, números y guiones.
- `title`, `version`, `updated`: obligatorios. `description` (tarjeta de la home), `shortName`, `eyebrow` (`{version}` se reemplaza) y `lead`: opcionales.
- `type` (`minutes`, `initiative`, `guide` u `other`; sin él, `other`): la home los muestra en una sola lista, con el tipo y la fecha sobre el título de cada tarjeta, y se pueden filtrar por tipo (hoja «Filtros») y buscar por texto. Van las iniciativas primero (por título), luego las actas, guías y otros (el más reciente primero, por `date`). El tipo sale como texto sobre el título. `date` (opcional, `AAAA-MM-DD`): cuándo se elaboró el documento; en un acta, el día de la reunión. Sin ella vale `updated`. `owner` (una iniciativa) y `attendees` (un acta, nombres separados por coma) son texto libre: salen en la tarjeta de la home y como bloques bajo el título, donde cada persona abre su tarjeta. Se editan en el editor, antes del contenido (el responsable y los participantes se eligen entre las personas del espacio). Los archivados los lista `GET /api/documents?archived=1` (solo admins) y no se abren: se recuperan volviendo a subir el documento. Los nombres en español de antes (`tipo` con `acta`, `iniciativa`, `guia`, `otro`; `responsable`; `participantes`) se siguen leyendo al importar o subir un documento y se guardan con los nuevos.
- `highlightSection`: sin efecto desde que la página no lleva botones bajo el título; se sigue aceptando para no rechazar documentos que lo traen.
- `sources`: lista del pie. `url` vacío = solo texto; si no, tiene que empezar con `https://`, `http://` o `/`.
- `sections[]`: `id`, `num` («1», «2»… o «A» para anexos), `title`, `status` (`listo | borrador | pendiente`), `description` y `html`.
- `html` admite `p, ul, ol, li, strong, em, a, br, h3, h4, h5, dl, dt, dd` (el enlace `a` solo lleva `href`, web, `mailto:` o ruta propia). Convenciones:
  - Un primer párrafo que empieza con **«Para qué sirve»** es una nota: no se comenta.
  - Un `<em>` que empieza con `[` (p. ej. `[2, 3]`) es una cita a `sources`.
  - Un `<h3>` que empieza con «Pendientes» cuenta sus viñetas como pendientes.
  - «sección N» en el texto se enlaza a la sección con `num` N.
- Glosario: una sección con `id: "glosario"` hecha de `<dl><dt>Término</dt><dd>Definición</dd></dl>`, más `glossaryTerms` (cómo aparece el término en el texto, en minúsculas → entrada) para que se enlace.
- Límites: hasta 200 secciones y ~1 MB por documento.
- El texto está en español. Los textos fijos de la interfaz están en los componentes de `apps/web/src` y `packages/review-ui/src`.

## El espacio

Nombre y descripción de la home, y cómo se llama el rol de cada persona (en la base es `municipality`). Se cambian por CLI (la pantalla de edición viene después):

```
npm run documents -w @colaboradocs/review-worker -- space --name "Mi equipo" --role-label "Municipio" --role-format "Representante {value}" [--remote]
```

`--role-format` solo cambia cómo se **muestra** el rol en la lista de accesos; el valor guardado es «La Ceja». Sin configurar: el campo se llama «Rol» y se muestra tal cual.

## Qué va a git y qué no

Un solo repo y un solo código para todos los despliegues. **Lo único que no va a git es la data** de cada uno:

| Va a git | No va a git (está en `.gitignore`) |
|---|---|
| El código, las migraciones, las pruebas | `documents/*` (tus documentos en JSON; `documents/example.json` sí va) |
| `documents/example.json` y la plantilla `wrangler.example.jsonc` | `apps/web/public/documentos/` (los archivos que tus documentos enlazan como fuentes) |
| | `docs/` (planes y notas de tu despliegue) |
| | `packages/review-worker/wrangler.jsonc`, `.dev.vars`, `.prod.vars` (tu configuración y secretos) |
| | `packages/review-worker/backups/` y `pins.private*` (respaldos de la base y PIN en claro) |

Los documentos viven en la base de datos (D1); los JSON de `documents/` solo sirven para importarlos por CLI, y se pueden volver a exportar de la base. Lo que **no** se puede reconstruir desde el repo es la base: respáldala (`wrangler d1 export <base> --remote --output packages/review-worker/backups/…`) y guarda esa carpeta fuera del repo.

## Correr y probar

```
npm install
npm test            # core + worker (corre en workerd real, con D1 local) + web
npm run typecheck
npm run lint
```

Todo en local, sin cuenta de Cloudflare:

```
cp packages/review-worker/wrangler.example.jsonc packages/review-worker/wrangler.jsonc   # una vez; el database_id puede quedar así en local
echo "TOKEN_SECRET=$(openssl rand -hex 32)" > packages/review-worker/.dev.vars   # una vez
echo "DATA_KEY=$(openssl rand -hex 32)" >> packages/review-worker/.dev.vars     # cifra los datos de eventos
cd packages/review-worker && npx wrangler d1 migrations apply doc-review --local   # una vez
npm run pins -- add "Ana" "Luis" --admin      # imprime los PIN (desde packages/review-worker)
npm run documents -- import ../../documents/example.json   # un documento para empezar
cd ../.. && npm run build                     # compila la página a apps/web/dist
npx wrangler dev --port 4216                   # (en packages/review-worker) API + página en http://localhost:4216
```

Con recarga en caliente: `npm run dev` levanta los dos (Ctrl+C los cierra) → http://localhost:4215. También puedes correrlos por separado: `npm run dev:api` y `npm run dev:web`. Ambos escuchan solo en local; para el celular, pásalos por un proxy https (en esta máquina, `dev-proxy` por Tailscale) o, a propósito y en una red de confianza, `DEV_HOST=0.0.0.0 npm run dev:web` para abrir la página por IP. Si `wrangler dev` corre en otro puerto: `API_ORIGIN=http://localhost:PUERTO npm run dev:web`.

**Cuidado con el `database_id` de tu `wrangler.jsonc` local:** los datos de la base local están atados a ese id (en `.wrangler/state`). Si lo cambias (p. ej. volviendo a copiar `wrangler.example.jsonc`), la base local parecerá vacía y todo dará «no such table». Los datos no se pierden: restaura el id.

## PIN y acceso

- Un PIN por persona, 8 caracteres (`K7Q2-M9XP`). En la base se guarda solo un HMAC con `TOKEN_SECRET`.
- `POST /api/login` canjea PIN + id de dispositivo por un token firmado (30 días). El front lo guarda en localStorage.
- Cada PIN sirve en un máximo de 3 dispositivos (`--max-devices=N` para cambiarlo). Compartir el PIN con otra persona consume un cupo; el cuarto dispositivo recibe `device_limit`.
- Revocar un PIN o resetear sus dispositivos corta el acceso al instante: cada petición verifica en D1.
- Máximo 10 PIN fallidos por IP cada 15 minutos.
- **Barrera suave, no seguridad real.** Alcanza para un documento de revisión interna; no pongas nada sensible.

![Alta de la persona, login con PIN y verificación en cada petición](diagramas/acceso.svg)

### Rol «agente»

Para un asistente automático (p. ej. Claude). **No es admin**: puede leer todo, crear y editar tareas (asignarlas a cualquiera, verlas todas, asociarlas a un documento), **guardar borradores** de documentos y presentaciones y **publicar documentos**. Publicar tiene condiciones, y las aplica el Worker: solo si el **último guardado del borrador fue suyo** (si un admin lo tocó después, publica un admin) y **nunca con `force`** (si el documento publicado cambió desde que se creó el borrador, falla con `draft_stale` y decide un admin). Puede reemplazar un documento ya publicado: la versión anterior queda en las versiones, pero los comentarios y OK de los párrafos que cambien dejan de aplicar. No puede publicar presentaciones, descartar borradores, archivar, gestionar accesos, ni cambiar el espacio, los temas o los archivos de un deck. Un admin tampoco puede ascenderlo a admin. Las acciones tienen nombre (`documents:draft`, `documents:publish`, `decks:admin`, `tasks:assign`, `access:admin`…) y cada rol es un conjunto de ellas (`ROLE_PERMISSIONS` en `review-core/src/access/permissions.utils.ts`); una tabla dice qué permiso exige cada ruta `/admin/*` y lo que no está en la tabla es solo de admins. Lo aplica el Worker, no la interfaz.

Se crea solo por CLI (`--agent` no se combina con `--admin`) y necesita la migración `0009_agent.sql` **antes** del deploy:

```
npm run pins -- add "Claude" --agent --municipality="Agente" --remote
```

### Manual UTCP para agentes

`GET /api/utcp` (público, sin secretos) devuelve un manual [UTCP](https://www.utcp.io) con lo que el agente puede hacer: `login`, `list_people`, `list_labels`, `list_tasks`, `create_task`, `create_tasks` (hasta 50 de una vez, todo o nada), `update_task`, `list_documents`, `read_document`, `get_document_draft`, `save_document_draft`, `import_markdown` (un `.md` como texto: el servidor lo convierte y lo guarda como borrador, con control de revisión; devuelve `warnings`; las imágenes se suben antes con `upload_image` y se citan con `/api/images/<id>`), `upload_image` (un SVG como texto o una imagen en base64; devuelve el `src` para el `<img>`), `publish_document` y, para presentaciones, `list_decks`, `read_deck`, `list_themes`, `get_deck_draft` y `save_deck_draft`; para eventos, `list_events`, `create_event`, `update_event`, `invite_from_event`, `add_people_to_event`, `attach_to_event` y `detach_from_event` (ninguna da nombres ni teléfonos de asistentes). `add_people_to_event` (`POST /api/admin/events/:id/people`, hasta 50 por vez, todo o nada) **solo escribe**: pide `consent: true` (que cada persona autorizó guardar sus datos; queda registrado a nombre del agente), reutiliza a quien ya tenga ese teléfono guardado y responde solo `{ added, skipped }`, sin nombres ni si el teléfono ya existía (si no, el agente podría sondear qué teléfonos hay). El agente solo la usa en eventos que creó o puede editar, y no marca asistencia. Un cliente UTCP lo descubre apuntando a esa URL; llama `login` con el PIN del agente y guarda el token en la variable `COLABORADOCS_TOKEN`, que usan las demás herramientas. Cada herramienta lleva como etiqueta el permiso que exige, y el manual solo anuncia las que tiene el rol agente. Del agente en presentaciones: lee, y guarda el borrador de un deck que **ya existe** (no lo crea, y no publica: el borrador de un deck no registra quién lo guardó ni controla revisiones, así que guardar **reemplaza** el que hubiera). Una tarea puede crearse sin documento y asociarse después con `update_task` (`documentId`, `blockId`). Las herramientas de tareas aceptan `labelIds` (de `list_labels`; el agente elige entre las etiquetas, no las crea ni las pone a documentos o presentaciones) y `status`; `list_tasks` filtra por `label` y `status` y acepta `scope: team`; `list_documents` y `list_decks` traen `labels` y filtran por `label`. Una prueba (`test/utcp.test.ts`) ejecuta cada herramienta tal como la describe el manual contra el API real, para que no se desincronicen.

Operaciones (con `--remote` actúan sobre producción):

```
npm run pins -- add "Nombre" [--admin] [--max-devices=3]
npm run pins -- reissue "Nombre"        # PIN nuevo + resetea dispositivos
npm run pins -- reset-devices "Nombre"  # cambió de celular
npm run pins -- revoke "Nombre"
npm run pins -- list
```

Los PIN en claro quedan en `packages/review-worker/pins.private.txt` (gitignored). Se mandan por WhatsApp uno a uno.

## Decisiones

- **Un solo Worker** sirve la página y la API: sin CORS, un solo deploy.
- **Ids de bloque = sección + hash del texto.** Si se edita un párrafo, sus OK dejan de aplicar (a propósito). Sus comentarios pasan al párrafo nuevo de la misma sección que más se le parece (`remapBlocks`); si ninguno se parece lo bastante, o hay dos parecidos, quedan huérfanos y salen al final de la lista «Hilos abiertos» del resumen de la revisión (como «Párrafo eliminado»), donde se abren para responder o resolverlos. Cada comentario guarda un extracto del bloque para reconocerlos. El Worker saca los bloques sin DOM (`documentBlocks`) y una prueba de la web comprueba que den lo mismo que la página.
- **Borrado suave:** un comentario borrado queda con texto `null` para no romper el hilo.
- **Imports relativos en `packages/*`:** el alias `@/` rompe cuando otro paquete consume el código fuente. En las apps sí se usa `@/`.
- `@cloudflare/vitest-pool-workers` está deprecado; se usa `@cloudflare/vitest-plugin`.

## Hoja de ruta

Qué viene y qué dispara cada paso: [`ROADMAP.md`](ROADMAP.md).

## Licencia

Apache-2.0, ver [`LICENSE`](LICENSE).
