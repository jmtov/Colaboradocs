# Hoja de ruta

Cómo crece Colaboradocs sin complicarse antes de tiempo. Es del producto, no de un despliegue: lo de cada despliegue va en `docs/` (fuera de git). Cada punto dice **qué dispara hacerlo**; sin disparador, no se hace.

## Principio

Tres niveles de acceso (persona, agente, admin) alcanzan mientras haya un solo perfil que no encaje. Cada permiso nuevo es una decisión de seguridad que hay que mantener, así que se añaden cuando hay un caso real, no «por si acaso». Las reglas viven en un solo lugar (`packages/review-core/src/access/permissions.utils.ts`) para que cambiarlas después sea barato.

## Hecho

- **Rol «agente»** (migración `0009_agent.sql`): no es admin; lee, crea y asigna tareas (y las asocia a un documento después), guarda borradores y **publica documentos** si el último guardado del borrador fue suyo y sin `force`. No archiva, no gestiona accesos ni publica presentaciones. Ver «Rol agente» en el README.

## Hecho también

- **Manual UTCP** (`GET /api/utcp`, `packages/review-worker/src/utcp/`): tareas, documentos (leer, borrador, publicar) y presentaciones (leer, borrador). Una prueba de contrato lo ejecuta contra el API real.
- **Permisos con nombre** (`review-core/src/access/permissions.utils.ts`): `PERMISSIONS`, `ROLE_PERMISSIONS` (persona, agente, admin) y una tabla ruta → permiso para `/admin/*`, con negación por omisión; una prueba exige que ninguna ruta real quede sin listar. El manual solo anuncia las herramientas cuyo permiso tiene el agente. Diferencia con lo planeado: las rutas no piden el permiso una a una (`requirePermission`), sino que un solo middleware consulta la tabla, para que una ruta olvidada sea de admins y no de todos.

## Riesgo aceptado

El agente puede reemplazar un documento publicado. Se decidió así para poder delegar. Lo que lo acota: solo publica lo que él guardó por última vez, nunca fuerza, la versión anterior queda en las versiones y no puede archivar. Lo que **no** evita: los comentarios y OK de los párrafos cambiados dejan de aplicar. *Disparador para apretarlo* (p. ej. solo documentos nuevos, o pedir aprobación): un reemplazo que pierda revisión del equipo, o contenido de terceros que el agente lea y le haga publicar algo indebido.

- **Instancias fuera del repo** (`NODE_DIR`): los CLI de PIN, documentos, presentaciones y `setup` leen la configuración, los secretos y los respaldos de una carpeta aparte. Falta el build por nodo y el comando de despliegue a todos; el plan está en el README de `telar`.

## Siguiente

- **Que el manual se genere por completo.** Hoy cada herramienta se escribe a mano y solo se filtra por permiso; el esquema de entradas y la URL siguen a mano y los vigila la prueba de contrato. *Disparador:* más de ~15 herramientas o un segundo manual para otro rol.
- **Publicación de presentaciones por el agente.** Los borradores ya tienen revisión; falta saber quién guardó el último (como en documentos). *Disparador:* querer que el agente publique presentaciones.

## Plan: tareas de equipo (estado y etiqueta)

*Construido y verificado en local (lint, typecheck, pruebas y build); sin commit, sin migrar ni desplegar en ninguna instancia remota. Ver «Estado» al final de esta sección.* **Disparador:** un equipo con varias líneas de trabajo quiere llevar su trabajo por ciclos cortos con tareas que **no cuelgan de un documento**. Hoy una tarea es título + persona + fecha + hecha/no hecha, y `/tareas` es personal; no alcanza para ver cómo va cada línea.

### Qué entra

1. **Estado.** Columna `status` (`todo | doing | done`, por omisión `todo`). `done_at` se mantiene y se llena al pasar a `done`; invariante: `status = 'done'` ⇔ `done_at` no es null. El campo `done` del PATCH sigue valiendo (`true` → `done`, `false` → `todo`) para no romper la web ni el manual UTCP. Quién lo cambia: igual que `done` hoy (quien la tiene asignada o un admin).
2. **Etiquetas como entidad, no como texto.** Tabla `task_labels` (`id`, `name` único sin distinguir mayúsculas, `created_at`) y `tasks.label_id` (nulo, **una por tarea**). Lista cerrada por instancia: **las crean y renombran los admins**; el resto solo elige. Se modela así (y no con un texto libre) para que después una etiqueta pueda ser un **ámbito**: ver «Ámbitos por etiqueta». El nombre es genérico («etiqueta»); cada grupo pone lo suyo (sus líneas de trabajo, proyectos…).
3. **Filtros.** `GET /api/tasks?label=<id>&status=…` (se combinan con `scope` y `document`) y `GET /api/tasks/labels`. En la web, la hoja de filtros de Tareas gana «Etiqueta» y «Estado»; la fila muestra la etiqueta y, si está en curso, una marca.
4. **Agrupar por fecha o por estado.** Un selector en el tab Tareas, decidido en el cliente (sin cambios en la API). Por fecha: los grupos de hoy (vencidas, esta semana, después, hechas). Por estado: en curso, por hacer, hechas, cada uno ordenado por fecha. Sin tablero por columnas.
5. **Vista del equipo.** `GET /api/tasks?scope=team`: cualquier persona con PIN ve las tareas de todas, **solo lectura** (cambiar sigue como hoy). Precedente: `?document=<id>` ya lo permite por documento. En la web, un selector «Mías / Equipo» en el tab. `scope=all` queda como está, de admins (puede cambiarlas).
6. **Manual UTCP.** `create_task`, `create_tasks` y `update_task` aceptan `labelId` y `status`; `list_tasks` filtra por ambos y acepta `scope: team`; una herramienta `list_labels`. La prueba de contrato (`test/utcp.test.ts`) los cubre.

### Ámbitos por etiqueta (después; solo se deja el terreno)

Meta: que más adelante una persona vea y gestione solo las tareas de las etiquetas que le tocan, y una persona responsable de una etiqueta pueda asignar dentro de ella. **No se construye ahora**, pero estas decisiones lo dejan barato:

- **Una sola función decide quién ve y quién cambia una tarea** (`canSeeTask`, `canManageTask` en `review-core/src/task/`), junto a `can()` de los permisos. Hoy `canSeeTask` devuelve `true` para cualquier persona y `canManageTask` replica las reglas de `canChange`. Las rutas y el UTCP la llaman; nadie decide a mano. Cambiar el modelo después es tocar esa función y la fuente de datos, no las rutas.
- **La etiqueta es una fila con `id`**, así que luego se le cuelgan las asignaciones de persona y rol sin migrar tareas. Se diseñó como «Plan: responsables por etiqueta» (más abajo), con roles como entidad en vez del enum `member | lead`.
- **Disparador para construirlo:** un grupo que no quiere que todas las personas vean todo, o que quiere que una responsable asigne solo dentro de su etiqueta. Cuando pase, `scope=team` pasa a devolver solo lo visible para quien pregunta, y `tasks:assign` se vuelve por etiqueta (ver «Permisos por persona en la base de datos», más abajo, que es el mismo paso).

### Fuera de alcance (sin disparador)

Tablero por columnas, varias etiquetas por tarea (tabla de unión), ciclos o metas del mes como objeto, notificaciones, tareas recurrentes, check-ins. Eso es proceso del grupo, no del producto.

### Pasos

