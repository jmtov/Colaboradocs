import {
  MAX_EVENT_DESCRIPTION_LENGTH,
  MAX_EVENT_NAME_LENGTH,
} from '@colaboradocs/review-core';
import { inputs, string, tool } from '../tool.utils';
import { DATE, OBJECT } from '../utcp.constants';
import type { JsonSchema, ToolEntry } from '../utcp.types';

/** Eventos (reuniones). A propósito, ninguna da nombres ni teléfonos de asistentes: agregar personas solo escribe. */
export function eventTools(api: string): ToolEntry[] {
  const fields: Record<string, JsonSchema> = {
    name: string(`Nombre (máx. ${MAX_EVENT_NAME_LENGTH} caracteres).`),
    date: string(`Fecha: ${DATE}`),
    time: string('Hora local HH:MM (24 h), opcional; vacía la quita.'),
    place: string('Lugar. Hace falta `place` o `link`.'),
    link: string('Enlace a la reunión virtual (http o https).'),
    description: string(
      `Texto plano, opcional (máx. ${MAX_EVENT_DESCRIPTION_LENGTH} caracteres).`,
    ),
    labelIds: {
      type: 'array',
      items: { type: 'string' },
      description: 'Ids de etiquetas (ver list_labels); la lista completa.',
    },
  };
  const body = { content_type: 'application/json', body_field: 'event' };
  return [
    tool(
      'list_events',
      'events:create',
      'Eventos con su id, fecha, hora, lugar, enlace, descripción, etiquetas y cuántas personas fueron invitadas y asistieron.',
      ['eventos'],
      { inputs: inputs({}), outputs: { type: 'array', items: OBJECT } },
      { url: `${api}/events`, http_method: 'GET' },
    ),
    tool(
      'create_event',
      'events:create',
      'Crea un evento. Quién marca asistencia y los invitados nuevos los pone un admin en la web; para traer invitados de otra reunión, invite_from_event.',
      ['eventos'],
      {
        inputs: inputs({ event: inputs(fields, ['name', 'date']) }, ['event']),
        outputs: OBJECT,
      },
      { url: `${api}/admin/events`, http_method: 'POST', ...body },
    ),
    tool(
      'update_event',
      'events:create',
      'Cambia un evento: solo lo que venga en `event`; lo demás se queda.',
      ['eventos'],
      {
        inputs: inputs(
          { id: string('Id del evento.'), event: inputs(fields) },
          ['id', 'event'],
        ),
        outputs: OBJECT,
      },
      { url: `${api}/admin/events/{id}`, http_method: 'PATCH', ...body },
    ),
    tool(
      'attach_to_event',
      'events:create',
      'Asocia a un evento un documento ya publicado o una presentación (ids de list_documents y list_decks).',
      ['eventos'],
      {
        inputs: inputs(
          {
            id: string('Id del evento.'),
            material: inputs(
              {
                kind: { type: 'string', enum: ['document', 'deck'] },
                id: string('Id del documento o de la presentación.'),
              },
              ['kind', 'id'],
            ),
          },
          ['id', 'material'],
        ),
        outputs: OBJECT,
      },
      {
        url: `${api}/admin/events/{id}/materials`,
        http_method: 'POST',
        content_type: 'application/json',
        body_field: 'material',
      },
    ),
    tool(
      'detach_from_event',
      'events:create',
      'Quita de un evento un documento o una presentación; no los borra.',
      ['eventos'],
      {
        inputs: inputs(
          {
            id: string('Id del evento.'),
            kind: { type: 'string', enum: ['document', 'deck'] },
            itemId: string('Id del documento o de la presentación.'),
          },
          ['id', 'kind', 'itemId'],
        ),
        outputs: OBJECT,
      },
      {
        url: `${api}/admin/events/{id}/materials/{kind}/{itemId}`,
        http_method: 'DELETE',
      },
    ),
    tool(
      'add_people_to_event',
      'events:create',
      'Invita a un evento a personas nuevas (hasta 50 por vez; todo o nada). Solo escribe: la respuesta dice cuántas se agregaron y cuántas se omitieron (ya estaban invitadas), sin nombres ni teléfonos. Una persona con un teléfono ya guardado se reutiliza, no se duplica. `consent` solo en true si quien te las dio confirmó que cada una autorizó guardar sus datos para esto; se registra a tu nombre.',
      ['eventos'],
      {
        inputs: inputs(
          {
            id: string('Id del evento (uno que creaste o puedes editar).'),
            guests: inputs(
              {
                people: {
                  type: 'array',
                  items: inputs(
                    {
                      name: string('Nombre completo.'),
                      phone: string('Teléfono celular de 10 dígitos.'),
                      neighborhood: string('Barrio o vereda.'),
                      municipality: string('Municipio.'),
                    },
                    ['name', 'phone', 'neighborhood', 'municipality'],
                  ),
                },
                consent: {
                  type: 'boolean',
                  description:
                    'true: cada persona autorizó guardar sus datos. Sin esto, no se guarda a nadie.',
                },
              },
              ['people', 'consent'],
            ),
          },
          ['id', 'guests'],
        ),
        outputs: OBJECT,
      },
      {
        url: `${api}/admin/events/{id}/people`,
        http_method: 'POST',
        content_type: 'application/json',
        body_field: 'guests',
      },
    ),
    tool(
      'invite_from_event',
      'events:create',
      'Invita a un evento a quienes estaban invitados en otro (sin marcar asistencia).',
      ['eventos'],
      {
        inputs: inputs(
          {
            id: string('Id del evento al que se invita.'),
            invite: inputs(
              { fromEventId: string('Id del evento de donde se traen.') },
              ['fromEventId'],
            ),
          },
          ['id', 'invite'],
        ),
        outputs: OBJECT,
      },
      {
        url: `${api}/admin/events/{id}/invite`,
        http_method: 'POST',
        content_type: 'application/json',
        body_field: 'invite',
      },
    ),
  ];
}
