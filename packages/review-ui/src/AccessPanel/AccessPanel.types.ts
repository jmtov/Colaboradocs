import type { ManagedReviewer } from '@colaboradocs/review-core';
import type { JSX } from 'solid-js';
import type { SheetLayerProps } from '../overlay/overlay.types';

/** Lo que se edita de una persona. */
export type PersonEdit = { name: string; municipality: string };

/** Guardar la edición: si salió bien o, si no, por qué (la hoja lo muestra y no se cierra). */
export type PersonEditOutcome = { ok: boolean; message?: string | undefined };

export type EditPersonSheetProps = SheetLayerProps<true> & {
  person: ManagedReviewer;
  /** Cómo se llama el rol aquí («Municipio»). */
  roleLabel: string;
  onSave: (value: PersonEdit) => Promise<PersonEditOutcome>;
};

/**
 * La hoja para editar a una persona: la pone quien usa el panel, para que se vea como las demás hojas de formulario
 * de la app (ese sistema vive en la web, no aquí). Resuelve con `true` si se guardó.
 */
export type EditPersonSheet = (props: EditPersonSheetProps) => JSX.Element;