1. Migración `0012_task_status_label.sql`: `status` con `CHECK` y `UPDATE tasks SET status = 'done' WHERE done_at IS NOT NULL`; tabla `task_labels`; `tasks.label_id` con índice `(label_id, status, due_date)`.
2. `review-core` (`task/`): `TaskStatus`, `TaskLabel`, `Task.status`, `Task.label`, validadores de `NewTask` y `TaskPatch`, largo máximo del nombre; `canSeeTask` y `canManageTask`; los grupos por fecha y por estado.
3. `review-worker` (`task/`): `TASK_SELECT` con la etiqueta, filtros, `scope=team`, rutas de etiquetas (listar para todas, crear/renombrar/borrar de admins; borrar una en uso suelta sus tareas, no las borra), todo pasando por `canSeeTask` y `canManageTask`.
4. Manual UTCP (`list_labels` y los campos nuevos) y su prueba de contrato; permiso nuevo `labels:admin` en la tabla de permisos.
5. Web: `TaskRow`, editor de tarea (etiqueta y estado), `TaskFiltersSheet`, selectores «Mías / Equipo» y «Por fecha / Por estado», y pantalla de etiquetas para admins.
6. README (sección «Tareas»), esta hoja de ruta y los tests de cada capa.
7. Verificación: `npm run lint`, `typecheck`, `test` y `build`.

### Estado

**Hecho** (pasos 1 a 7, probado):

- [x] Migración `0012_task_status_label.sql` (estado con `CHECK` y relleno de las hechas, `task_labels`, `tasks.label_id` e índice). Aplicada **solo a la base local**; una prueba comprueba el relleno, el `CHECK`, el nombre único sin distinguir mayúsculas y el índice.
- [x] `review-core`: `TaskStatus`, `TaskLabel`, validadores de `NewTask`, `TaskPatch` y del nombre de etiqueta, `sameLabelName`, `statusOfPatch`, `groupTasksByStatus`, `canSeeTask`, `canManageTask` y `canDeleteTask` (`task.permissions.utils.ts`), permiso `labels:admin` y su ruta en la tabla.
- [x] `review-worker`: estado y etiqueta en las tareas, filtros `label` y `status` (varios estados con coma), `scope=team`, `GET /api/tasks/labels` y `/admin/task-labels` (crear, renombrar, borrar; borrar suelta las tareas en una transacción). Las rutas llaman a `canSeeTask`, `canManageTask` y `canDeleteTask`.
- [x] Manual UTCP: `labelId` y `status` en `create_task`, `create_tasks` y `update_task`; `list_tasks` con `label`, `status` y `scope: team`; `list_labels`. Con prueba de contrato.
- [x] Web: etiqueta y marca «En curso» en `TaskRow`, «Cambiar estado» (submenú: Por hacer, En curso, Hecha, con visto en el actual) en el menú de la tarea, etiqueta y estado en el editor, `TaskFiltersSheet` con etiqueta y estado, subpestañas «Mías / Equipo» (`/tareas?vista=equipo`, con el componente `Tabs` compartido con los tabs de la home), «Agrupar» por fecha o por estado dentro de la hoja de filtros, y la pantalla de etiquetas para admins (hoy en menú ⋮ → «Configuración» → «Etiquetas»).
- [x] README (sección «Tareas», worker, core, web) y esta hoja.
- [x] Se rompió el código a propósito en 9 puntos y falló la prueba correcta en cada uno: estado en `canManageTask`, conservar `done_at`, soltar tareas al borrar una etiqueta, filtro por etiqueta, `scope=team`, nombre repetido, relleno de la migración, ruta de `labels:admin` y la marca de tareas ajenas en la web. Las demás pruebas nuevas no se mutaron una por una.

**Diferencias con lo planeado:**

- `canSeeTask` y `canManageTask` **no existían** (el plan decía que `canSeeTask` ya devolvía `true`): la regla vivía en una función privada de la ruta. Se extrajo al núcleo y se agregó `canDeleteTask`, para que borrar tampoco se decida a mano.
- Los filtros de la web (etiqueta, estado, documento) se aplican **en el cliente** sobre la lista ya cargada, como el de documento; la API también los acepta para el agente y para otros clientes.
- `done: false` lleva a `todo` aunque la tarea esté en curso (es lo que decía el plan): quien quiera conservar «en curso» manda `status`.
- Pasar una tarea a en curso desde la web va en el menú ⋮ de la fila (no en la marca de la izquierda, que sigue siendo hecha / reabrir).

**No quedó hecho:**

- [ ] Migrar y desplegar en cualquier instancia remota (con respaldo previo: ver «Despliegue»). Nada de eso se ha hecho.
- [x] **Etiquetas para todo** (después del plan): el catálogo pasó a ser uno solo para tareas, documentos y presentaciones, con **varias etiquetas por elemento**. Migración `0013` aditiva (`labels`, `item_labels`; copia lo que había y no toca `task_labels` ni `tasks.label_id`), rutas `/api/labels` y `/api/admin/labels`, `PUT /api/admin/{documents,decks}/:id/labels`, `labels` y `?label=` en las tres listas, UTCP (`labelIds`, `label`), y en la web `LabelTags`, `LabelPicker`, `LabelsSheet`, filtro por etiqueta en los tres tabs y menú «Etiquetas» en las tarjetas. Pasar de una a varias cambió la forma del API: `Task.label` → `Task.labels`, `labelId` → `labelIds`; no se dejó compatibilidad (el único cliente era la web, que se despliega con el Worker).
- [x] **Grupos de etiquetas, selector en cajón y Configuración** (después de las etiquetas para todo): migración `0014` (aditiva), `/api/label-groups` y `/api/admin/label-groups`, `groupId` en las etiquetas del catálogo; el selector de la tarea es una fila que abre un cajón con buscador, casillas y secciones por grupo (`LabelPicker`, `LabelsSheet`); la página `/configuracion` con Perfil (todas las personas: quién eres, tema, dispositivos con sesión que se pueden cerrar, `/api/me/devices`), Accesos y Etiquetas (admins), y `/accesos` y `/etiquetas` redirigen. El menú ⋮ ya solo trae «Configuración».
- [x] **Imagen de perfil** (después de Configuración): se sube desde el perfil (`/api/me/avatar`, migración `0015`, recorte y reducción en el navegador) y se ve en el perfil y en el menú ⋮. Además, el aviso breve (`review.flash`) solo se dibujaba dentro de un documento: ahora `Notice` lo muestra también en la home, las tareas y Configuración (antes se perdían los errores de ahí).
- [x] Ver la imagen de **otras personas** en los **responsables de tareas** (fila, detalle y ficha): `GET /api/people/:id/avatar` (cualquiera con sesión) y `assigneeAvatarAt` en cada tarea (versión para la caché; se vuelve a pedir si cambia). Faltan los demás lugares: comentarios y lista de accesos (necesitarían la misma marca en `Reviewer`). *Disparador:* que se pida.
- [ ] Filtrar (o agrupar las listas) por **grupo entero** de etiquetas: hoy los filtros de los tres tabs ofrecen etiquetas sueltas; los grupos solo ordenan el selector y la lista de administración. *Disparador:* más de unas diez etiquetas.
- [ ] Una migración posterior que quite `task_labels` y `tasks.label_id`, solo cuando el código nuevo esté en todas las instancias.
- [ ] Etiquetar documentos y presentaciones es de admins; si un grupo quiere que lo haga quien las edita (el agente, por ejemplo), falta un permiso propio.
- [ ] Ámbitos por etiqueta (`label_members`, `scope=team` filtrado, `tasks:assign` por etiqueta): no se construyó, solo el terreno.
- [ ] Contar tareas por etiqueta en la pantalla de etiquetas y ordenar la lista a mano: sin disparador.
- [ ] Quitar de las pruebas antiguas los nombres de municipios y de grupos reales que el repo ya tenía (`admin.test.ts`, `EditorPage.test.tsx`, `tasks.test.ts` y otras, unas 60 menciones). No se tocaron; las de los archivos que sí se editaron se neutralizaron.
- [x] Descripción de tareas y tareas sin asignado: migraciones 0016 y 0017 (esta reconstruye `tasks`) aplicadas en remoto en las dos instancias el 2026-12-10, con respaldo antes. Editor (barra, enlace, listas) probado a mano (2026-12-22).
- [ ] Tareas sin fecha, tomarla/reasignar e historial (migraciones 0018 y 0019, aplicadas en remoto el 2026-12-10 en las dos instancias; 0018 reconstruye `tasks`). `due_date` acepta NULL (grupo «Sin fecha»). Asignársela a sí misma: cualquiera; pasarla a otra persona o dejarla sin asignar: quien la tiene (sin asignado, quien la creó) o un admin; crear ya asignada a otra sigue siendo de admins. Cada cambio escribe filas en `audit_events` (campo, antes, después, quién, cuándo; también `created` y `deleted`, que sobreviven al borrado). **Falta:** endpoint y pantalla del historial (`GET /api/tasks/:id/history`; la tabla es `audit_events`, con `entity_kind`), y la «planeación» donde ver las tareas sin fecha (hoy solo el grupo «Sin fecha» de la lista y las columnas); **definir qué es la «planeación»** (nunca se precisó).
- [ ] **Crear documentos (regla C)**: hecho y probado; migración `0020` (`document_drafts.created_by`) aplicada en remoto el 2026-12-10. Permiso `documents:create`, borradores y publicación acotados por autor, «Nuevo documento» y «Mis borradores» en la home; `/` ya no salta al único documento. Se rompió el código a propósito en 5 puntos (empezar con id ocupado, tocar borrador ajeno, publicar con documento existente, filtrar la lista, la ruta) y falló la prueba correcta; la mutación de `force` sobrevive porque la ruta lo vuelve a comprobar (hay prueba unitaria aparte). **Falta:** prueba web de la lista «Mis borradores»; historial de borradores guardados (hoy solo se registra crear, publicar y archivar); que el autor reemplace uno suyo ya publicado con confirmación (decidido dejarlo fuera); crear con `id` generado por el servidor (hoy lo elige la persona y se rechaza si choca).
- [x] **Selector y formularios unificados** (2026-12-10). Elegir de una lista es siempre `shared/ui/SelectSheet` + `ItemSelectField` (título, descripción, buscador con más de 5, grupos, check o casilla, «agregar» recursivo, opciones por fila en un ⋮, imagen de la persona en el slot `leading`, descripción bajo el título); **nada abre un `<select>` del navegador** (`ChoiceSheet` y `ChoiceRow` se borraron). Los formularios de entidad (etiqueta, grupo, tarea, documento, presentación, mención) son `XxxForm` + `XxxFormSheet` sobre `shared/form` (`useForm`) y `FormSheet`: botón nunca deshabilitado, errores por campo animados, aviso de éxito al pie y de fallo sin cerrar la hoja. Las personas de tareas y de documentos pasan por los adaptadores de `person/` (`personItems`, `namedPersonItems`); el servidor devuelve `avatarAt` para pedir la imagen. Los filtros por etiqueta agrupan por grupo. Reglas en `DESIGN.md` («Formularios»). **Falta:** los formularios de las hojas del editor (`LinkSheet`, `PublishSheet`, `TermSheet`, `SourceSheet`: validan sin deshabilitar el botón, pero no usan `useForm`/`FormSheet`; `SectionSheet` no valida nada); `OptionSheet` (acciones compactas del editor), `CitationSheet` e `ImageSheet` siguen con su botón deshabilitado y su propia hoja; «Eliminar sección» se deshabilita a propósito cuando no se puede; sin pruebas de la animación al cerrar una hoja apilada (happy-dom no soporta `:modal`) ni de `useLabelActions` a nivel de pantalla.
- [x] Web probada a mano (2026-12-22): OK.

