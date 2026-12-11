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
- **Borradores de presentaciones con autor y revisión**, como los de documentos. Sin eso el agente solo guarda sobre un deck existente y puede pisar un borrador ajeno, y no se le puede dejar publicar decks. *Disparador:* querer que el agente publique presentaciones.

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
- [ ] Descripción de tareas y tareas sin asignado: migraciones 0016 y 0017 (esta reconstruye `tasks`: respaldo antes) aplicadas solo en local; falta remoto (con respaldo) y probar a mano el editor (barra, enlace, listas) en navegador y celular.
- [ ] Tareas sin fecha, tomarla/reasignar e historial (migraciones 0018 y 0019, solo en local; 0018 reconstruye `tasks`: respaldo antes). `due_date` acepta NULL (grupo «Sin fecha»). Asignársela a sí misma: cualquiera; pasarla a otra persona o dejarla sin asignar: quien la tiene (sin asignado, quien la creó) o un admin; crear ya asignada a otra sigue siendo de admins. Cada cambio escribe filas en `audit_events` (campo, antes, después, quién, cuándo; también `created` y `deleted`, que sobreviven al borrado). **Falta:** endpoint y pantalla del historial (`GET /api/tasks/:id/history`; la tabla es `audit_events`, con `entity_kind`), y la «planeación» donde ver las tareas sin fecha (hoy solo el grupo «Sin fecha» de la lista y las columnas).
- [ ] **Crear documentos (regla C)**: hecho y probado en local (permiso `documents:create`, `document_drafts.created_by` en la migración `0020`, borradores y publicación acotados por autor, «Nuevo documento» y «Mis borradores» en la home; `/` ya no salta al único documento). Se rompió el código a propósito en 5 puntos (empezar con id ocupado, tocar borrador ajeno, publicar con documento existente, filtrar la lista, la ruta) y falló la prueba correcta; la mutación de `force` sobrevive porque la ruta lo vuelve a comprobar (hay prueba unitaria aparte). **Falta:** migrar `0018`–`0020` en remoto; prueba web de la lista «Mis borradores»; historial de borradores guardados (hoy solo se registra crear, publicar y archivar); que el autor reemplace uno suyo ya publicado con confirmación (decidido dejarlo fuera); crear con `id` generado por el servidor (hoy lo elige la persona y se rechaza si choca).
- [ ] **Selector unificado** (`shared/ui/SelectSheet` + `ItemSelectField`): título, descripción, buscador (más de 5), grupos, check (única) o casilla (múltiple), «agregar» recursivo (`create.run` devuelve el elemento creado), modo al tocar o con confirmación. Ya lo usan el formulario de tareas (responsable, etiquetas, documento), «Reasignar» y los filtros de tareas; `DocumentPickerSheet` se borró. **Falta:** migrar el resto (`ChoiceSheet`/`ChoiceRow` en los filtros de documentos y presentaciones, `LabelsSheet`/`LabelPicker`, `OptionSheet`, `PersonSheet`, `PeopleSheet`, `SourceSheet`; el grupo dentro de `LabelSheet`) y borrar los viejos al migrar el último; ver el look en el navegador.
- [ ] Probar la web a mano en el navegador y en el celular (solo hay pruebas automáticas).

### Despliegue

Por instancia, **migrar antes del deploy**: `wrangler d1 migrations apply <base> --remote`, con respaldo previo. Es retrocompatible (columnas con valor por omisión y `done` sigue funcionando), así que una instancia sin migrar no se rompe mientras no se despliegue el código nuevo.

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

- [x] Migrar y desplegar: `0023` y el código (`dcd9de6`) en Pacto y Juntanza el 2026-12-10, primero Pacto y luego Juntanza, con respaldo antes (`<nodo>/colaboradocs/backups/*-antes-de-0023-*.sql`) y comprobación en verde. Sin pasos de por medio: solo `0023` estaba pendiente.
- [ ] **Probar la web a mano** en el navegador y el celular: nadie la ha visto (la página, las hojas, el selector de responsables).
- [ ] Entrada a la página para quien no es admin: solo el detalle de una tarea. Las tarjetas de la home son enlaces, así que `LabelTags` no puede llevar enlaces dentro. Falta decidir dónde (un índice de etiquetas, o un acceso desde el filtro).
- [x] Capas de la web: `LabelPage` vive en `home/` (decidido 2026-12-10); no hace falta override de Biome.
- [ ] Las tareas de la página salen de «Equipo» (`scope=team`) y se filtran en el cliente; sin enlace a la tarea (no hay página de tarea).
- [ ] Confirmación al quitar al último responsable (decisión abierta de abajo): hoy no se pide.

