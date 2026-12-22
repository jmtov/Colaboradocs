import type { EventDetail, EventGuest } from '@colaboradocs/review-core';
import { Button, EmptyState, Menu, type MenuItem, Tabs } from '@enrique/ui';
import CopyIcon from 'lucide-solid/icons/copy';
import DownloadIcon from 'lucide-solid/icons/download';
import EraserIcon from 'lucide-solid/icons/eraser';
import GlobeIcon from 'lucide-solid/icons/globe';
import InboxIcon from 'lucide-solid/icons/inbox';
import LinkIcon from 'lucide-solid/icons/link';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import TrashIcon from 'lucide-solid/icons/trash';
import UnlinkIcon from 'lucide-solid/icons/unlink';
import UserMinusIcon from 'lucide-solid/icons/user-minus';
import UserPlusIcon from 'lucide-solid/icons/user-plus';
import UsersIcon from 'lucide-solid/icons/users';
import type { Component } from 'solid-js';
import { For, Match, Show, Switch } from 'solid-js';
import { EVENTS_PATH } from '@/shared/router/router';
import Hero from '@/shared/ui/Hero/Hero';
import IslandBar from '@/shared/ui/IslandBar/IslandBar';
import ListFilter from '@/shared/ui/ListFilter/ListFilter';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import EventFacts from '../components/EventFacts/EventFacts';
import GuestRow from './components/GuestRow/GuestRow';
import SignupRow from './components/SignupRow/SignupRow';
import { useEventPage } from './EventPage.hooks';
import styles from './EventPage.module.css';

/** Por qué no hay pendientes a la vista. */
function pendingHint(event: EventDetail) {
  if (event.signups.length > 0) return 'Prueba con otro nombre o teléfono.';
  if (!event.signupOpen) return 'La inscripción está cerrada.';
  return 'Quien se inscriba con el enlace aparece aquí para que lo apruebes.';
}