### Despliegue

Por instancia, **migrar antes del deploy**: `wrangler d1 migrations apply <base> --remote`, con respaldo previo. Es retrocompatible (columnas con valor por omisión y `done` sigue funcionando), así que una instancia sin migrar no se rompe mientras no se despliegue el código nuevo.

**Se despliega con `telar/scripts/deploy.mjs colaboradocs --nodo <carpeta>`** (copia limpia de `origin/main`, respaldo, migraciones y comprobación; ver el README de Telar). Primera pasada real y completa: 2026-12-10, commit `3d49fb3`, en las dos instancias, una tras otra (migraciones 0012 a 0021 en cada uno; respaldos en `<nodo>/colaboradocs/backups/`). Las migraciones 0017 y 0018 reconstruyen `tasks`; las que siguen, aditivas.

## Plan: responsables por etiqueta y página de etiqueta (diseñado, construido y desplegado 2026-12-10)

Meta: que cada etiqueta (eje, ciclo…) diga quién la cuida y de qué trata, y tenga una página con todo lo suyo. Hoy los ejes y los ciclos son etiquetas, separadas por grupos («Ejes», «Ciclos»); **no se agrega tipo ni fechas**: un ciclo cerrado se borra o se deja, como cualquier etiqueta. Un «ciclo» como objeto con fechas y estado sigue fuera de alcance (ver «Fuera de alcance»); *disparador:* que los grupos no basten para archivar ciclos.

### Qué entra

1. **Descripción** en `labels` (texto corto, nulo por omisión).
2. **Roles de etiqueta como entidad.** `label_roles` (`id`, `name` único sin distinguir mayúsculas ni acentos; se ordenan por nombre): catálogo por instancia, lo crean y borran los admins (ejemplos: responsable, apoyo; los nombres los pone cada grupo). `label_role_permissions` (`role_id`, `permission`): qué permisos da el rol **dentro de la etiqueta**. El catálogo de permisos válidos vive en el código (`review-core/src/access/`), no en la base: el admin elige cuáles lleva cada rol, no los inventa.
3. **Asignaciones.** `label_assignments` (`label_id`, `role_id`, `person_id`; PK de las tres). Una persona puede tener roles distintos en etiquetas distintas, y varias personas pueden compartir un rol. Borrar un rol o una etiqueta suelta sus asignaciones sin borrar nada más (misma regla que las etiquetas en uso). Una etiqueta sin responsable es válida y se muestra con un aviso.
4. **Dos permisos nuevos, por etiqueta:** `label:edit` (la descripción) y `label:assign` (personas y roles de esa etiqueta). Separados a propósito: quien apoya puede mejorar la descripción sin poder quitarle el puesto a quien responsable. Nombre, borrado, grupos y roles siguen siendo de `labels:admin`.
5. **Un solo chequeo** (`review-core`, junto a `can()`): `canOnLabel(persona, permiso, etiqueta)` es verdadero si el rol de acceso global de la persona tiene el permiso (el admin lo tiene todo: sigue editando todo de todo) o si algún rol que se le asignó en esa etiqueta lo lleva. Las rutas lo llaman; nadie decide a mano. (Los permisos que los roles de la persona le dan en esa etiqueta los lee el Worker de la base: `labelPermissionsFor`.)
6. **Página de etiqueta** `/etiquetas/:id`: descripción, personas por rol y tres secciones (documentos, presentaciones, tareas). No necesita API nueva para las listas: ya aceptan `?label=<id>`. Hoy `/etiquetas` redirige a Configuración, así que la ruta de lectura (cualquier persona con sesión) y la de administración (`/configuracion/etiquetas`) quedan separadas.

### Fuera de alcance (a propósito)

- **Permisos de lectura por etiqueta** (`documents:read` o `tasks:*` acotados a una etiqueta). Cambian quién *ve* qué y `scope=team` deja de ser público: es el «Ámbitos por etiqueta» de arriba, con su propio disparador. El modelo lo admite (se agregan permisos al catálogo), pero no se construye.
- Que un rol de etiqueta cree etiquetas, roles o grupos.
- Ciclos como objeto (fechas, estado, archivado).

### Pasos

