# Diseño

Reglas de interfaz de la app. Las de código están en [CONVENTIONS.md](CONVENTIONS.md); aquí, cómo se ve y cómo se usa.

## Listados

Cualquier listado lleva, en una misma barra sobre la lista (`ListFilter` en `apps/web/src/shared/ui/ListFilter`):

- **Buscador.**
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
- **Formularios de entidad** (tarea, etiqueta, grupo…): el formulario (`XxxForm`) no sabe dónde se muestra; la hoja (`XxxFormSheet`, sobre `FormSheet`) es solo su marco. Así, mostrarlo en una pantalla es cambiar el envoltorio. Comparten `useForm`: el botón de guardar **nunca se deshabilita**; al pulsarlo, cada campo inválido se pone en rojo con su mensaje y el cursor va al primero; un fallo del guardado (servidor, red, permiso) sale en una caja roja del formulario y la hoja **no se cierra**.