/** Un evento: cuántos llegaron, la lista para marcar en la puerta y, para admins, invitar y exportar. */
export default function EventPage(props: {
  id: string;
  /** Los documentos y presentaciones asociados: los arma quien conoce sus tarjetas. */
  materials: Component<{
    event: EventDetail;
    isAdmin: boolean;
    onChange: (event: EventDetail) => void;
  }>;
}) {
  const page = useEventPage(() => props.id);

  const adminMenu = (): MenuItem[] => [
    { icon: PencilIcon, label: 'Editar el evento', onSelect: page.editEvent },
    { icon: UsersIcon, label: 'Quién marca', onSelect: page.chooseEditors },
    {
      icon: UserPlusIcon,
      label: 'Invitar personas',
      onSelect: page.inviteSaved,
    },
    {
      icon: CopyIcon,
      label: 'Invitar desde otro evento',
      onSelect: page.inviteFromEvent,
    },
    {
      icon: DownloadIcon,
      label: 'Descargar CSV',
      onSelect: () => void page.download(),
    },
    {
      icon: GlobeIcon,
      label: page.event()?.signupOpen
        ? 'Cerrar la inscripción'
        : 'Abrir la inscripción',
      onSelect: page.toggleSignup,
    },
    ...(page.event()?.signupOpen
      ? [
          {
            icon: LinkIcon,
            label: 'Copiar enlace de inscripción',
            onSelect: page.copySignupLink,
          },
        ]
      : []),
    {
      icon: TrashIcon,
      label: 'Eliminar el evento',
      tone: 'danger',
      onSelect: page.removeEvent,
    },
  ];

  const guestMenu = (guest: EventGuest): MenuItem[] => [
    // Los datos del equipo solo los ve y cambia un admin.
    ...(page.isAdmin() || !guest.isTeam
      ? ([
          {
            icon: PencilIcon,
            label: 'Editar datos',
            onSelect: () => void page.editPerson(guest),
          },
        ] satisfies MenuItem[])
      : []),
    {
      icon: LinkIcon,
      label: 'Copiar su enlace',
      onSelect: () => void page.copyInvite(guest),
    },
    {
      icon: UnlinkIcon,
      label: 'Anular su enlace',
      onSelect: () => page.revokeInvite(guest),
    },
    ...(page.isAdmin()
      ? ([
          {
            icon: UserMinusIcon,
            label: 'Quitar del evento',
            onSelect: () => page.remove(guest),
          },
          {
            icon: EraserIcon,
            label: 'Borrar sus datos',
            tone: 'danger',
            onSelect: () => page.erase(guest),
          },
        ] satisfies MenuItem[])
      : []),
  ];

  return (
    <>
      <IslandBar
        titleAfterScroll
        back={{ label: 'Volver a los eventos', href: EVENTS_PATH }}
        title={<span>{page.event()?.name}</span>}
        actions={
          <Show when={page.event()}>
            <Show when={page.isAdmin()}>
              <Menu label="Opciones del evento" items={adminMenu()} />
            </Show>
          </Show>
        }
      />
      <div class={styles.shell}>
        <main class={styles.page}>
          <Switch>
            <Match when={page.failed()}>
              <LoadFailure subject="el evento" onRetry={page.retry} />
            </Match>
            <Match when={page.event()}>
              {(event) => (
                <>
                  <header class={styles.header}>
                    <Hero
                      title={event().name}
                      version=""
                      eyebrow="Evento"
                      lead={event().description || undefined}
                    />
                    <div class={styles.facts}>
                      <EventFacts event={event()} />
                      <props.materials
                        event={event()}
                        isAdmin={page.isAdmin()}
                        onChange={page.show}
                      />
                    </div>
                  </header>
                  <hr class={styles.divider} />
                  <ListFilter
                    summary={null}
                    placeholder="Buscar por nombre o teléfono"
                    query={page.query()}
                    onQuery={page.setQuery}
                  >
                    <Button
                      icon={UserPlusIcon}
                      variant="solid"
                      aria-label="Agregar una persona que llegó"
                      onClick={() => void page.addPerson(true)}
                    >
                      Agregar
                    </Button>
                  </ListFilter>
                  <Tabs
                    label="Quiénes mostrar"
                    tabs={[
                      { key: 'all', name: `Invitadxs (${event().invited})` },
                      {
                        key: 'attended',
                        name: `Asistentes (${event().attended})`,
                      },
                      ...(event().signupOpen || event().signups.length > 0
                        ? [
                            {
                              key: 'pending' as const,
                              name: `Pendientes (${event().signups.length})`,
                            },
                          ]
                        : []),
                    ]}
                    active={page.view()}
                    onSelect={page.setView}
                  />
                  <Show when={page.summary()}>
                    {(text) => (
                      <p class={styles.summary} aria-live="polite">
                        {text()}
                      </p>
                    )}
                  </Show>
                  <Show
                    when={page.view() !== 'pending'}
                    fallback={
                      <ul class={styles.list}>
                        <For
                          each={page.visibleSignups()}
                          fallback={
                            <li>
                              <EmptyState
                                icon={InboxIcon}
                                title={
                                  event().signups.length === 0
                                    ? 'No hay inscripciones por aprobar'
                                    : 'Nada coincide'
                                }
                                description={pendingHint(event())}
                              />
                            </li>
                          }
                        >
                          {(signup) => (
                            <SignupRow
                              signup={signup}
                              onApprove={(personId) =>
                                page.approve(signup, personId)
                              }
                              onReject={() => page.reject(signup)}
                            />
                          )}
                        </For>
                      </ul>
                    }
                  >
                    <Show
                      when={event().guests.length > 0}
                      fallback={
                        <EmptyState
                          icon={UsersIcon}
                          title="Todavía no hay nadie en la lista"
                          description="Agrega a quienes vayas invitando o vayan llegando."
                          action={{
                            label: 'Agregar un invitado',
                            icon: UserPlusIcon,
                            onClick: () => void page.addPerson(false),
                          }}
                        />
                      }
                    >
                      <ul class={styles.list}>
                        <For
                          each={page.visible()}
                          fallback={
                            <li>
                              <EmptyState
                                icon={UsersIcon}
                                title={
                                  page.view() === 'attended' &&
                                  event().attended === 0
                                    ? 'Todavía no ha llegado nadie'
                                    : 'Nada coincide'
                                }
                                description={
                                  page.view() === 'attended' &&
                                  event().attended === 0
                                    ? 'Marca a cada persona en Invitadxs cuando llegue, o súmala con «Agregar».'
                                    : 'Prueba con otro nombre o teléfono.'
                                }
                              />
                            </li>
                          }
                        >
                          {(guest) => (
                            <GuestRow
                              guest={guest}
                              menu={guestMenu(guest)}
                              onToggle={() => void page.toggle(guest)}
                            />
                          )}
                        </For>
                      </ul>
                    </Show>
                  </Show>
                </>
              )}
            </Match>
          </Switch>
        </main>
      </div>
    </>
  );
}