### Decisiones abiertas

- Si quitarse a uno mismo la asignación (o quitar a quien responsable) debe pedir confirmación cuando deja la etiqueta sin responsable. Propuesta: sí, con aviso; no se bloquea.
- Qué permisos lleva cada rol de ejemplo al crearlo; los pone el admin, no hay roles sembrados.

## Cuando haya un disparador

- **Permisos por persona en la base de datos** (tabla de permisos y pantalla para asignarlos). *Disparador:* un segundo perfil con permisos distintos (un editor humano que guarda borradores pero no publica, o un segundo agente con otro alcance), o dar un permiso suelto sin hacer admin a alguien. El paso es cambiar de dónde salen los conjuntos del punto 1; las rutas no cambian.
- **Convertir la descripción de una tarea a HTML** (`review-core`, unas 40 líneas, escapando todo el texto del JSON ya validado). *Disparador:* un correo, una exportación o un resumen que lo necesite. No se hace HTML → JSON en el servidor: si entra HTML de fuera (pegar desde Word), lo resuelve Tiptap en el navegador.
- **Arrastrar tarjetas entre columnas** (vista «Columnas»): por estado cambia el estado; por etiqueta, la etiqueta (solo si lleva una; con varias, soltar es ambiguo); por fecha no aplica. Necesita alternativa por teclado y en el celular (el menú ⋮ «Pasar a…» ya cubre el estado). *Disparador:* que Quique lo pida; antes, organizar todo.
- **Crear y ver agentes desde `/accesos`.** Hoy solo por CLI (`pins add --agent`). *Disparador:* más de un agente o quien administre no usa el CLI.
- **Que el agente suba imágenes a un deck** (`PUT /admin/decks/:id/files/*`). Hoy no puede porque escribe directo sobre lo publicado. *Disparador:* decks con imágenes que el agente arma de principio a fin; antes, guardar los archivos junto al borrador.
- **Descartar borradores (`DELETE …/draft`) por el agente.** Hoy no, para no tirar el trabajo de un admin. *Disparador:* borradores que el propio agente crea y quiere rehacer; se limitaría a los suyos.

## Pendientes ya conocidos

- Esquema de presentaciones: iconos, énfasis dentro del texto, bloques fusionables, agenda enlazada. Ver «Pendiente» en [`ESQUEMA.md`](packages/deck-core/ESQUEMA.md).
- Revisar si el README sigue diciendo bien que el nombre del espacio y el rol se editan solo por CLI.

## Antes de desplegar el rol agente

1. `wrangler d1 migrations apply <base> --remote` (migración `0009`) **antes** del deploy.
2. `npm run pins -- add "Claude" --agent --remote` y guardar el PIN fuera del repo.

## Imágenes y tablas en el editor (pendiente de revisar en el navegador)

- [x] Tablas simples e imágenes adjuntas en el editor, el limpiador, la página y la guía de formato (README, «Imágenes y tablas en documentos»). Migración `0021` aplicada en remoto el 2026-12-10 en Pacto y Juntanza. SVG como adjunto, bloques de código y citas, y la herramienta UTCP `upload_image` (el agente sube un SVG como texto o una imagen en base64): hechos; migración `0022` (SVG) solo en local, falta remoto.
- [ ] **Falta:** probarlo en el navegador (nadie lo ha visto); editar el texto alternativo de una imagen ya puesta; limpiar imágenes huérfanas (se suben antes de guardar y no se borran si se quitan del texto); **SVG inline** (hoy solo como adjunto; el inline exige un sanitizador de SVG real y un nodo propio en el editor y la página; *disparador:* necesitar que el diagrama herede los colores del tema o que su texto se pueda comentar); imágenes de un `.md` (`![](x.svg)`) al importar. *Disparador:* la guía que se va a subir.
