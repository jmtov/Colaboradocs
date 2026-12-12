# @colaboradocs/review-ui

Componentes Solid para revisar un documento: puerta de PIN, comentarios por bloque con respuestas, OK por bloque. **No saben nada del documento ni del diseño de la app**: la app aporta el contenido y los tokens CSS. Se consume como código fuente (sin build propio): la app host lo compila.

## Uso mínimo

```tsx
import { BlockLayer, PinGate, ReviewProvider } from '@colaboradocs/review-ui';

<ReviewProvider documentId="mi-doc">
  <PinGate title="Mi documento">
    <BlockLayer>
      <p data-block-id="intro-1a2b3c">Un párrafo revisable.</p>
    </BlockLayer>
  </PinGate>
</ReviewProvider>
```

| Export | Qué hace |
|---|---|
| `ReviewProvider` (`documentId?`, `roleField?`) | Crea el store y lo pone en contexto. La sesión es del **espacio** (`localStorage`, claves `review:session` y `review:device`): cambiar de documento no vuelve a pedir el PIN. `documentId` es el documento abierto, o nada en la home; cambia en caliente. Las sesiones de cuando eran por documento (`review:<id>:session`) se descubren y adoptan solas, para no pedir el PIN otra vez ni gastar un dispositivo más. Sondea cada 30 s con la pestaña visible: el documento abierto, o la lista de documentos en la home. |
| `useReview()` | El store: `session`, `snapshot`, `documents` (`DocumentListItem[]`, para la home), `status` (`idle\|loading\|ready\|error`), `notice`, `login`, `logout`, `refresh`, `addComment`, `deleteComment`, `setResolved`, `toggleApproval`, `flash`, más `fetchContent(id)` (el contenido de un documento), `loadDocuments`, `publishDocument`, `archiveDocument` y `saveSpace` (admins; devuelven `{ ok }` o `{ ok: false, message, details }`). Para el borrador (admins): `fetchDraft(id)` (`null` si no hay), `saveDraft(content, expectedRevision)`, `discardDraft(id)` y `publishDraft(id, { expectedRevision, force? })`, que devuelven `{ ok: true, value }` o `{ ok: false, code, message, details }` (`code` = `conflict` o `draft_stale` deja decidir qué ofrecer). Solo dentro de un `ReviewProvider`. |
| `PinGate` (`title`, `hint?`) | Muestra sus hijos solo con sesión; si no, pide el PIN. |
| `BlockLayer` | Envuelve el contenido: tocar un bloque abre la barra Comentar / OK; cada bloque muestra dos pastillas que son botones: «✓ n» abre la hoja de quién dio OK y cuándo (`ApprovalsSheet`, con la fecha de cada OK que trae `BlockApproval.createdAt`) y «n hilos» abre los comentarios del bloque en una hoja inferior. |
| `BottomSheet` | Hoja inferior reutilizable, sobre `<dialog>`. **Entra y sale deslizándose desde abajo** (500 ms, curva `cubic-bezier(0.32, 0.72, 0, 1)` de las hojas de iOS; se ajustan con `--sheet-duration` y `--sheet-ease`). Para poder animar la salida, al cerrarse el diálogo y su contenido siguen puestos hasta que termina la transición; Escape no cierra por su cuenta sino que pide cerrar (`onClose`) para que salga animada. **Al empezar a salir deja de ser modal** (`close()` + `show()`): un `<dialog>` modal deja inerte el resto de la página y eso no se arregla con `pointer-events`, así que mientras se anima la página ya responde; el fondo oscuro se desvanece con una sombra grande (sin `::backdrop`) y el foco vuelve a quien abrió la hoja. Necesita `--z-fixed` (la hoja es `position: fixed` con ese `z-index`). Con «reducir movimiento» no hay deslizamiento. |
| `OverlayProvider`, `useOverlay()` | **Único punto de montaje de las hojas.** `ReviewProvider` ya lo incluye. `useOverlay().sheet(Componente, props)` abre una hoja y resuelve con lo que pase a `close(resultado)` (o `undefined` si se cierra con Esc, fondo o arrastre); `isOpen()` dice si hay alguna abierta. La hoja se monta al abrir y se desmonta al cerrar (tras su salida animada): nace limpia, sin banderas `open` repartidas. Las hojas se apilan. El componente recibe `SheetLayerProps` (`open`, `onClose`, `close`) y dibuja su propio `BottomSheet`. |
| `ConfirmSheet` | Hoja de confirmación (`title`, `message`, `confirmLabel`, `danger?`) para `overlay.sheet`: resuelve `true` o `false`. |
| `ActionMenu` (`label`, `items`, `note?`) | Tres puntos con un menú de acciones con ícono (popover nativo). `openAfterMenuCloses` se exporta aparte: abrir una hoja modal justo cuando un popover se cierra es frágil, así que espera a que termine. |
| `AccessPanel` | Contenido de la página de accesos para admins (la app lo enmarca): lista (nombre, rol, dispositivos, toggle de admin) y menú por fila (editar rol, restablecer dispositivos, regenerar PIN, eliminar, con confirmación). Las acciones de cada fila van en un menú ⋮ con íconos (`ActionMenu`): «Editar» abre una hoja, y «Regenerar PIN» y «Eliminar» piden confirmar con `ConfirmSheet`. «Agregar persona» abre una hoja (`useOverlay().sheet`); el PIN nuevo se muestra una sola vez con botón de copiar. Montarla solo si `me.isAdmin`; el servidor valida igual. Estado en `useReview().access`. |

