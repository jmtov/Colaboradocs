import {
  type EventDetail,
  type EventGuest,
  MAX_GUEST_TEXT_LENGTH,
  normalizePhone,
  type Person,
  type PersonInput,
  type PersonMatch,
} from '@colaboradocs/review-core';
import { ApiRequestError, useReview } from '@colaboradocs/review-ui';
import {
  Button,
  CheckRow,
  Group,
  type SheetLayerProps,
  TextRow,
} from '@enrique/ui';
import UserCheckIcon from 'lucide-solid/icons/user-check';
import UserPlusIcon from 'lucide-solid/icons/user-plus';
import { createSignal, For, Show } from 'solid-js';
import { useForm } from '@/shared/form/useForm.hooks';
import FormActions from '@/shared/ui/FormActions/FormActions';
import FormError from '@/shared/ui/FormError/FormError';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import styles from './GuestFormSheet.module.css';

/** Con `eventId` devuelve el evento como quedó; sin él, la persona guardada. */
export type GuestResult = {
  event?: EventDetail;
  person?: Pick<Person, 'id' | 'name' | 'neighborhood'>;
};

type Props = SheetLayerProps<GuestResult> & {
  eventId?: string;
  /** Editar a alguien; sin esto, agregar. */
  guest?: EventGuest;
  /** Alguien del equipo sin datos: queda enlazado a su acceso, con el nombre ya puesto. */
  team?: { reviewerId: string; name: string };
  /** Los datos de un acceso, fuera de un evento: se guardan con `save`. */
  contact?: {
    /** Lo que ya tiene guardado; sin esto se piden con la autorización. */
    person: PersonInput | null;
    name: string;
    save: (person: PersonInput, consent: boolean) => Promise<void>;
  };
  /** En la puerta: la persona nueva queda marcada como que asistió. */
  attended?: boolean;
};

type Field = keyof PersonInput | 'consent';
type Values = PersonInput & { consent: boolean };

const FIELDS = [
  { key: 'name', label: 'Nombre', type: 'text' },
  { key: 'phone', label: 'Teléfono', type: 'tel' },
  { key: 'neighborhood', label: 'Barrio o vereda', type: 'text' },
  { key: 'municipality', label: 'Municipio', type: 'text' },
] as const;

/** Agregar o editar un asistente. Si el teléfono ya existe, ofrece a esa persona en vez de duplicarla. */
export default function GuestFormSheet(props: Props) {
  const review = useReview();
  const stored = () => props.guest ?? props.contact?.person ?? undefined;
  const [values, setValues] = createSignal<Values>({
    name:
      props.guest?.name ??
      props.contact?.person?.name ??
      props.team?.name ??
      props.contact?.name ??
      '',
    phone: props.guest?.phone ?? props.contact?.person?.phone ?? '',
    neighborhood:
      props.guest?.neighborhood ?? props.contact?.person?.neighborhood ?? '',
    municipality:
      props.guest?.municipality ?? props.contact?.person?.municipality ?? '',
    consent: false,
  });
  /** Quienes ya tienen ese teléfono. */
  const [matches, setMatches] = createSignal<PersonMatch[]>([]);
  const [problem, setProblem] = createSignal('');

  async function add(sharedPhone: boolean) {
    const { consent: _, ...person } = values();
    const guest = {
      person,
      consent: true as const,
      sharedPhone,
      attended: props.attended,
      reviewerId: props.team?.reviewerId,
    };
    props.close(
      props.eventId
        ? { event: await review.events.addGuest(props.eventId, guest) }
        : { person: await review.events.createPerson(guest) },
    );
  }

  async function useExisting(match: PersonMatch) {
    const guest = {
      personId: match.id,
      attended: props.attended,
      reviewerId: props.team?.reviewerId,
    };
    try {
      props.close(
        props.eventId
          ? { event: await review.events.addGuest(props.eventId, guest) }
          : { person: await review.events.createPerson(guest) },
      );
    } catch {
      setProblem('No se pudo agregar.');
    }
  }

  const form = useForm<Values, Field>({
    fields: ['name', 'phone', 'neighborhood', 'municipality', 'consent'],
    validate: (current) => ({
      ...(current.name.trim() ? {} : { name: 'Escribe el nombre.' }),
      ...(normalizePhone(current.phone)
        ? {}
        : { phone: 'Escribe un teléfono válido.' }),
      ...(current.neighborhood.trim()
        ? {}
        : { neighborhood: 'Escribe el barrio o vereda.' }),
      ...(current.municipality.trim()
        ? {}
        : { municipality: 'Escribe el municipio.' }),
      ...(stored() || current.consent
        ? {}
        : { consent: 'Sin autorización no se puede guardar.' }),
    }),
    save: async (current) => {
      try {
        if (props.contact) {
          const { consent, ...person } = current;
          await props.contact.save(person, consent);
          props.close({});
        } else if (props.guest && props.eventId) {
          const { consent: _, ...person } = current;
          props.close({
            event: await review.events.patchGuest(
              props.eventId,
              props.guest.id,
              person,
            ),
          });
        } else {
          await add(false);
        }
        return { ok: true };
      } catch (error) {
        if (error instanceof ApiRequestError && error.code === 'conflict') {
          setMatches(error.current as PersonMatch[]);
          return { ok: false, message: 'Ese teléfono ya está guardado.' };
        }
        return { ok: false, message: 'No se pudo guardar.' };
      }
    },
  });

  function title() {
    if (stored()) return 'Editar datos';
    return props.contact ? 'Datos de contacto' : 'Agregar persona';
  }

  function set<Key extends keyof Values>(key: Key, value: Values[Key]) {
    setValues((current) => ({ ...current, [key]: value }));
    form.clear(key);
    if (key === 'phone') setMatches([]);
  }

  return (
    <FormSheet
      open={props.open}
      kicker="Personas"
      title={title()}
      onClose={props.onClose}
      fullScreen
    >
      <Group>
        <For each={FIELDS}>
          {(field) => (
            <TextRow
              label={field.label}
              ref={form.ref(field.key)}
              type={field.type}
              value={values()[field.key]}
              maxLength={MAX_GUEST_TEXT_LENGTH}
              error={form.errors()[field.key]}
              onInput={(value) => set(field.key, value)}
            />
          )}
        </For>
        <Show when={!stored()}>
          <CheckRow
            label="Autoriza guardar sus datos"
            hint="Para registrar su asistencia y contactarle."
            checked={values().consent}
            error={form.errors().consent}
            onChange={(checked) => set('consent', checked)}
          />
        </Show>
      </Group>
      <FormError message={form.formError() || problem()} />
      <Show when={matches().length > 0}>
        <div class={styles.matches}>
          <For each={matches()}>
            {(match) => (
              <Button
                icon={UserCheckIcon}
                onClick={() => void useExisting(match)}
              >
                Es {match.name}
                {match.neighborhood && ` (${match.neighborhood})`}
              </Button>
            )}
          </For>
          <Button
            icon={UserPlusIcon}
            onClick={() =>
              void add(true).catch(() => setProblem('No se pudo agregar.'))
            }
          >
            Es otra persona
          </Button>
        </div>
      </Show>
      <FormActions
        submitLabel="Guardar"
        onSubmit={() => void form.submit(values())}
        onCancel={() => props.close()}
      />
    </FormSheet>
  );
}
