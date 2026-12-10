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

- Cuando se puede elegir **uno o varios elementos de un listado** (documentos, etiquetas, personas…), el campo es una fila que resume lo elegido y abre un **bottom sheet con buscador y listado** (casillas si son varios). Así sirve con pocos y con muchos elementos, y se ve igual en todas partes. Ejemplos: `LabelsSheet` (etiquetas) y `DocumentPickerSheet` (documentos).
- Con 5 elementos o menos el buscador del sheet puede omitirse, con la misma regla de arriba.
- Cerrar el sheet sin guardar no cambia nada.
- Para elegir **uno** entre unas pocas opciones fijas (estado, responsable) basta un `<select>`.