1. Migración `0023_label_roles.sql` (aditiva): `labels.description`, `label_roles`, `label_role_permissions`, `label_assignments`, con índices por `label_id` y por `person_id`.
2. `review-core` (`label/`): tipos, validadores (nombre del rol, descripción, permisos del catálogo), catálogo `LABEL_PERMISSIONS`, `canOnLabel` y su tabla de reglas; permiso `labels:admin` para el catálogo de roles.
3. `review-worker` (`label/`): `GET /api/labels/:id` (descripción, asignaciones), `GET /api/label-roles`; admin: `/api/admin/label-roles` (crear, renombrar, permisos, borrar); por etiqueta: `PATCH /api/labels/:id` (descripción, pide `label:edit`) y `PUT /api/labels/:id/assignments` (pide `label:assign`). Todo pasa por `canOnLabel`; la tabla ruta → permiso de `/admin/*` se actualiza y su prueba exige que ninguna ruta quede sin listar.
4. UTCP: `list_labels` trae la descripción (las asignaciones solo están en `GET /api/labels/:id`); sin herramientas de escritura nuevas: el agente no edita etiquetas ni se le asignan.
5. Web: página `/etiquetas/:id` (`LabelPage`), enlace desde `LabelTags` y desde el selector, edición de descripción y de personas con `XxxForm` + `XxxFormSheet` y `ItemSelectField` (reglas de `DESIGN.md`), pantalla de roles en Configuración → Etiquetas (admins), aviso «Sin responsable».
6. README (sección «Etiquetas»), esta hoja y pruebas de cada capa; mutación a propósito de `canOnLabel` (rol global, rol de etiqueta, otra etiqueta, permiso que el rol no lleva, persona sin asignación).
7. Verificación: `npm run lint`, `typecheck`, `test` y `build`. Despliegue como siempre (ver «Despliegue»): respaldo, migración `0023` antes del código.

### Estado

**Hecho** (pasos 1 a 7, probado):

- [x] Migración `0023_label_roles.sql` (aditiva; `labels.description`, `label_roles`, `label_role_permissions`, `label_assignments`).
- [x] `review-core`: `LABEL_PERMISSIONS`, tipos (`LabelRole`, `LabelAssignment`, `LabelDetail`), validadores (`review/label-role.utils.ts`), `canOnLabel` (`access/label.permissions.utils.ts`) y `label:edit`/`label:assign` en `PERMISSIONS`; la ruta `/admin/label-roles` en la tabla (`labels:admin`).
- [x] `review-worker`: `GET /labels/:id`, `PATCH /labels/:id` (descripción), `PUT /labels/:id/assignments`, `GET /label-roles` y `/admin/label-roles`; consultas en `shared/label-role.queries.ts`. 18 pruebas (`test/label-roles.test.ts`); se rompió el código a propósito en 6 puntos (permiso sin filtrar por etiqueta, no excluir revocadas, `assign` con el permiso de `edit`, el admin sin permiso global, asignar un agente, borrar etiqueta sin soltar asignaciones) y falló la prueba correcta en cada uno.
- [x] Web: ruta `/etiquetas/:id` y `LabelPage` (`web/src/home/LabelPage/`, en `home` para reutilizar sus tarjetas: `DocumentCard` y `DeckCard` se extrajeron de los tabs; las tareas usan `TaskRow`; las secciones vacías no se muestran). **Un solo formulario de etiqueta** (`LabelForm`/`LabelFormSheet`, un solo «Editar» en la página y en el menú de Configuración): muestra Nombre y Grupo con `labels:admin`, Descripción con `label:edit`, Responsables por rol con `label:assign`, y guarda solo lo cambiado en hasta 3 llamadas. Roles de etiqueta en Configuración → Etiquetas; acceso desde Configuración y el detalle de una tarea; `review-ui` (`createLabelsStore`). Mutaciones a propósito en 6 puntos y falla la prueba correcta en cada uno. **Tab «Etiquetas»** al final de la home (`/etiquetas`; ya no redirige a Configuración): `LabelsTab` por grupo con `LabelCard` (grupo, nombre y descripción; sin conteos ni personas, que pedirían ampliar `GET /labels`).
- [x] Una prueba encontró un fallo real: un recurso de Solid con error lanza al leerlo, y la página de una etiqueta inexistente quedaba en blanco.

**Falta:**

- [x] Migrar y desplegar: `0023` y el código (`dcd9de6`) en las dos instancias el 2026-12-10, una tras otra, con respaldo antes (`<nodo>/colaboradocs/backups/*-antes-de-0023-*.sql`) y comprobación en verde. Sin pasos de por medio: solo `0023` estaba pendiente.
- [x] Web probada a mano (2026-12-22): página, hojas y selector de responsables.
- [x] Entrada a la página para quien no es admin: probada a mano (2026-12-22).
- [x] Capas de la web: `LabelPage` vive en `home/` (decidido 2026-12-10); no hace falta override de Biome.
- [ ] Las tareas de la página salen de «Equipo» (`scope=team`) y se filtran en el cliente; sin enlace a la tarea (no hay página de tarea).
- [ ] Confirmación al quitar al último responsable (decisión abierta de abajo): hoy no se pide.

### Decisiones abiertas

- Si quitarse a uno mismo la asignación (o quitar a quien responsable) debe pedir confirmación cuando deja la etiqueta sin responsable. Propuesta: sí, con aviso; no se bloquea.
- Qué permisos lleva cada rol de ejemplo al crearlo; los pone el admin, no hay roles sembrados.

## Plan: lista de tareas por etiqueta (2026-12-11; pedido de una guía de trabajo por ciclos de dos semanas)

Meta: que quien cuida una etiqueta (un eje) prepare, ordene y reparta **la lista de tareas de su etiqueta** sin ser admin, y que cada tarea pueda decir que está bloqueada y llevar comentarios. Se hace en este orden, en commits aparte; **la migración remota y el despliegue los pide Quique** (nada se despliega solo). El repo es público: nada que nombre a un grupo concreto.

### 1. Gestionar las tareas de una etiqueta (sin migración)

- **Permiso nuevo por etiqueta: `label:tasks`** (se suma a `LABEL_PERMISSIONS`). Lo lleva el rol que el admin elija (p. ej. «Responsable»); los roles que ya existen no lo tienen hasta que se marque. Separado de `label:edit` y `label:assign` a propósito: cambiar la descripción o los responsables no da mano sobre las tareas.
- **Qué da**, sobre las tareas que llevan esa etiqueta (basta una): crearlas sin asignar o asignadas a otra persona, asignarlas y reasignarlas, y editarlas (título, fecha, descripción, documento, etiquetas, estado). Equivale a lo que hoy solo hace un admin sobre esa tarea. **No** borrar (sigue siendo de quien la creó o un admin) ni nada fuera de las tareas de su etiqueta.
- **Una sola función** en `review-core` (`task.permissions.utils.ts`): `canManageTask` y la de crear reciben, además de la persona, las etiquetas donde tiene `label:tasks` (`managedLabelIds`). El Worker las lee de la base (`managedLabelIdsFor`, junto a `labelPermissionsFor`); la web las pide a `GET /tasks/managed-labels` y las usa con un hook, `useTaskPermissions`, que devuelve qué puede la persona (crear sin asignar, reasignar, editar) para una tarea o para unas etiquetas, y que reemplaza lo que hoy repite `useTaskActions`.
- Pruebas: core (tabla de reglas: admin, responsable de la etiqueta, responsable de otra, persona sin rol, tarea sin etiqueta), worker (rutas de crear, lote y cambiar), web (el hook). Se rompe `canManageTask` a propósito en cada rama.

### 2. Orden de la lista por etiqueta (migración aditiva `0025`)

- **El orden vive en `item_labels.position`** (nulo por omisión): una tarea con varias etiquetas puede ir en lugares distintos de cada lista. Sin posición, va al final de las que tienen, por fecha y creación como hasta ahora.
- `PUT /labels/:id/tasks/order` con `{ taskIds: [...] }` (la lista completa, en orden): pide `label:tasks` en esa etiqueta; cada id tiene que llevarla. `GET /tasks?label=<id>` devuelve en ese orden. Una tarea nueva con la etiqueta queda al final.
- Web: en la sección de tareas de la página de la etiqueta, un botón **«Reordenar»** en el menú ⋮ (solo con `label:tasks`) abre una hoja con la lista y subir/bajar por fila; guarda al aceptar. Arrastrar queda fuera (*disparador:* que subir y bajar canse en listas largas).

