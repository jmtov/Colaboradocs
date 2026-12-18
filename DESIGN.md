# Diseño

Reglas de interfaz de la app. Las de código están en [CONVENTIONS.md](CONVENTIONS.md); aquí, cómo se ve y cómo se usa.

## Cabecera

Una sola barra de «islas de acción» (`IslandBar`), igual en todas las rutas:
- Volver a la izquierda (si no es la home), título suelto al lado; en páginas con título grande aparece en la barra solo al pasar ~200 px de scroll.
- A la derecha, un bloque (`ActionIsland`) con la acción principal (`PrimaryAction`, p. ej. «Editar»; solo ícono en móvil) y el menú ⋯. En la home: notificaciones y la cuenta.
- Los bloques son cuadrados, con sombra y las variables del tema; sin colores ni radios propios. La barra se desvanece sobre el contenido (`--fade-under-islands`).
- Quién está conectado va abajo a la derecha (`PresenceDock`), no en la barra.
- La barra de formato del editor es también un conjunto de islas, sin fondo, pegada bajo la cabecera (`--island-bar-height`).

## Listados

Cualquier listado lleva, en una misma barra sobre la lista (`ListFilter` en `apps/web/src/shared/ui/ListFilter`):

- **Buscador** (`SearchInput` de `@enrique/ui`).
  - En las listas de contenido que crecen sin tope (documentos, presentaciones, tareas, personas) va **siempre**, aunque hoy haya pocos elementos: no debe aparecer de golpe cuando crezcan.
  - En las listas acotadas (etiquetas, grupos) va cuando hay **más de 5** elementos. Se cuenta el total de la lista, no los resultados: si no, el buscador desaparecería justo al filtrar.
  - En las que tienen un tope bajo y fijo (los dispositivos de un perfil, 3) no va.
- **Filtros**, cuando haya por qué filtrar (tipo, etiqueta, estado…): un botón que abre una hoja. El filtro puesto se ve como un botón que lo quita.
- **Botón para agregar** una entrada nueva, cuando se pueda (según los permisos de quien mira), al final de la barra.

Con un filtro o una búsqueda puesta, la barra dice cuántos hay («2 de 9») debajo del campo, para que al escribir no se mueva. Si nada coincide, la lista lo dice («Ninguna etiqueta coincide.»).

Los filtros y el botón de agregar no dependen del umbral del buscador.

## Formularios

- **Nada abre el selector del navegador:** no se usa `<select>`. Elegir uno o varios elementos de una lista (personas, documentos, etiquetas, grupos, estados, tipos…) es siempre una fila (`ItemSelectField`) que resume lo elegido y abre un **bottom sheet** (`SelectSheet`): título, descripción opcional, buscador con más de 5 elementos, lista con grupos, casilla si son varios y visto a la derecha si es uno, y cada elemento con título, descripción, etiqueta e ícono opcionales. Se ve igual en todas partes, con pocos o con muchos elementos.
- Desde esa lista se puede **agregar** un elemento más (abre el formulario de la entidad, que a su vez puede abrir otras hojas) y, si quien mira puede, **editar o borrar** cada uno con su botón de opciones.
- Cerrar el sheet sin guardar no cambia nada.
- **Conjuntos de campos** (`Group` y `FieldRow`, de `@enrique/ui`): así se compone cualquier bloque de campos, en formularios, hojas y páginas de edición.
  - Un **grupo** es: un título opcional (`SectionTitle`: mono, mayúsculas pequeñas, apagado), una **caja** con filas y una **nota** opcional debajo. Nada más; sin cajas dentro de cajas.
  - Una **fila** (`FieldRow`) es «etiqueta a la izquierda, valor a la derecha», con el texto del valor alineado a la derecha y alto mínimo de 2.75rem. Para elegir de una lista, `ChoiceRow`/`ItemSelectField`; para un texto de varias líneas (descripción, definición, referencia), `TextAreaRow`: crece solo con las líneas, sin tirador ni ancho ajustable, y la etiqueta queda a la altura de la primera línea.
  - La **nota** (`hint`) explica el grupo entero, no un campo; es una frase, sin título, y lleva el mismo margen lateral que las filas (`--space-4`) para que su texto quede alineado con las etiquetas. Los errores son de cada fila: se despliegan bajo ella y tiñen la fila.
  - Entre grupos de una misma sección va `--space-5`; entre secciones (cada una con su `SectionTitle`), `--space-6`. El título queda más cerca de su caja que la nota de la suya. Para separar partes grandes de una página (datos / contenido) se usa una línea de borde a borde de la pantalla, no del contenedor.
  - Todo valor visual sale de las variables (`--space-*`, colores con nombre); un `SectionTitle` nunca se vuelve a escribir a mano.
- **Formularios de entidad** (tarea, etiqueta, grupo…): el formulario (`XxxForm`) no sabe dónde se muestra; la hoja (`XxxFormSheet`, sobre `FormSheet`) es solo su marco. Así, mostrarlo en una pantalla es cambiar el envoltorio. Comparten `useForm`: el botón de guardar **nunca se deshabilita**; al pulsarlo, cada campo inválido se pone en rojo con su mensaje y el cursor va al primero; un fallo del guardado (servidor, red, permiso) sale en una caja roja del formulario y la hoja **no se cierra**.
