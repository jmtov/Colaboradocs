import { inputs, string, tool } from '../tool.utils';
import { OBJECT } from '../utcp.constants';
import type { ToolEntry } from '../utcp.types';

/** Documentos: leer, guardar borradores y publicar. */
export function documentTools(api: string): ToolEntry[] {
  return [
    tool(
      'list_documents',
      'documents:read',
      'Documentos de revisión (no archivados), con su actividad y su `type` (minutes, initiative, guide u other), `date` (de elaboración; null si no la tiene), `owner` y `attendees`, y sus `labels` (ver list_labels). Con `label`, solo los que llevan esa etiqueta.',
      ['documentos'],
      {
        inputs: inputs({
          label: string(
            'Id de una etiqueta: solo los documentos que la llevan.',
          ),
        }),
        outputs: { type: 'array', items: OBJECT },
      },
      { url: `${api}/documents`, http_method: 'GET' },
    ),
    tool(
      'read_document',
      'documents:read',
      'El contenido completo de un documento publicado.',
      ['documentos'],
      {
        inputs: inputs({ documentId: string('Id del documento.') }, [
          'documentId',
        ]),
        outputs: OBJECT,
      },
      { url: `${api}/documents/{documentId}/content`, http_method: 'GET' },
    ),
    tool(
      'get_document_draft',
      'documents:draft',
      'El borrador de un documento (404 si no hay). Trae `revision`, que hay que devolver al guardar.',
      ['documentos', 'borradores'],
      {
        inputs: inputs({ documentId: string('Id del documento.') }, [
          'documentId',
        ]),
        outputs: OBJECT,
      },
      { url: `${api}/admin/documents/{documentId}/draft`, http_method: 'GET' },
    ),
    tool(
      'save_document_draft',
      'documents:draft',
      'Guarda el borrador de un documento (nuevo o existente). No lo publica (ver publish_document). Falla con 409 si el borrador cambió desde la `revision` que se pasa.',
      ['documentos', 'borradores'],
      {
        inputs: inputs(
          {
            documentId: string(
              'Id del documento (igual al `id` del contenido).',
            ),
            draft: {
              type: 'object',
              properties: {
                content: {
                  type: 'object',
                  description:
                    'El documento completo (id, title, version, updated, sections…). Opcionales: `type` (minutes, initiative, guide u other; la home lo rotula y filtra por él), `date` (AAAA-MM-DD: cuándo se elaboró; en un acta, el día de la reunión), `owner` (iniciativas) y `attendees` (actas, nombres separados por coma). Formato en README.',
                },
                expectedRevision: {
                  type: 'integer',
                  description:
                    'La `revision` del borrador actual; 0 si no hay.',
                },
              },
              required: ['content', 'expectedRevision'],
            },
          },
          ['documentId', 'draft'],
        ),
        outputs: OBJECT,
      },
      {
        url: `${api}/admin/documents/{documentId}/draft`,
        http_method: 'PUT',
        content_type: 'application/json',
        body_field: 'draft',
      },
    ),
    tool(
      'import_markdown',
      'documents:draft',
      'Convierte un Markdown en documento y lo guarda como borrador (no lo publica: ver publish_document). `# Título` (o `title:` del frontmatter) da el título; cada `## ` abre una sección, `### ` un grupo; lo que va antes del primer `## ` queda en una sección «Introducción». Las imágenes se suben antes con upload_image y se referencian con `![alt](/api/images/<id>)` o `<img src="/api/images/<id>" alt="…">`; cualquier otra imagen se descarta. Sin `documentId`, el id sale del título. Devuelve la `revision` del borrador, el `documentId` y `warnings` (lo que no se conservó). Falla con 409 si el borrador cambió desde la `expectedRevision` que se pasa (0 si no hay borrador) y con 400 si el resultado no es un documento válido.',
      ['documentos', 'borradores'],
      {
        inputs: inputs(
          {
            import: {
              type: 'object',
              properties: {
                markdown: {
                  type: 'string',
                  description: 'El documento en Markdown.',
                },
                documentId: {
                  type: 'string',
                  description:
                    'Id del documento (letras minúsculas, números y guiones). Si falta, sale del título.',
                },
                expectedRevision: {
                  type: 'integer',
                  description:
                    'La `revision` del borrador actual; 0 (por defecto) si no hay.',
                },
              },
              required: ['markdown'],
            },
          },
          ['import'],
        ),
        outputs: OBJECT,
      },
      {
        url: `${api}/admin/documents/import-markdown`,
        http_method: 'POST',
        content_type: 'application/json',
        body_field: 'import',
      },
    ),
    tool(
      'upload_image',
      'documents:draft',
      'Sube una imagen para un documento y devuelve su `src` (`/api/images/<id>`), que va en el HTML de una sección como `<img src="…" alt="descripción">`. Dos formas, exactamente una: `text` = un SVG como texto (máx. 200 KB; autónomo: colores fijos, sin scripts, sin `foreignObject`, sin eventos `on*`, sin referencias a recursos externos ni `data:`) o `base64` = una imagen PNG, JPEG, WebP o SVG en base64 (máx. 1 MB; 200 KB si es SVG). Se comprueba por sus bytes; lo que no sea una imagen válida se rechaza. Una imagen subida queda disponible para cualquier documento.',
      ['documentos', 'imágenes'],
      {
        inputs: inputs(
          {
            image: {
              type: 'object',
              properties: {
                text: {
                  type: 'string',
                  description: 'Un SVG completo, como texto.',
                },
                base64: {
                  type: 'string',
                  description:
                    'Los bytes de la imagen en base64 (sin el prefijo `data:`).',
                },
              },
            },
          },
          ['image'],
        ),
        outputs: inputs({
          id: string('Id de la imagen.'),
          src: string('Dirección para el `<img>`.'),
        }),
      },
      {
        url: `${api}/admin/images/upload`,
        http_method: 'POST',
        content_type: 'application/json',
        body_field: 'image',
      },
    ),
    tool(
      'publish_document',
      'documents:publish',
      'Publica el borrador de un documento: pasa a ser la versión vigente que ve el equipo. Si el documento ya existía, REEMPLAZA su versión (la anterior queda en versiones) y los comentarios y OK de los párrafos que cambien dejan de aplicar. Solo funciona si el último guardado del borrador fue del agente (si un admin lo tocó después, lo publica un admin) y no admite forzar: si el documento cambió desde que se creó el borrador, falla con 409 `draft_stale` y decide un admin. Presentaciones no se publican por aquí.',
      ['documentos', 'borradores'],
      {
        inputs: inputs(
          {
            documentId: string('Id del documento.'),
            publish: {
              type: 'object',
              properties: {
                expectedRevision: {
                  type: 'integer',
                  description:
                    'La `revision` del borrador que se quiere publicar (get_document_draft).',
                },
              },
              required: ['expectedRevision'],
            },
          },
          ['documentId', 'publish'],
        ),
        outputs: inputs({ created: { type: 'boolean' } }),
      },
      {
        url: `${api}/admin/documents/{documentId}/publish`,
        http_method: 'POST',
        content_type: 'application/json',
        body_field: 'publish',
      },
    ),
  ];
}
