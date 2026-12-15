import {
  MAX_TASK_BATCH,
  MAX_TASK_TITLE_LENGTH,
  TASK_STATUSES,
} from '@colaboradocs/review-core';
import { inputs, string, tool } from '../tool.utils';
import { DATE, OBJECT } from '../utcp.constants';
import type { JsonSchema, ToolEntry } from '../utcp.types';

/** Tareas, sus etiquetas y las personas a quienes asignarlas. */
export function taskTools(api: string): ToolEntry[] {
  const status = (description: string): JsonSchema => ({
    type: 'string',
    enum: [...TASK_STATUSES],
    description,
  });
  const labelIds = (description: string): JsonSchema => ({
    type: 'array',
    items: { type: 'string' },
    description,
  });
  const taskFields: Record<string, JsonSchema> = {
    title: string(
      `Qué hay que hacer (máx. ${MAX_TASK_TITLE_LENGTH} caracteres).`,
    ),
    dueDate: {
      type: ['string', 'null'],
      description: `Fecha límite, opcional: sin ella (o null) la tarea queda sin fecha, para planearla después. ${DATE}`,
    },
    assigneeId: {
      type: ['string', 'null'],
      description:
        'Id de la persona a quien se asigna (ver list_people). Sin esto, queda para el agente; null la deja sin asignar (pendiente de que alguien la tome).',
    },
    documentId: string('Id del documento del que cuelga (opcional).'),
    blockId: string('Id del bloque; solo con documentId (opcional).'),
    description: string(
      'Descripción en texto plano, opcional: párrafos separados por una línea en blanco; líneas que empiezan con «- » o «1. » son listas; «### Título» es una sección y «#### Título» una subsección (por ejemplo «### Criterio de aceptación»). Sin formato HTML.',
    ),
    labelIds: labelIds('Ids de etiquetas (ver list_labels); opcional, varias.'),
    status: status('En qué va: todo (por hacer, por omisión), doing o done.'),
  };
  return [
    tool(
      'list_people',
      'tasks:own',
      'Personas a quienes se puede asignar una tarea.',
      ['tareas'],
      {
        inputs: inputs({}),
        outputs: { type: 'array', items: OBJECT },
      },
      { url: `${api}/tasks/people`, http_method: 'GET' },
    ),
    tool(
      'list_labels',
      'tasks:own',
      'Etiquetas del espacio, cada una con su `description` (de qué trata; null si no tiene): las mismas sirven a tareas, documentos y presentaciones. Solo los admins las crean y renombran; el agente elige entre ellas.',
      ['tareas'],
      {
        inputs: inputs({}),
        outputs: { type: 'array', items: OBJECT },
      },
      { url: `${api}/labels`, http_method: 'GET' },
    ),
    tool(
      'list_tasks',
      'tasks:own',
      'Lista tareas. Con `scope: team`, las de todo el equipo (solo lectura); con `scope: all`, también las de todos; con `document`, las de ese documento. `label` y `status` filtran y se combinan con lo anterior.',
      ['tareas'],
      {
        inputs: inputs({
          scope: {
            type: 'string',
            enum: ['mine', 'team', 'all'],
            description: 'Por omisión, las del agente.',
          },
          document: string(
            'Id de un documento: sus tareas, de todas las personas.',
          ),
          label: string('Id de una etiqueta: solo las tareas que la llevan.'),
          status: string(
            'Uno o varios estados separados por coma (todo, doing, done): `todo,doing` son las que siguen abiertas.',
          ),
        }),
        outputs: { type: 'array', items: OBJECT },
      },
      { url: `${api}/tasks`, http_method: 'GET' },
    ),
    tool(
      'create_task',
      'tasks:own',
      'Crea una tarea, con fecha límite o sin ella, y la asigna a una persona (o a nadie).',
      ['tareas'],
      {
        inputs: inputs(
          {
            task: {
              type: 'object',
              properties: taskFields,
              required: ['title'],
            },
          },
          ['task'],
        ),
        outputs: OBJECT,
      },
      {
        url: `${api}/tasks`,
        http_method: 'POST',
        content_type: 'application/json',
        body_field: 'task',
      },
    ),
    tool(
      'create_tasks',
      'tasks:own',
      `Crea varias tareas de una vez (hasta ${MAX_TASK_BATCH}). Todo o nada: si una no es válida no se crea ninguna y el error dice cuál. Devuelve las tareas creadas, en el mismo orden.`,
      ['tareas'],
      {
        inputs: inputs(
          {
            batch: {
              type: 'object',
              properties: {
                tasks: {
                  type: 'array',
                  description: `Entre 1 y ${MAX_TASK_BATCH} tareas, con los mismos campos que create_task.`,
                  items: {
                    type: 'object',
                    properties: taskFields,
                    required: ['title'],
                  },
                },
              },
              required: ['tasks'],
            },
          },
          ['batch'],
        ),
        outputs: { type: 'array', items: OBJECT },
      },
      {
        url: `${api}/tasks/batch`,
        http_method: 'POST',
        content_type: 'application/json',
        body_field: 'batch',
      },
    ),
    tool(
      'update_task',
      'tasks:own',
      'Cambia el título, la fecha, el documento o las etiquetas de una tarea que creó el agente, o el estado (`status`, o `done`) de una que tiene asignada: el estado solo lo cambia quien la tiene. Pasarla a otra persona es de admins.',
      ['tareas'],
      {
        inputs: inputs(
          {
            id: string('Id de la tarea.'),
            changes: {
              type: 'object',
              properties: {
                done: {
                  type: 'boolean',
                  description:
                    'Atajo de status: true es done y false es todo; solo si la tarea es del agente.',
                },
                status: status(
                  'todo, doing o done; solo si la tarea es del agente. Con done tienen que coincidir.',
                ),
                labelIds: labelIds(
                  'Las etiquetas que queda llevando (ver list_labels): la lista completa; vacía las quita todas.',
                ),
                title: taskFields.title as JsonSchema,
                description: {
                  type: ['string', 'null'],
                  description:
                    'La descripción en texto plano (mismo formato que al crear), o null para quitarla.',
                },
                dueDate: taskFields.dueDate as JsonSchema,
                documentId: {
                  type: ['string', 'null'],
                  description:
                    'Asociarla a un documento publicado, o null para soltarla. Al cambiar de documento se suelta el bloque.',
                },
                blockId: {
                  type: ['string', 'null'],
                  description: 'Bloque del documento (opcional), o null.',
                },
                blockedReason: {
                  type: ['string', 'null'],
                  description:
                    'Marcarla bloqueada con el motivo (qué la frena, máx. 200 caracteres), o null para quitar el bloqueo; solo si la tarea es del agente.',
                },
                expectedVersion: {
                  type: 'integer',
                  description:
                    'Opcional, entero desde 1: la `version` de la tarea que se vio al leerla. Si alguien la cambió desde entonces, no se aplica nada y responde 409 `conflict` con la tarea vigente en `current`. Sin esto, el último cambio gana.',
                },
              },
            },
          },
          ['id', 'changes'],
        ),
        outputs: OBJECT,
      },
      {
        url: `${api}/tasks/{id}`,
        http_method: 'PATCH',
        content_type: 'application/json',
        body_field: 'changes',
      },
    ),
  ];
}