## Contrato con el contenido

- Cada bloque revisable lleva **`data-block-id`**. Genera los ids con `assignBlockIds` de `@colaboradocs/review-core` (no a mano), y deben cumplir `/^[a-z0-9-]{1,100}$/`.
- Lo que no debe seleccionar un bloque al tocarlo (enlaces, citas, términos del glosario) lleva **`data-interactive`**. Enlaces y botones tampoco seleccionan.
- Un bloque = una unidad (párrafo, viñeta, definición). Al tocar, se toma el `data-block-id` **más cercano** hacia arriba (`closest`), así que no anides bloques.

## Tokens CSS que la app debe definir

`--bg`, `--fg`, `--muted`, `--line` (todos los bordes; también el color de la sombra del botón), `--ok`, `--ok-bg`, `--warn`, `--font-mono`, `--font-size-xs`…`--font-size-lg`, `--z-fixed`, `--danger` (acciones destructivas), `--tint`. Sin ellos los componentes se ven rotos; no hay valores por defecto. Es lo primero a revisar si «se ve raro» en una app nueva.

## Espacio y rol

`fetchSpace()` (exportada) pide `GET /api/space` sin sesión: sirve para el título de la puerta del PIN. Su `roleField` se pasa a `ReviewProvider`.

## Rol configurable

`ReviewProvider roleField={{ label: 'Municipio', format: 'Representante {value}' }}`. `label` nombra el campo en formularios; `format` solo cambia cómo se **muestra** en la lista de accesos (el valor guardado es «La Ceja»). En comentarios e insignias se muestra el valor corto. Sin `roleField`: «Rol», tal cual.

## API

`src/api/review.api.ts` habla con `/api` (ruta fija, mismo origen). En desarrollo la app host hace proxy a `wrangler dev`. Los tipos vienen de `review-core`.

## Copias sin conexión

Lectura sin red, sobre el módulo `cache` de `@enrique/offline-kit` (IndexedDB; en pruebas, memoria). `createReviewApi({ snapshots })` lee del servidor y, si falla por red, usa la copia local (`copySavedAt` en el store dice de cuándo es). Qué se guarda:

- **Siempre:** mis tareas (`tasks:mine`) y la lista de documentos (`documents`).
- **Solo si la persona lo descargó** (`keep: 'if-downloaded'`): contenido, revisión, tareas e imágenes de un documento; comentarios de una tarea. Leer con red refresca esa copia; leer algo no descargado no deja nada.
- **Marcas:** `createDownloadsStore` (`review.downloads`) lleva un registro `download:<tipo>:<id>` por elemento descargado (título, imágenes, fecha). `api.downloadDocument` / `downloadTask` guardan y **verifican** que quedó guardado (un almacén lleno falla en silencio al escribir). Quitar borra la copia y las imágenes que ningún otro documento descargado use.
- **Claves:** `<id de la persona>:<clave>`; una persona no lee lo de otra en el mismo dispositivo. Cerrar sesión o un 401 vacían todo el almacén.
- Si el navegador ya sabe que no hay red (`navigator.onLine === false`), no se intenta el `fetch`: se lee la copia de inmediato.
- Lo demás (acceso, personas, avatares, etiquetas) no se guarda: sin red degrada (iniciales, listas vacías) sin romper. `run()` avisa «Sin conexión: el cambio no se guardó.» cuando una escritura falla por red.

## Escribir sin conexión

La cola es el módulo `outbox` de `@enrique/offline-kit` (genérica: operaciones persistentes con id estable, orden, reintento y estados); aquí se le dice qué enviar y qué significa cada error. `createSyncStore` (`review.sync`) la envuelve:

- **Qué se encola** (`SyncOp`): cambios simples de tarea (`isQueueableTaskPatch` en review-core: estado, título, descripción, fecha, bloqueo), comentarios de tarea, comentarios de bloque y OK de bloque. Asignar, etiquetas, documento, crear y borrar necesitan al servidor y fallan sin red.
- **Primero directo, cola si no llegó:** con red la escritura va directa (con `Idempotency-Key`); si falla por red (o el navegador dice que no hay), se guarda en la cola **con la misma clave**, así que si la petición sí llegó el reenvío no se repite. Con algo ya esperando sobre lo mismo (la misma tarea, el mismo OK) lo nuevo va detrás aunque haya red, para no adelantarse.
- **Se ve ya puesto:** `tasks.tasks()` y las demás listas superponen los cambios pendientes (`applyTaskPatch`); `snapshot()` superpone comentarios y OK (`applyPendingToReview`; un comentario pendiente lleva por id el de su entrada). `tasks.isPending(id)` y `tasks.pendingComments(taskId)` dicen qué espera.
- **Versión:** el primer cambio de una tarea en la cola lleva `expectedVersion` (la que vio quien cambió); los siguientes van encima del suyo y no la llevan. Con red, un cambio directo sigue siendo «el último gana».
- **Veredictos** (`judge`): sin red, 5xx y 401 se reintentan (la cola se detiene para conservar el orden); 409 → `conflict` con la tarea vigente en `detail`; 400, 403 y 404 → `rejected` con el motivo (`describeSyncRejection`). Rechazar una operación retiene las siguientes del mismo objeto.
- **Cuándo se vacía:** al guardar (si el navegador no sabe que está sin red), al volver la red (`online`), al volver la app a primer plano, al abrir y al ingresar con el PIN. Sin temporizadores.
- **Sesión:** cerrar sesión a propósito borra la cola; que la sesión venza (401) la conserva y se envía al volver a ingresar la misma persona. La cola se separa por persona (`scope`).
- **Comentario sobre un bloque que cambió:** el id del bloque depende de su texto, así que un comentario escrito sobre una versión anterior queda como huérfano con su `blockExcerpt` (como si se hubiera hecho con red); el servidor no lo rechaza.

## Reglas

- **Imports relativos** dentro de `src/`, no `@/`: el alias rompe al consumir el paquete desde otra app.
- Textos de interfaz en español, escritos en los componentes (`ThreadSheet`, `PinGate`, `store/review.messages.ts`). No hay capa de i18n.
- Los errores de login se traducen en `store/review.messages.ts`; si agregas un `ApiErrorCode`, agrega su mensaje.
- Un 401 en cualquier llamada cierra la sesión y avisa («Tu acceso ya no es válido»).

## Probar

```
npm test -w @colaboradocs/review-ui
```
Las pruebas cubren sesión, mensajes y tiempos (utilidades puras); los componentes no tienen pruebas de DOM.
