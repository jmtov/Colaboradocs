import type { ManagedReviewer } from '@colaboradocs/review-core';
import type { JSX } from 'solid-js';
import type { SheetLayerProps } from '../overlay/overlay.types';

/** Cómo se pinta la imagen de una persona (la hoja de la app la sabe pedir y cachear); sin esto, la fila no lleva imagen. */
export type PersonAvatarOf = (person: ManagedReviewer) => JSX.Element;

/** Lo que lleva el formulario de una persona; `isAdmin` al agregarla y, al editar, solo si cambió (y si la persona no está protegida). */
export type PersonEdit = {
  name: string;
  municipality: string;
  isAdmin?: boolean;
};

/** Guardar la edición: si salió bien o, si no, por qué (la hoja lo muestra y no se cierra). */
export type PersonEditOutcome = { ok: boolean; message?: string | undefined };

export type PersonSheetProps = SheetLayerProps<true> & {
  /** La persona que se edita; sin esto, se agrega una nueva. */
  person?: ManagedReviewer;
  /** Cómo se llama el rol aquí («Municipio»). */
  roleLabel: string;
  onSave: (value: PersonEdit) => Promise<PersonEditOutcome>;
};

/**
 * La hoja para agregar o editar a una persona: la pone quien usa el panel, para que se vea como las demás hojas de formulario
 * de la app (ese sistema vive en la web, no aquí). Resuelve con `true` si se guardó; sin resultado si se cancela.
 */
export type PersonSheet = (props: PersonSheetProps) => JSX.Element;
