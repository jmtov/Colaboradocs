import { searchManagedPeople } from '@colaboradocs/review-core';
import { createMemo, createSignal, onMount } from 'solid-js';
import { useOverlay } from '../overlay/useOverlay';
import { useReview } from '../ReviewProvider/review.context';
import AddPersonSheet from './components/AddPersonSheet/AddPersonSheet';

/** Estado, efectos y acceso a datos del panel de accesos (solo admins). */
export function useAccessPanel() {
  const review = useReview();
  const overlay = useOverlay();
  const access = review.access;

  // El panel se monta al entrar a la página: la lista se pide una vez.
  onMount(() => void access.load());

  const [query, setQuery] = createSignal('');
  const visible = createMemo(() => {
    const all = access.people() ?? [];
    return searchManagedPeople(all, query());
  });

  const myId = () => review.snapshot()?.me.id ?? review.session()?.reviewer.id;

  return {
    status: access.status,
    people: access.people,
    query,
    setQuery,
    visible,
    /** «2 de 9» mientras se busca; sin búsqueda, nada. */
    summary: () =>
      query().trim()
        ? `${visible().length} de ${(access.people() ?? []).length}`
        : null,
    reload: () => void access.load(),
    openAdd: () => void overlay.sheet(AddPersonSheet, {}),
    myId,
  };
}
