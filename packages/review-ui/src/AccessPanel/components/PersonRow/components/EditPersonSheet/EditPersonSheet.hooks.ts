import type { ManagedReviewer } from '@colaboradocs/review-core';
import { createSignal } from 'solid-js';
import { useReview } from '../../../../../ReviewProvider/review.context';
import { useSnackbar } from '../../../../../snackbar/useSnackbar';

type Options = {
  person: () => ManagedReviewer;
  close: () => void;
};

/** Estado y acciones de la hoja para editar a una persona. Se monta al abrirse. */
export function useEditPersonSheet(options: Options) {
  const review = useReview();
  const snackbar = useSnackbar();
  const [name, setName] = createSignal(options.person().name);
  const [draft, setDraft] = createSignal(options.person().municipality ?? '');
  const [busy, setBusy] = createSignal(false);

  async function save() {
    const value = draft().trim();
    const newName = name().trim().replace(/\s+/g, ' ');
    if (!value || !newName || busy()) return;
    setBusy(true);
    const result = await review.access.update(options.person().id, {
      name: newName,
      municipality: value,
    });
    setBusy(false);
    if (result.ok) options.close();
    else snackbar.error(result.message);
  }

  return {
    name,
    draft,
    busy,
    roleLabel: () => review.role.label,
    updateName: (value: string) => setName(value),
    updateDraft: (value: string) => setDraft(value),
    canSave: () => !busy() && draft().trim() !== '' && name().trim() !== '',
    save: () => void save(),
  };
}