### 3. Tarea bloqueada y comentarios en la tarea (migración aditiva `0026`)

- **Bloqueada:** `tasks.blocked_reason` (texto corto, nulo = no bloqueada); `TaskPatch.blockedReason`; marca visible en la fila y el detalle, filtro «bloqueadas», y entra al historial. Quien puede cambiar el estado, puede bloquear.
- **Comentarios:** tabla `task_comments` (`id`, `task_id`, `author_id`, `text`, `created_at`); `GET/POST /tasks/:id/comments` y `DELETE` del propio comentario (o admin). Visibles a quien ve la tarea (hoy, todas las personas). Sección en el detalle de la tarea; el borrado de la tarea se lleva sus comentarios. Sin hilos ni menciones.
- UTCP: sin herramientas nuevas de escritura para comentarios; `list_tasks` trae `blockedReason`.

### Fuera de alcance

Filtro por rango de fechas y recordatorios (decisión de Quique). Arrastrar para ordenar. Borrar tareas como permiso de etiqueta.

### Estado

- [x] 1. `label:tasks` y `useTaskPermissions` (2026-12-11; sin migración: los roles que ya existen no lo llevan hasta que un admin lo marque). Pruebas: 8 del Worker (`test/label-tasks.test.ts`), 3 de `review-core` y 1 de la web; se rompió `canManageTask` y `resolveNewTask` a propósito y fallan las correctas. Formulario de tarea probado a mano con una persona que cuida una etiqueta (2026-12-22). Conocido: elegir otra persona con una etiqueta que no cuida da un 403 genérico.
- [x] 2. Orden por etiqueta y «Reordenar» (2026-12-11). Migración `0025_task_label_position.sql` (aditiva; aplicada en remoto el 2026-12-11 en las dos instancias), `PUT /api/tasks/order`, `GET /api/tasks?label=` ordena por la lista, y «Opciones → Reordenar» en la página de la etiqueta (hoja `TaskOrderSheet`, subir/bajar). Reemplazar las etiquetas de una tarea ya no borra su lugar en las que conserva. 14 pruebas del Worker (se rompió a propósito el orden, el reemplazo de etiquetas y el permiso, y fallan las correctas) y 2 de la web. Además, la vista de tareas arranca **agrupada por estado y en columnas**; con cero tareas se ve el aviso «No tienes tareas», no columnas vacías.
- [x] 3. Bloqueada y comentarios (2026-12-11). Migración `0026_task_blocked_comments.sql` (aditiva; aplicada en remoto el 2026-12-11 en las dos instancias): `tasks.blocked_reason` y `task_comments`. `TaskPatch.blockedReason` (texto o `null`; vacío quita el bloqueo; lo cambia quien puede cambiar el estado, entra al historial y a `update_task` del manual), «Marcar bloqueada / Cambiar el bloqueo» en el menú de la tarea (`TaskBlockedSheet`) y el motivo en la fila y el detalle. `GET/POST /api/tasks/:id/comments` y `DELETE …/comments/:id` (el suyo o admin); borrar la tarea borra sus comentarios; sección «Comentarios» en el detalle. 9 pruebas del Worker, 4 de core y 2 de la web, y se rompió el código a propósito en 5 puntos. Después: «Editar» pasó a la cabecera de la hoja (junto a «Cerrar»); los comentarios llevan foto y nombre (abre la tarjeta de la persona), y editar (solo quien lo escribió; migración `0027`, `edited_at`) y eliminar van en un menú de opciones. La página de una etiqueta pasó de secciones plegables a **tabs** (Documentos / Presentaciones / Tareas, con `?seccion=`; Personas queda de cabecera; el de Tareas es el mismo `TasksTab` de la home con la etiqueta fija: filtros, columnas, menú de cada tarea y la prioridad se cambia desde el menú de cada tarea, en el submenú «Prioridad»: al principio, subir, bajar, al final, dentro de su columna): los tabs vacíos se quedan y ofrecen crear (la tarea y, para admins, la presentación nacen con la etiqueta; el documento no, porque es un borrador hasta publicarse y la etiqueta se pone al publicar). En las columnas por estado la fila ya no lleva la marca de hecha (se cambia desde el menú). Los menús (`toggleMenuBelow`) usan anclaje CSS (`position-area` + `flip-block`) donde el navegador lo soporta y el posicionamiento a mano como respaldo. **Se dejó fuera:** prioridad en la lista de equipo (el orden es por etiqueta; sin etiqueta elegida no tiene sentido), el filtro «bloqueadas» (sin disparador: el motivo ya se ve en la lista) y comentar desde el agente (UTCP).
- [x] Migraciones `0022` a `0028` aplicadas en remoto y código desplegado (`51b33af`) el 2026-12-11 en las dos instancias, con respaldo antes (`<nodo>/colaboradocs/backups/*-antes-de-0022-*.sql`) y comprobación en verde. Reordenar, bloqueo, comentarios y tabs de la etiqueta probados a mano (2026-12-22).

## Plan: Fijados (2026-12-11)

Cada persona fija documentos, presentaciones y etiquetas, y los ve juntos en la sección «Fijados» de la home, bajo el título y sobre los tabs (plegable; sin nada fijado no se ve).

- [x] Migración `0028_pins.sql` (aditiva; aplicada en remoto el 2026-12-11 en las dos instancias): `pins (reviewer_id, kind, item_id, pinned_at)`. Rutas `GET /api/pins`, `PUT|DELETE /api/pins/:kind/:id` (cada persona solo ve y cambia las suyas; el elemento debe existir; tope `MAX_PINS` = 30; fijar dos veces es idempotente). El contenido se lee de su propia lista: si algo se archiva o se borra, el fijado se ignora al leer.
- [x] «Fijar» / «Quitar de fijados» en el menú de la tarjeta (todas las personas; el resto del menú de documentos y presentaciones sigue siendo de admins); las etiquetas llevan un menú con solo eso.
- [x] Pruebas: 6 del Worker y 3 de la web; se rompió el código a propósito (tope, existencia, aislamiento entre personas, alternar).
- [x] Migración `0028` aplicada y desplegada (ver arriba). Probado a mano (2026-12-22).
- Fuera de alcance: orden manual (hoy, el más reciente primero), fijar tareas.

## Plan: eventos y asistencia (2026-12-21)

Meta: llevar en la app la asistencia a las reuniones, con las personas guardadas una sola vez. No hay formularios genéricos (*disparador:* un caso que no sea un evento).

### Fase 1
- Admin crea y edita eventos (nombre, fecha, hora, lugar, enlace, descripción, etiquetas; al crear, invitados) y elige quién del equipo marca (misma regla de editores de documentos y presentaciones).
- Asistente: nombre, teléfono, barrio o vereda, municipio y autorización de datos. No es una persona con PIN. Se reutiliza entre eventos; si el teléfono ya existe se ofrece esa persona, sin fusionar sola (hay teléfonos compartidos).
- Invitar (uno a uno o desde un evento anterior), marcar «asistió», agregar en la puerta.
- Buscador, conteo de invitados y asistentes, CSV. Solo admins exportan y borran.
- **Persona** (aparte de quien tiene PIN, enlazable): la lista para invitar junta personas guardadas y equipo; quien es del equipo completa sus datos la primera vez. Quien marca y no es admin solo ve al equipo (y encuentra a las demás por teléfono).
- **Datos:** `people`, `person_contacts` y `person_consents`; nombre y contacto cifrados con `DATA_KEY`; la descarga del CSV queda en el historial. Después: borrar contactos sin actividad tras un plazo (lo decide el grupo).
- **Materiales:** un admin asocia a un evento documentos publicados y presentaciones; los ven admins y quienes marcan. No irán en la página pública. Fuera por ahora: subir archivos sueltos y ver el evento desde el documento.
- Sin conexión no se marca.

*Estado (2026-12-21):* fase 1 y datos de contacto fuera del evento **desplegados en un nodo** (commit `7fcbdd0`, migraciones `0040` a `0043`, respaldo previo). Los demás nodos siguen sin ello y necesitan su `DATA_KEY` antes. Falta: importar la asistencia de la primera reunión y la fase 2.

