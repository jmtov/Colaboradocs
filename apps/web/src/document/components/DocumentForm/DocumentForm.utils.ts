import {
  type DocumentContent,
  type DocumentKind,
  KIND_GROUPS,
} from '@colaboradocs/review-core';
import type { FieldErrors } from '@/shared/form/form.types';
import type { SelectItem } from '@/shared/ui/SelectSheet/SelectSheet.types';
import { idProblem } from '@/shared/utils/id.utils';

/** El documento más chico que la página acepta: una sección con un párrafo para empezar a escribir. */
export function blankDocument(
  id: string,
  title: string,
  updated: string,
  type: DocumentKind = 'other',
): DocumentContent {
  return {
    id,
    title,
    // «other» es lo de siempre: no se escribe.
    ...(type !== 'other' ? { type } : {}),
    version: '0.1',
    updated,
    sources: [],
    sections: [
      {
        id: 'primera-seccion',
        num: '1',
        title: 'Primera sección',
        status: 'borrador',
        html: '<p>Escribe aquí.</p>',
      },
    ],
  };
}

/** Los campos del formulario de un documento nuevo. */
export type DocumentField = 'title' | 'id';

/** Qué falta para crear el documento: el título, y un id válido y libre (que sigue al título si no se escribe). */
export function documentFormErrors(form: {
  title: string;
  id: string;
  exists: boolean;
}): FieldErrors<DocumentField> {
  if (form.title.trim() === '') {
    return { title: 'Escribe el título del documento.' };
  }
  const problem = idProblem(
    form.id,
    form.exists,
    'Ya hay un documento con ese id.',
  );
  if (problem) return { id: problem };
  return form.id === '' ? { id: 'Escribe el id del documento.' } : {};
}

/** Los tipos de documento como elementos de la hoja de selección. */
export function kindItems(otherLabel = 'Documento'): SelectItem[] {
  return KIND_GROUPS.map((group) => ({
    id: group.kind,
    title: group.kind === 'other' ? otherLabel : group.singular,
  }));
}
