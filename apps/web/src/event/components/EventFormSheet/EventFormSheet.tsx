import {
  type Candidate,
  type EventDetail,
  type EventFields,
  MAX_EVENT_DESCRIPTION_LENGTH,
  MAX_EVENT_LINK_LENGTH,
  MAX_EVENT_NAME_LENGTH,
  MAX_EVENT_PLACE_LENGTH,
  MAX_EVENT_SLUG_LENGTH,
  normalizeLink,
  todayIso,
} from '@colaboradocs/review-core';
import { ApiRequestError, useReview } from '@colaboradocs/review-ui';
import {
  Group,
  PickerRow,
  type SelectItem,
  type SheetLayerProps,
  TextAreaRow,
  TextRow,
  useOverlay,
} from '@enrique/ui';
import { createSignal, onMount, Show } from 'solid-js';
import { labelGroups, labelItems } from '@/label/label.utils';
import { useForm } from '@/shared/form/useForm.hooks';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import ItemSelectField from '@/shared/ui/ItemSelectField/ItemSelectField';
import { candidateId, candidateItem } from '../../event.utils';
import GuestFormSheet from '../GuestFormSheet/GuestFormSheet';

/** Devuelve el id del evento creado o editado. */
type Props = SheetLayerProps<string> & {
  event?: EventDetail;
  /** Al crear desde una etiqueta: el evento nace con ella. */
  labelId?: string;
};

type Field = 'name' | 'date' | 'place' | 'link';