### Fase 2: registro público con aprobación (aprobado 2026-12-21; se construye después de cerrar la fase 1)
- La página pública muestra el nombre del evento y el formulario, con autorización de datos. Sin fecha, lugar, enlace ni asistentes.
- El registro queda pendiente; lo aprueba o rechaza un admin o quien marca. Los pendientes caducan.
- Quien queda aprobado recibe un enlace personal, revocable, con lugar y hora; se manda a mano (sin envío automático). A la gente conocida se le manda directamente, sin registro.
- Sin sesión: Turnstile, límite de envíos, topes, y nunca revelar si un teléfono ya está registrado.
- La lista de asistentes la siguen viendo solo admins y quienes marcan.
- Antes de desplegar: pruebas y revisión de seguridad.
- No evita que alguien aprobado reenvíe el lugar ni que un infiltrado pase la aprobación.
- Por ahora **sin Turnstile** (decisión de 2026-12-21): un bot que cambie de conexión puede llenar los pendientes de un evento. Límite: 5 envíos por hora y por conexión, 200 pendientes.

*Estado (2026-12-21):* escrita, aprobada y probada, con dirección legible por evento y eventos en la página de cada etiqueta. Desplegada en un nodo (commit `baa0374`, migraciones `0044` y `0045`, respaldo previo). Si aparece abuso: Turnstile.

**Seguridad: lo que falta** (2026-12-21; la revisión hecha fue propia, sin revisor aparte):

- **Revisión independiente** de los endpoints sin sesión (`/api/public/*`) y del cifrado de datos personales (`/code-review` o alguien ajeno al código).
- **Turnstile** en el formulario público: hoy un bot que cambie de red llena los 200 pendientes de un evento. Requiere crear el widget en Cloudflare; se hace si aparece abuso o antes de un evento delicado.
- **Aprobar dos veces a la vez:** corregido (2026-12-22): todo va en un solo `batch` que depende de que la inscripción siga pendiente; la segunda recibe 404. Desplegado (2026-12-22).
- **Dirección legible adivinable:** `/inscripcion/<nombre>` se puede probar a ciegas. Solo muestra el nombre y el formulario, y todo exige aprobación, pero para un evento delicado conviene una dirección no obvia.
- **Cifrado en producción:** comprobado en un nodo (2026-12-22): 19 personas y 19 contactos, ninguno sin formato cifrado. Sin revisar: inscripciones pendientes y los demás nodos.
- **`DATA_KEY`:** copia en el gestor de contraseñas. Perderla deja ilegibles los datos ya guardados. Cada nodo tiene la suya (no se comparte). **Los dos nodos ya la tienen** (secreto del Worker y `colaboradocs/.prod.vars` de su carpeta de nodo, fuera de git). Copias guardadas en el gestor de contraseñas (2026-12-22).
- **Plazo de conservación:** hoy las inscripciones pendientes se borran pasada la fecha del evento; falta decidir cuánto se guardan las personas y la asistencia, y cómo se piden borrar.

**Revisión independiente de 2026-12-22** (endpoints sin sesión, datos personales y permisos de eventos):

- [x] Corregido y desplegado en los dos nodos (2026-12-22, `f24934b`): reglas de `/admin/*` ancladas al inicio de la ruta; los archivos subidos se sirven sin poder ejecutar nada; enlazar fichas con el equipo es de admins y quien no es admin no ve ni cambia sus datos de contacto; invitar desde otro evento pide poder editar los dos; volver a invitar no revive un enlace anulado.
- [ ] Ver en la web la lista de un evento sin ser admin (equipo sin contacto y sin «Editar datos») y, con el visto bueno, sus pruebas.
- [ ] Saneamiento del HTML de las presentaciones (no se revisó).
- [ ] CSV: fórmulas si Excel separa por `;` (solo leído).
- [ ] Purga diaria de inscripciones vencidas e IP; registrar el consentimiento al aprobar como persona ya guardada y conservarlo al fusionar fichas (solo leído).
- [ ] El agente puede editar eventos que no creó (`PATCH /admin/events/:id`); decidir si debe.

## Plan: enlace compartido de presentaciones (aprobado 2026-12-21)

Ver una presentación sin PIN con un enlace aleatorio, que vence (7, 30 o 90 días; 30 por omisión) y se anula. Mecanismo aislado en `share/` para reutilizarlo con otros recursos. Solo presentaciones por ahora; las notas del orador se ocultan siempre.

- *Estado (2026-12-21):* escrito, aprobado y probado. Desplegado en un nodo (commit `ec8a7da`, migraciones `0046` y `0047`, con respaldo previo).
- **Pendiente de seguridad:** el enlace completo solo se ve al crearlo (en la base queda el hash), así que perderlo obliga a crear otro. Quien lo reciba puede reenviarlo: el vencimiento es la única limitación. No hay límite de intentos con tokens inválidos (256 bits no se adivinan; sí cuesta una consulta por petición).

## Cuando haya un disparador

- **Permisos por persona en la base de datos** (tabla de permisos y pantalla para asignarlos). *Disparador:* un segundo perfil con permisos distintos (un editor humano que guarda borradores pero no publica, o un segundo agente con otro alcance), o dar un permiso suelto sin hacer admin a alguien. El paso es cambiar de dónde salen los conjuntos del punto 1; las rutas no cambian.
- **Convertir la descripción de una tarea a HTML** (`review-core`, unas 40 líneas, escapando todo el texto del JSON ya validado). *Disparador:* un correo, una exportación o un resumen que lo necesite. No se hace HTML → JSON en el servidor: si entra HTML de fuera (pegar desde Word), lo resuelve Tiptap en el navegador.
- **Arrastrar tarjetas entre columnas** (vista «Columnas»): por estado cambia el estado; por etiqueta, la etiqueta (solo si lleva una; con varias, soltar es ambiguo); por fecha no aplica. Necesita alternativa por teclado y en el celular (el menú ⋮ «Pasar a…» ya cubre el estado). *Disparador:* que Quique lo pida; antes, organizar todo.
- **Crear y ver agentes desde `/accesos`.** Hoy solo por CLI (`pins add --agent`). *Disparador:* más de un agente o quien administre no usa el CLI.
- **Que el agente suba imágenes a un deck** (`PUT /admin/decks/:id/files/*`). Hoy no puede porque escribe directo sobre lo publicado. *Disparador:* decks con imágenes que el agente arma de principio a fin; antes, guardar los archivos junto al borrador.
- **Temas de slides propios de cada persona** (a largo plazo). Que cualquier usuario configure su tema (las variables de `TOKEN_DEFAULTS`, ver `ESQUEMA.md`) y luego lo elija en sus presentaciones y en los demás lugares donde se use un tema. Hoy un tema es un archivo del repo (`themes/<id>/theme.json`) y el deck solo lo elige por id. Pide: guardar temas en la base de datos con dueño y permisos, una pantalla para editarlos (los valores ya se sanean en `deck-core`; habría que sanear también el nombre y los archivos de fuentes) y decidir si conviven con los archivos o los reemplazan. *Disparador:* más de una persona que necesite un tema distinto; mientras tanto basta `isabel-zuleta` y el `style` por deck/slide.
- **Descartar borradores (`DELETE …/draft`) por el agente.** Hoy no, para no tirar el trabajo de un admin. *Disparador:* borradores que el propio agente crea y quiere rehacer; se limitaría a los suyos.

## Plan: espacios sin cuenta, offline-first (idea acordada 2026-12-22; sin construir)

Meta: cualquiera abre la web, crea un espacio sin login, hace sus documentos y lo comparte por QR o enlace. El servidor no puede leer el contenido.

