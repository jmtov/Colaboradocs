import type {
  Candidate,
  EventDetail,
  EventGuest,
  Signup,
} from '@colaboradocs/review-core';
import { matchesQuery } from '@colaboradocs/review-core';
import { useNotify, useReview } from '@colaboradocs/review-ui';
import { useOverlay } from '@enrique/ui';
import { createResource, createSignal, onCleanup, onMount } from 'solid-js';
import EditorsSheet from '@/access/components/EditorsSheet/EditorsSheet';
import { EVENTS_PATH, navigate } from '@/shared/router/router';
import SelectSheet from '@/shared/ui/SelectSheet/SelectSheet';
import EventFormSheet from '../components/EventFormSheet/EventFormSheet';
import GuestFormSheet from '../components/GuestFormSheet/GuestFormSheet';
import { candidateId, candidateItem } from '../event.utils';
import { invitePath, signupPath } from '../PublicPage/public.utils';
import { REFRESH_MS } from './EventPage.constants';
import { type GuestView, guestsCsv, visibleGuests } from './EventPage.utils';

/** Estado y acciones de la página de un evento. */
export function useEventPage(id: () => string) {
  const review = useReview();
  const notify = useNotify();
  const overlay = useOverlay();
  const [failed, setFailed] = createSignal(false);
  const [query, setQuery] = createSignal('');
  const [view, setView] = createSignal<GuestView>('all');
  const [event, { mutate, refetch }] = createResource(id, async (eventId) => {
    try {
      const found = await review.events.get(eventId);
      setFailed(false);
      return found;
    } catch {
      setFailed(true);
      return undefined;
    }
  });

  onMount(() => {
    const timer = setInterval(async () => {
      if (document.hidden) return;
      // Si falla, se sigue viendo lo que había.
      const fresh = await review.events.get(id()).catch(() => undefined);
      // Sin cambios no se toca nada: un objeto nuevo vuelve a armar las filas (y cierra sus menús).
      if (fresh && JSON.stringify(fresh) !== JSON.stringify(event())) {
        mutate(() => fresh);
      }
    }, REFRESH_MS);
    onCleanup(() => clearInterval(timer));
  });

  const isAdmin = () =>
    (review.snapshot()?.me ?? review.session()?.reviewer)?.isAdmin === true;

  const show = (next: EventDetail | undefined) => {
    if (next) mutate(() => next);
  };

  async function attempt(action: () => Promise<EventDetail>, error: string) {
    try {
      show(await action());
    } catch {
      notify.error(error);
    }
  }

  const toggle = (guest: EventGuest) =>
    attempt(
      () =>
        review.events.patchGuest(id(), guest.id, {
          attended: !guest.attendedAt,
        }),
      'No se pudo marcar. Revisa la conexión.',
    );

  /** Quienes faltan por invitar, del equipo y guardadas. */
  async function uninvited() {
    const invited = new Set(event()?.guests.map((guest) => guest.id));
    return (await review.events.candidates(id())).filter(
      (item) => !item.personId || !invited.has(item.personId),
    );
  }

  /** Agrega a alguien de la lista; si es del equipo y no tiene datos, primero se completan. */
  async function addCandidate(candidate: Candidate, attended: boolean) {
    if (candidate.personId) {
      show(
        await review.events.addGuest(id(), {
          personId: candidate.personId,
          attended,
        }),
      );
    } else if (candidate.reviewerId) {
      const team = {
        reviewerId: candidate.reviewerId,
        name: candidate.name,
      };
      show(
        (
          await overlay.sheet(GuestFormSheet, {
            eventId: id(),
            attended,
            team,
          })
        )?.event,
      );
    }
  }

  /** Una sola lista con buscador, con «Agregar persona nueva» al pie. Con `attended`, queda marcada. */
  async function addPerson(attended: boolean) {
    try {
      const candidates = await uninvited();
      const chosen = await overlay.sheet(SelectSheet, {
        subtitle: 'Eventos',
        title: attended ? 'Quién llegó' : 'Agregar un invitado',
        selection: 'single' as const,
        mode: 'tap' as const,
        items: candidates.map(candidateItem),
        selected: [],
        searchLabel: 'Buscar personas',
        searchAbove: 0,
        emptyLabel: 'No hay nadie más en la lista.',
        create: {
          label: 'Agregar persona nueva',
          run: async () => {
            const result = await overlay.sheet(GuestFormSheet, {
              eventId: id(),
              attended,
            });
            show(result?.event);
            // La hoja se cierra al recibir una fila; esta no corresponde a nadie de la lista.
            return result?.event ? { id: 'new', title: '' } : undefined;
          },
        },
      });
      const picked = candidates.find(
        (item) => candidateId(item) === chosen?.[0],
      );
      if (picked) await addCandidate(picked, attended);
    } catch {
      notify.error('No se pudo agregar.');
    }
  }

  const editPerson = async (guest: EventGuest) =>
    show(
      (await overlay.sheet(GuestFormSheet, { eventId: id(), guest }))?.event,
    );

  const remove = (guest: EventGuest) =>
    void overlay.confirm({
      title: `¿Quitar a ${guest.name} de este evento?`,
      message: 'Sus datos se conservan para otros eventos.',
      confirmLabel: 'Quitar',
      action: async () => {
        await attempt(
          () => review.events.removeGuest(id(), guest.id),
          'No se pudo quitar.',
        );
        return true;
      },
    });

  const erase = (guest: EventGuest) =>
    void overlay.confirm({
      title: `¿Borrar los datos de ${guest.name}?`,
      message: 'Desaparece de todos los eventos. No se puede deshacer.',
      confirmLabel: 'Borrar',
      action: async () => {
        try {
          await review.events.deletePerson(guest.id);
          await refetch();
        } catch {
          notify.error('No se pudo borrar.');
          return false;
        }
        return true;
      },
    });

  async function editEvent() {
    const current = event();
    if (!current) return;
    await review.labels.load();
    if (await overlay.sheet(EventFormSheet, { event: current })) {
      await refetch();
    }
  }

  async function chooseEditors() {
    try {
      const access = await review.resourceAccess('event', id());
      if (!access.ok || !access.value) throw new Error('sin acceso');
      if (review.tasks.people().length === 0) await review.tasks.loadPeople();
      if (review.labels.labels().length === 0) await review.labels.load();
      await overlay.sheet(EditorsSheet, {
        type: 'event' as const,
        id: id(),
        access: access.value,
      });
    } catch {
      notify.error('No se pudo abrir.');
    }
  }

  async function inviteSaved() {
    try {
      const candidates = await uninvited();
      if (candidates.length === 0) {
        notify.success('No hay más personas por invitar.');
        return;
      }
      const chosen = await overlay.sheet(SelectSheet, {
        subtitle: 'Eventos',
        title: 'Invitar personas',
        selection: 'multiple' as const,
        mode: 'confirm' as const,
        items: candidates.map(candidateItem),
        selected: [],
        searchLabel: 'Buscar personas',
      });
      for (const picked of chosen ?? []) {
        const candidate = candidates.find(
          (item) => candidateId(item) === picked,
        );
        if (candidate) await addCandidate(candidate, false);
      }
    } catch {
      notify.error('No se pudo invitar.');
    }
  }

  async function inviteFromEvent() {
    try {
      const others = (await review.events.list()).filter(
        (item) => item.id !== id(),
      );
      if (others.length === 0) {
        notify.success('Todavía no hay otro evento.');
        return;
      }
      const chosen = await overlay.sheet(SelectSheet, {
        subtitle: 'Eventos',
        title: 'Invitar desde otro evento',
        selection: 'single' as const,
        mode: 'tap' as const,
        items: others.map((item) => ({
          id: item.id,
          title: item.name,
          description: `${item.date} · ${item.invited} invitados`,
        })),
        selected: [],
      });
      const from = chosen?.[0];
      if (from) show(await review.events.inviteFrom(id(), from));
    } catch {
      notify.error('No se pudo invitar.');
    }
  }

  async function download() {
    const current = event();
    if (!current) return;
    let guests: EventGuest[];
    try {
      guests = await review.events.exportGuests(id());
    } catch {
      notify.error('No se pudo descargar.');
      return;
    }
    const url = URL.createObjectURL(
      new Blob([guestsCsv(guests)], { type: 'text/csv;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = `asistencia-${current.date}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const removeEvent = () =>
    void overlay.confirm({
      title: `¿Eliminar «${event()?.name}»?`,
      message:
        'Se borra la lista de asistencia. Las personas guardadas se conservan.',
      confirmLabel: 'Eliminar',
      action: async () => {
        try {
          await review.events.remove(id());
        } catch {
          notify.error('No se pudo eliminar.');
          return false;
        }
        navigate(EVENTS_PATH);
        return true;
      },
    });

  /**
   * Copia una dirección de la app. El texto puede llegar después (hay que pedirlo): se entrega como
   * promesa dentro del mismo toque, que si no Safari no deja copiar.
   */
  async function copy(path: Promise<string>, done: string) {
    const link = path.then(
      (value) => new URL(value, window.location.origin).href,
    );
    try {
      if (typeof ClipboardItem === 'undefined') {
        await navigator.clipboard.writeText(await link);
      } else {
        const blob = link.then(
          (text) => new Blob([text], { type: 'text/plain' }),
        );
        await navigator.clipboard.write([
          new ClipboardItem({ 'text/plain': blob }),
        ]);
      }
      notify.success(done);
    } catch {
      notify.error('No se pudo copiar.');
    }
  }

  const toggleSignup = () =>
    void attempt(
      () => review.events.setSignupOpen(id(), !event()?.signupOpen),
      'No se pudo cambiar la inscripción.',
    );

  const copySignupLink = () =>
    void copy(
      Promise.resolve(signupPath(event()?.slug || id())),
      'Enlace de inscripción copiado.',
    );

  const copyInvite = (guest: EventGuest) =>
    copy(
      review.events.inviteToken(id(), guest.id).then(invitePath),
      `Enlace de ${guest.name} copiado.`,
    );

  const revokeInvite = (guest: EventGuest) =>
    void overlay.confirm({
      title: `¿Anular el enlace de ${guest.name}?`,
      message:
        'El enlace que ya tiene deja de servir. Puedes copiarle uno nuevo.',
      confirmLabel: 'Anular',
      action: async () => {
        try {
          await review.events.revokeInvite(id(), guest.id);
        } catch {
          notify.error('No se pudo anular.');
          return false;
        }
        return true;
      },
    });

  const approve = (signup: Signup, personId?: string) =>
    void attempt(
      () => review.events.approveSignup(id(), signup.id, personId),
      'No se pudo aprobar.',
    );

  const reject = (signup: Signup) =>
    void overlay.confirm({
      title: `¿Rechazar a ${signup.name}?`,
      message: 'Se borran los datos que envió.',
      confirmLabel: 'Rechazar',
      action: async () => {
        try {
          show(await review.events.rejectSignup(id(), signup.id));
        } catch {
          notify.error('No se pudo rechazar.');
          return false;
        }
        return true;
      },
    });

  const visible = () => visibleGuests(event()?.guests ?? [], query(), view());

  const visibleSignups = () =>
    (event()?.signups ?? []).filter((signup) =>
      matchesQuery(query(), [
        signup.name,
        signup.phone,
        signup.neighborhood,
        signup.municipality,
      ]),
    );

  /** «2 de 5» mientras la búsqueda esconde algo de la pestaña; el total de cada una ya lo dice su tab. */
  const summary = () => {
    const current = event();
    if (!current || !query().trim()) return null;
    const [shown, total] = {
      all: [visible().length, current.guests.length],
      attended: [visible().length, current.attended],
      pending: [visibleSignups().length, current.signups.length],
    }[view()] as [number, number];
    return shown === total ? null : `${shown} de ${total}`;
  };

  return {
    visibleSignups,
    summary,
    toggleSignup,
    copySignupLink,
    copyInvite,
    revokeInvite,
    approve,
    reject,
    show,
    event,
    failed,
    retry: () => void refetch(),
    isAdmin,
    query,
    setQuery,
    view,
    setView,
    visible,
    toggle,
    addPerson,
    editPerson,
    remove,
    erase,
    editEvent,
    chooseEditors,
    inviteSaved,
    inviteFromEvent,
    download,
    removeEvent,
  };
}