/** Crear o editar un evento (admins). Los invitados se eligen al crearlo; después, desde su página. */
export default function EventFormSheet(props: Props) {
  const review = useReview();
  const overlay = useOverlay();
  const [fields, setFields] = createSignal<EventFields>({
    name: props.event?.name ?? '',
    date: props.event?.date ?? todayIso(new Date()),
    time: props.event?.time ?? '',
    place: props.event?.place ?? '',
    link: props.event?.link ?? '',
    description: props.event?.description ?? '',
    slug: props.event?.slug ?? '',
  });
  const [labelIds, setLabelIds] = createSignal(
    props.event?.labels.map((label) => label.id) ??
      (props.labelId ? [props.labelId] : []),
  );
  const [guestIds, setGuestIds] = createSignal<string[]>([]);
  const [candidates, setCandidates] = createSignal<Candidate[]>([]);

  onMount(async () => {
    void review.labels.load();
    if (props.event) return;
    // Si falla, se puede crear el evento igual e invitar desde su página.
    setCandidates(await review.events.candidates().catch(() => []));
  });

  /** El formulario de una persona; la deja en la lista y devuelve su fila. */
  async function savePerson(team?: {
    reviewerId: string;
    name: string;
  }): Promise<SelectItem | undefined> {
    const person = (await overlay.sheet(GuestFormSheet, { team }))?.person;
    if (!person) return undefined;
    const saved: Candidate = {
      personId: person.id,
      reviewerId: team?.reviewerId ?? null,
      name: person.name,
      detail: person.neighborhood,
    };
    setCandidates((current) => [
      ...current.filter(
        (other) =>
          other.personId !== person.id &&
          (!team || other.reviewerId !== team.reviewerId),
      ),
      saved,
    ]);
    return candidateItem(saved);
  }

  /** Quien es del equipo y no tiene datos los completa al elegirlo; si se cancela, no queda elegido. */
  async function chooseGuests(ids: string[]) {
    const chosen: string[] = [];
    for (const id of ids) {
      const missing = candidates().find(
        (item) => !item.personId && candidateId(item) === id,
      );
      if (!missing?.reviewerId) chosen.push(id);
      else {
        const item = await savePerson({
          reviewerId: missing.reviewerId,
          name: missing.name,
        });
        if (item) chosen.push(item.id);
      }
    }
    setGuestIds(chosen);
  }

  const form = useForm<EventFields, Field>({
    fields: ['name', 'date', 'place', 'link'],
    validate: (values) => ({
      ...(values.name.trim() ? {} : { name: 'Escribe el nombre.' }),
      ...(values.date ? {} : { date: 'Elige la fecha.' }),
      ...(values.place.trim() || values.link.trim()
        ? {}
        : { place: 'Escribe el lugar o pon un enlace.' }),
      ...(normalizeLink(values.link) === null
        ? { link: 'No es un enlace válido.' }
        : {}),
    }),
    save: async (values) => {
      const input = { ...values, labelIds: labelIds() };
      try {
        if (props.event) {
          await review.events.update(props.event.id, input);
          props.close(props.event.id);
        } else {
          const created = await review.events.create({
            ...input,
            guestIds: guestIds(),
          });
          props.close(created.id);
        }
        return { ok: true };
      } catch (error) {
        const reason =
          error instanceof ApiRequestError ? error.details[0] : undefined;
        return {
          ok: false,
          message: reason ?? 'No se pudo guardar el evento.',
        };
      }
    },
  });

  function set(key: keyof EventFields, value: string) {
    setFields((current) => ({ ...current, [key]: value }));
    if (key === 'name' || key === 'date') form.clear(key);
    if (key === 'place' || key === 'link') {
      form.clear('place');
      form.clear('link');
    }
  }

  return (
    <FormSheet
      open={props.open}
      kicker="Eventos"
      title={props.event ? 'Editar evento' : 'Nuevo evento'}
      onClose={props.onClose}
      fullScreen
    >
      <Group>
        <TextRow
          label="Nombre"
          ref={form.ref('name')}
          value={fields().name}
          maxLength={MAX_EVENT_NAME_LENGTH}
          error={form.errors().name}
          onInput={(value) => set('name', value)}
        />
        <PickerRow
          label="Fecha"
          type="date"
          ref={form.ref('date')}
          text={fields().date || 'Elegir…'}
          value={fields().date}
          error={form.errors().date}
          onInput={(value) => set('date', value)}
        />
        <PickerRow
          label="Hora"
          type="time"
          text={fields().time || 'Sin hora'}
          value={fields().time}
          onInput={(value) => set('time', value)}
        />
        <TextRow
          label="Lugar"
          ref={form.ref('place')}
          value={fields().place}
          maxLength={MAX_EVENT_PLACE_LENGTH}
          error={form.errors().place}
          onInput={(value) => set('place', value)}
        />
        <TextRow
          label="Enlace"
          ref={form.ref('link')}
          type="url"
          placeholder="Si es virtual"
          value={fields().link}
          maxLength={MAX_EVENT_LINK_LENGTH}
          error={form.errors().link}
          onInput={(value) => set('link', value)}
        />
        <TextAreaRow
          label="Descripción"
          value={fields().description}
          maxLength={MAX_EVENT_DESCRIPTION_LENGTH}
          onInput={(value) => set('description', value)}
        />
        <TextRow
          label="Dirección de inscripción"
          placeholder="Sale del nombre"
          value={fields().slug ?? ''}
          maxLength={MAX_EVENT_SLUG_LENGTH}
          onInput={(value) => set('slug', value)}
        />
      </Group>
      <Group>
        <Show when={!props.event}>
          <ItemSelectField
            label="Invitadxs"
            kicker="Eventos"
            placeholder="Nadie todavía"
            selection="multiple"
            items={candidates().map(candidateItem)}
            value={guestIds()}
            onChange={(ids) => void chooseGuests(ids)}
            sheet={{
              searchLabel: 'Buscar personas',
              create: {
                label: 'Agregar persona nueva',
                run: () => savePerson(),
              },
            }}
          />
        </Show>
        <ItemSelectField
          label="Etiquetas"
          kicker="Eventos"
          placeholder="Ninguna"
          selection="multiple"
          items={labelItems(review.labels.labels())}
          groups={labelGroups(review.labels.groups())}
          value={labelIds()}
          onChange={setLabelIds}
          sheet={{
            searchLabel: 'Buscar etiquetas',
            ungroupedTitle: 'Sin grupo',
          }}
        />
      </Group>
      <FormError message={form.formError()} />
      <FormActions
        submitLabel="Guardar"
        onSubmit={() => void form.submit(fields())}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