### Decidido
- Los datos viven en cada dispositivo. Un **relay** guarda cambios cifrados y los entrega cuando cada quien abre; su dirección se puede cambiar.
- La clave del espacio viaja en el enlace después del `#`: no llega al servidor.
- El texto se edita a la vez y sin red: CRDT (candidato: Yjs).
- Misma interfaz, dos fuentes de datos: las instancias con PIN siguen igual; los espacios sin cuenta usan el relay. Se asume mantener las dos.
- El relay y el cifrado van en `@enrique/offline-kit`.

### Límites aceptados
- El relay ve IP, horas y tamaños.
- Protege de filtraciones y curiosos, no de quien publica la web (podría servir código que robe la clave).
- Sin la clave en ningún dispositivo, los datos se pierden.
- Sacar a alguien es crear un espacio nuevo; lo ya descargado se lo queda.
- Sin búsqueda en el servidor; un agente solo lee con la clave.

### Paso 0: prueba pequeña (antes de tocar la app)
*Terminado:* dos dispositivos editan sin red el mismo documento, se conectan a un relay que solo ve texto cifrado y quedan iguales, sin perder cambios de ninguno.

Comprobar ahí si el relay encaja como `Remote` del `sync` del kit.

### Primera versión
*Terminado:* abro la web, creo un espacio sin cuenta, escribo un documento, muestro un QR y otra persona entra y comenta.

### Por decidir
- Si un solo usuario sin compartir usa el relay o solo su dispositivo.
- Cuotas, abuso y borrado de espacios abandonados.
- Nombres en los comentarios (autodeclarados) y qué pasa con roles, OK e historial.
- Eventos y asistencia: fuera (datos personales).

## Pendientes ya conocidos

- Esquema de presentaciones: iconos, énfasis dentro del texto, bloques fusionables, agenda enlazada. Ver «Pendiente» en [`ESQUEMA.md`](packages/deck-core/ESQUEMA.md).
- Revisar si el README sigue diciendo bien que el nombre del espacio y el rol se editan solo por CLI.

## Antes de desplegar el rol agente

1. `wrangler d1 migrations apply <base> --remote` (migración `0009`) **antes** del deploy.
2. `npm run pins -- add "Claude" --agent --remote` y guardar el PIN fuera del repo.

## Imágenes y tablas en el editor (pendiente de revisar en el navegador)

- [x] Tablas simples e imágenes adjuntas en el editor, el limpiador, la página y la guía de formato (README, «Imágenes y tablas en documentos»). Migración `0021` aplicada en remoto el 2026-12-10 en las dos instancias.
- [ ] Probado a mano (2026-12-22). **Falta:** editar el texto alternativo de una imagen ya puesta; limpiar imágenes huérfanas (se suben antes de guardar y no se borran si se quitan del texto); **SVG inline** (hoy solo como adjunto; el inline exige un sanitizador de SVG real y un nodo propio en el editor y la página; *disparador:* necesitar que el diagrama herede los colores del tema o que su texto se pueda comentar); que el agente suba imágenes por UTCP (el permiso ya lo permite, falta la herramienta). *Disparador:* la guía que se va a subir.

## Plan: líderes de eje crean y gestionan contenido (2026-12-11)

Meta: quien cuida una etiqueta (un eje) crea documentos y presentaciones de su eje sin ser admin. El repo es público: nada que nombre a un grupo concreto. Se hace por partes, probando entre una y otra; **la migración remota y el despliegue los pide Quique**.

- [x] 1. Permiso `label:content` («Gestionar los documentos») en los roles de etiqueta. Quien lo tiene crea un documento desde la página de la etiqueta y nace con ella: el borrador guarda `label_ids` (migración `0029`, aditiva; aplicada en remoto 2026-12-11) y se aplican al publicarlo, con su fila en el historial (`labels`). Se vuelve a revisar el permiso al publicar. `LabelDetail.canManageContent`; la hoja de «Nuevo documento» recibe `labelId`.
- [ ] 2. Subir Word, Markdown y JSON (hoy solo admins) para quien tiene `label:content`, y presentaciones.
- [x] 3. Quién puede editar cada documento (2026-12-11). **Solo se restringe la edición** (todas las personas siguen leyendo todo). Migración `0030_document_editors.sql` (aditiva; aplicada en remoto 2026-12-11): `document_editors (document_id, kind person|label, ref_id)`. Edita un documento publicado: un admin, quien lo creó (`documents.created_by`), las personas elegidas, y quien tiene `label:content` en una etiqueta elegida. La lista la cambia quien lo creó o un admin (`PUT /api/admin/documents/:id/editors`, `GET /api/documents/:id/access`); cada cambio deja una fila `editors` en el historial (con el antes y el después, por nombre). Un documento nuevo con etiquetas deja esas etiquetas como editoras. Quien edita usa el mismo flujo de borrador y publicación (sin forzar; si el documento cambió debajo, descarta y vuelve a empezar), y ve en «Mis borradores» los de lo que puede editar. Web: «Editar» en el menú del documento; el editor se abre según lo que diga el servidor, no por ser admin. En el editor, arriba, van «Datos» y «Configuración» («Quién puede editar»); el índice lateral queda solo junto al «Contenido». Quién y cuándo creó y editó por última vez sale en el detalle del documento (línea «Creado por», que abre las versiones: con foto de la persona, día y hora, y la fila de creación). Al tocar a una persona, en cualquier parte, se abre la misma hoja (imagen, nombre, rol y etiquetas con su rol: `GET /api/people/:id`).
- [x] Presentaciones con la misma regla de editores y creación desde la etiqueta: hecho (migraciones `0038` y `0039`); probado a mano, aprobado y con las pruebas de la web al día (2026-12-22).
- [ ] 4. Reemplazar por archivo, archivar y etiquetar un documento ajeno siguen siendo de admins (el editor de arriba cubre cambiar el contenido). Decidir si quien edita puede archivar o etiquetar.
- [x] Migraciones `0029` y `0030` aplicadas en remoto y código desplegado en las dos instancias (2026-12-11, `007fd9c`).
- [x] Probado a mano (2026-12-22).

## Ajustes de UI del detalle y la etiqueta (2026-12-11)

- [x] Desplegado en las dos instancias (`33ce733`, sin migraciones): documento con tabs Contenido / Tareas (`?seccion=tareas`, reutiliza `TasksTab` con `documentId`; ahora vive en `task/components`), una sola línea de autoría, barra con «Editar» e «Imprimir» y menú de usuario solo de cuenta, tarjetas con etiquetas por grupo (máx. 2 líneas) y descripción a 2 líneas, «Editar» de la etiqueta en el header, cabecera de etiqueta y documento con el mismo ritmo (`--page-header-gap`), hoja de persona con bordes.
- [x] Esquema: el título del documento es obligatorio y la descripción admite máx. 200 caracteres (core, worker, guía de importación y editor). **Ojo:** un documento ya publicado con descripción más larga no se podrá guardar ni publicar hasta acortarla.
- [ ] Botón «Llamada» quitado de la barra del documento (`onCall` sigue en `TopBar`); falta decidir cómo funciona y reconectarlo.
- [ ] En la pestaña Tareas sigue el «Doc / Inicio ⌄» de la barra; decidir si se oculta.
- [ ] Imprimir solo imprime la pestaña visible (la lista de tareas ya no sale al pie).
- [x] Probado a mano en producción (2026-12-11): OK.

## Plan: herramienta UTCP `import_markdown` (2026-12-11; pedido de Quique vía la sesión «Guía SCRUM»)

Meta: subir un `.md` como borrador sin script externo. Hoy `save_document_draft` pide el documento ya estructurado; `import_markdown` convierte en el servidor con `markdownToDocument` de `packages/doc-import`.

