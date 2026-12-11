import { type IssuedPin, searchManagedPeople } from '@colaboradocs/review-core';
import { createMemo, createSignal, onMount } from 'solid-js';
import { useOverlay } from '../overlay/useOverlay';
import { useReview } from '../ReviewProvider/review.context';
import type { PersonEdit, PersonSheet } from './AccessPanel.types';
import PinResultSheet from './components/PinResultSheet/PinResultSheet';

/** Estado, efectos y acceso a datos del panel de accesos (solo admins). */
export function useAccessPanel(personSheet: () => PersonSheet) {
  const review = useReview();
  const overlay = useOverlay();
  const access = review.access;

  // El panel se monta al entrar a la página: la lista se pide una vez.
  onMount(() => void access.load());

  const [query, setQuery] = createSignal('');
  const visible = createMemo(() => {
    const all = access.people() ?? [];
    // Alfabético por nombre, sin distinguir mayúsculas ni acentos («Álvaro» junto a «Alberto»).
    return [...searchManagedPeople(all, query())].sort((a, b) =>
      a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }),
    );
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
    /** Agrega a una persona; al guardar, muestra su PIN (la única vez que se ve). */
    openAdd: async () => {
      let issued: IssuedPin | undefined;
      const saved = await overlay.sheet(personSheet(), {
        roleLabel: review.role.label,
        onSave: async (value: PersonEdit) => {
          const result = await access.add({
            name: value.name,
            municipality: value.municipality,
            isAdmin: value.isAdmin ?? false,
          });
          if (result.ok) issued = result.value;
          return result;
        },
      });
      if (saved && issued) void overlay.sheet(PinResultSheet, { issued });
    },
    myId,
  };
}
