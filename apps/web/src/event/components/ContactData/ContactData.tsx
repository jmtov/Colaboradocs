import type {
  Person,
  PersonInput,
  PersonLink,
  PersonMatch,
} from '@colaboradocs/review-core';
import { useNotify, useReview } from '@colaboradocs/review-ui';
import { Button, FieldRow, Group, SelectSheet, useOverlay } from '@enrique/ui';
import LinkIcon from 'lucide-solid/icons/link';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PlusIcon from 'lucide-solid/icons/plus';
import TrashIcon from 'lucide-solid/icons/trash';
import { createResource, For, Show } from 'solid-js';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import GuestFormSheet from '../GuestFormSheet/GuestFormSheet';
import styles from './ContactData.module.css';

type Props = {
  /** La ficha de otra persona (admins); sin esto, los datos propios. */
  reviewer?: { id: string; name: string };
};

const none: PersonLink = { person: null, duplicates: [] };

/** Los datos de contacto de un acceso, para verlos y editarlos fuera de un evento. */
export default function ContactData(props: Props) {
  const review = useReview();
  const overlay = useOverlay();
  const notify = useNotify();
  const [link, { mutate, refetch }] = createResource(
    async (): Promise<PersonLink> =>
      props.reviewer
        ? review.events.personOf(props.reviewer.id)
        : { person: await review.events.myPerson(), duplicates: [] },
  );
  // Leer un recurso fallido lanza: primero se mira el error.
  const data = () => (link.error ? undefined : link());

  async function save(person: PersonInput, consent: boolean) {
    const reviewer = props.reviewer;
    if (reviewer) {
      mutate(await review.events.savePersonOf(reviewer.id, person, consent));
    } else {
      const saved: Person = await review.events.saveMyPerson(person, consent);
      mutate({ ...none, person: saved });
    }
  }

  const edit = () =>
    void overlay.sheet(GuestFormSheet, {
      contact: {
        person: data()?.person ?? null,
        name: props.reviewer?.name ?? review.session()?.reviewer.name ?? '',
        save,
      },
    });

  async function choose(keep: string, drop?: string) {
    if (!props.reviewer) return;
    try {
      mutate(
        await review.events.choosePerson(props.reviewer.id, { keep, drop }),
      );
    } catch {
      notify.error('No se pudo enlazar.');
    }
  }

  /** Enlazar a alguien que ya estaba guardado sin acceso. */
  async function linkSaved() {
    try {
      const saved = (await review.events.candidates()).flatMap((item) =>
        item.personId && !item.reviewerId
          ? [
              {
                id: item.personId,
                title: item.name,
                description: item.detail ?? undefined,
              },
            ]
          : [],
      );
      const chosen = await overlay.sheet(SelectSheet, {
        subtitle: 'Personas',
        title: 'Enlazar persona guardada',
        selection: 'single' as const,
        mode: 'tap' as const,
        items: saved,
        selected: [],
        searchLabel: 'Buscar personas',
        searchAbove: 0,
        emptyLabel: 'No hay personas sin enlazar.',
      });
      if (chosen?.[0]) await choose(chosen[0]);
    } catch {
      notify.error('No se pudo enlazar.');
    }
  }

  const remove = () =>
    void overlay.confirm({
      title: '¿Borrar tus datos?',
      message: 'Se borran tus datos de contacto y tu asistencia a los eventos.',
      confirmLabel: 'Borrar',
      action: async () => {
        try {
          await review.events.deleteMyPerson();
          mutate(none);
        } catch {
          notify.error('No se pudo borrar.');
          return false;
        }
        return true;
      },
    });

  /** Con cuál quedarse cuando otra ficha tiene el mismo teléfono. */
  function Duplicate(duplicate: { match: PersonMatch; current: string }) {
    return (
      <div class={styles.duplicate}>
        <p class={styles.hint}>
          {duplicate.match.name} ({duplicate.match.neighborhood}) tiene el mismo
          teléfono. Si es la misma persona, elige qué datos quedan; la
          asistencia de las dos se junta.
        </p>
        <div class={styles.actions}>
          <Button
            size="sm"
            onClick={() => void choose(duplicate.current, duplicate.match.id)}
          >
            Dejar estos datos
          </Button>
          <Button size="sm" onClick={() => void choose(duplicate.match.id)}>
            Dejar los de {duplicate.match.name}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Group title="Datos de contacto">
      <Show when={link.error}>
        <LoadFailure
          compact
          subject="los datos"
          onRetry={() => void refetch()}
        />
      </Show>
      <Show when={data()}>
        {(current) => (
          <>
            <Show when={current().person}>
              {(person) => (
                <>
                  <FieldRow label="Nombre">{person().name}</FieldRow>
                  <FieldRow label="Teléfono">{person().phone}</FieldRow>
                  <FieldRow label="Barrio o vereda">
                    {person().neighborhood}
                  </FieldRow>
                  <FieldRow label="Municipio">{person().municipality}</FieldRow>
                  <For each={current().duplicates}>
                    {(match) => (
                      <Duplicate match={match} current={person().id} />
                    )}
                  </For>
                </>
              )}
            </Show>
            <div class={styles.actions}>
              <Button
                size="sm"
                icon={current().person ? PencilIcon : PlusIcon}
                onClick={edit}
              >
                {current().person ? 'Editar datos' : 'Agregar datos'}
              </Button>
              <Show when={props.reviewer && !current().person}>
                <Button
                  size="sm"
                  icon={LinkIcon}
                  onClick={() => void linkSaved()}
                >
                  Enlazar persona guardada
                </Button>
              </Show>
              <Show when={!props.reviewer && current().person}>
                <Button size="sm" icon={TrashIcon} onClick={remove}>
                  Borrar mis datos
                </Button>
              </Show>
            </div>
          </>
        )}
      </Show>
    </Group>
  );
}