Decisiones:
- Entrada `{ import: { markdown, documentId?, expectedRevision? } }` (el cuerpo va en un solo campo, `body_field: 'import'`). Sin `documentId`, el id sale del título. `expectedRevision` por defecto 0 (409 si ya hay borrador).
- Mismo permiso `documents:draft` y mismas reglas que `PUT /admin/documents/:id/draft` (revisión, quién crea o edita, validación de esquema).
- **Sin flag `publish`**: publicar sigue siendo `publish_document` (exige la `revision` y no admite forzar; mezclarlo con la conversión quitaría ese control).
- Imágenes: se suben antes con `upload_image` y el `.md` cita `![alt](/api/images/<id>)`; `sanitizeSectionHtml` deja pasar solo ese patrón y descarta el resto.
- Devuelve `{ …borrador guardado (revision), documentId, warnings }`.
- `doc-import` se importa por un subpath nuevo `@colaboradocs/doc-import/markdown` (solo `marked`; así el Worker no arrastra `mammoth`).

Hecho en el árbol, **sin validar ni commitear**:
- [x] `review-worker/src/document/admin.route.ts`: handler del PUT extraído a `putDraft(c, routeId, body)`; nueva `POST /admin/documents/import-markdown` (usa `idFromTitle`).
- [x] `review-worker/package.json`: dependencia `@colaboradocs/doc-import`; `doc-import/package.json`: export `./markdown`.
- [x] `review-worker/src/utcp/tools/document.tools.ts`: herramienta `import_markdown`.

Falta:
- [x] (escrita, sin correr) Prueba en `review-worker/test/utcp.test.ts` (antes del bloque «El tipo y los datos de personas…»): import sin id → 200 con `documentId: 'guia-de-prueba'`, `revision: 1`; el borrador lleva `<img src="/api/images/0a1b2c3d-4e5f">` y no la imagen externa; segundo import sin revisión → 409; markdown vacío → 400.
- [x] README (línea del manual UTCP): `import_markdown` añadido.
- [x] Permiso de la ruta nueva añadido a `ADMIN_ROUTES` (`review-core/permissions.utils.ts`, `documents:draft`); bundle del Worker (`wrangler --dry-run`) sin `mammoth`.
- [x] `npm install`, biome, tsc y vitest (`review-core`, `review-worker`, `doc-import`) verdes (2026-12-11).
- [x] Commiteado y pusheado (4085f71); **el despliegue lo pide Quique** (ambos nodos con `telar/scripts/deploy.mjs`). Al terminar, avisar a la sesión «Guía SCRUM para equipo no técnico» (la guía se sube con la herramienta; no tocar su guía).

## Plan: avisos de cambios e hilos con un agente (2026-12-17)

Meta: quien coordina comenta y etiqueta a `@claude`; una sesión concreta se entera y responde en el mismo hilo. Base para colaboración en vivo.

### 1. Hilos que sobreviven a la edición
- [x] Al publicar o reemplazar, comparar bloques de la versión anterior y la nueva, por sección (`documentBlocks`, sin DOM, con prueba de paridad contra `buildProse`).
- [x] Mover el hilo al bloque más parecido, solo sobre un umbral; si hay duda, queda huérfano. El aviso del editor ya no cuenta los hilos que se mudan.
- [x] Los OK no se mueven: aprobaban el texto anterior.
- [x] Hilos huérfanos visibles en la lista de notificaciones (mientras sigan sin resolver o sin leer).

### 2. Comentarios para el agente (consultando)
- [x] `GET /api/comments?since=`: comentarios nuevos de todos los documentos, con cursor sin pérdidas.
- [x] En claude-comments (rama `colaboradocs-source`): fuente nueva que consulta cada 5–10 s, con dispositivo fijo para el PIN del agente.
- [x] Dispara solo con `@claude` o `@claude/<sesión>` escrito por autores permitidos (lista en configuración local).
- [x] El hilo queda en la sesión que lo recibe; sin sesión abierta, queda pendiente.
- [x] La respuesta se publica por la API como el agente, sin repetirse al reintentar.
- [x] Mapa local documento → carpeta de proyecto para un `@claude` sin sesión.
- [x] Probado en local con una sesión real; la API está desplegada (2026-12-17).
- [x] Agnóstico de la entidad: `GET /api/comments` trae documentos y tareas con `entity`; `GET /api/comments/:id/thread` y `POST /api/comments/:id/replies` van solo por el id. Una entidad nueva se declara en `review-worker/src/comment/comment.entities.ts`.
- [x] Varios servicios en un daemon, cada uno con su cursor, y `session` para atarlo a una sesión por título.
- [ ] Falta: PIN del agente por instancia para escuchar producción; pruebas propias de varios servicios y de `session`.
- [ ] Varios agentes: mostrar en la respuesta qué sesión contestó; avisar en el hilo si la sesión mencionada no está.

### 3. Avisos en vivo
- [x] Un Durable Object por instancia, WebSocket con hibernación; binding opcional.
- [x] Evento sin contenido: `{ type, documentId }`.
- [x] Ticket de un solo uso para conectar, igual para web y daemon.
- [x] La web vuelve a pedir lo que cambió; el daemon consulta al instante y deja el sondeo de respaldo.
- [x] Indicador «Claude está escuchando» y presencia: quién está conectado en la plataforma y quién ve cada documento (caras con tooltip, hoja «Viendo este documento»/«Conectados», cuadrito verde en Configuración → Personas). El agente cuenta solo con una sesión escuchando (`listening`). Fuente intercambiable en `shared/presence`; caduca a los 75 s. Probado en local con personas reales (2026-12-18); sin desplegar.
- [x] Desplegado con su configuración (2026-12-17); canal en vivo probado en producción (2026-12-22).

### 4. Notificaciones (2026-12-17)
- [x] Leído por persona y por hilo, en la base (migración `0033`); contador de sin leer en el encabezado.
- [x] Lista con «Sin leer» y «Sin resolver»; incluye los hilos huérfanos.
- [x] Probado a mano (2026-12-22). Las presentaciones abren su página, no el hilo.

### 5. Un solo comentario para todo (2026-12-17)
- [x] Una tabla `comments` (migración `0037`, **no aditiva**: se ensayó sobre una copia de cada base antes de aplicarla).
- [x] Un solo bloque de interfaz (`CommentSection`) en documentos y tareas: respuestas en árbol, editar, resolver, en vivo.
- [ ] La campana todavía difiere: en documentos avisa por hilo; en tareas, por tarea.
- [ ] «Seguir documento», y resaltar el bloque que cambió.

### 6. Cabecera en islas de acción (2026-12-18)
- [x] Una sola barra (`IslandBar`) en home, documento, etiqueta, presentación, configuración y los dos editores: volver, título y acciones en bloques (`ActionIsland`) con las variables del tema (cuadrados, sombra), acción principal (`PrimaryAction`, sin texto en móvil) y menú ⋯.
- [x] Título pequeño en la barra solo tras ~200 px de scroll en las páginas con título grande.
- [x] Presencia abajo a la derecha (`PresenceDock`); barra de formato del editor flotante, sin fondo.
- [x] Home: una sola lista por última edición (`updated`); el tipo es solo un filtro.
- [x] Título de la barra en una línea (`TextMarquee`); el estado del editor vive en el menú ⋯, con un punto (`AttentionDot`, ya en `@enrique/ui` 0.18.0) que avisa de cambios sin guardar.
- [x] Blur progresivo bajo la barra (capas, `BLUR_LAYER_COUNT`) y barra pegada al borde con `env(safe-area-inset-top)`; PWA con `apple-mobile-web-app-status-bar-style: black-translucent` (las instalaciones previas lo toman al reinstalar).
- [ ] Pasar a la barra nueva los esqueletos de carga y la barra de error del documento (`DocumentBar`).
- [ ] Mover `ActionIsland`/`IslandBar` a `@enrique/ui`.
- [ ] Editar en el lugar, sin vista de edición, y luego varias personas a la vez: primero una persona con sección editable, después reserva por sección con el canal en vivo; CRDT solo si hace falta.
- [ ] Sin Configuración/Salir en el menú ⋯ del documento si hay botón volver (solo en la home); revisar si molesta.

### Fuera de alcance
Edición simultánea (CRDT), cursores, autocompletar menciones, hilos de presentaciones en el paso 1.

### Orden y despliegue
Un commit por paso. Migraciones y despliegue solo cuando se pidan.
