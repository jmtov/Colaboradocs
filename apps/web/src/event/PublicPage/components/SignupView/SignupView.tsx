import {
  MAX_GUEST_TEXT_LENGTH,
  normalizePhone,
  type PersonInput,
} from '@colaboradocs/review-core';
import {
  ApiRequestError,
  fetchPublicEvent,
  sendSignup,
} from '@colaboradocs/review-ui';
import { Button, CheckRow, Group, TextRow } from '@enrique/ui';
import SendIcon from 'lucide-solid/icons/send';
import { createResource, createSignal, For, Match, Switch } from 'solid-js';
import { useForm } from '@/shared/form/useForm.hooks';
import FormError from '@/shared/ui/FormError/FormError';
import Hero from '@/shared/ui/Hero/Hero';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import styles from '../../PublicPage.module.css';

type Field = keyof PersonInput | 'consent';
type Values = PersonInput & { consent: boolean };

const FIELDS = [
  { key: 'name', label: 'Nombre', type: 'text' },
  { key: 'phone', label: 'Teléfono', type: 'tel' },
  { key: 'neighborhood', label: 'Barrio o vereda', type: 'text' },
  { key: 'municipality', label: 'Municipio', type: 'text' },
] as const;

/** La inscripción: solo el nombre del evento y el formulario. */
export default function SignupView(props: { eventId: string }) {
  const [event, { refetch }] = createResource(() =>
    fetchPublicEvent(props.eventId),
  );
  const [sent, setSent] = createSignal(false);
  const [values, setValues] = createSignal<Values>({
    name: '',
    phone: '',
    neighborhood: '',
    municipality: '',
    consent: false,
  });

  const form = useForm<Values, Field>({
    fields: ['name', 'phone', 'neighborhood', 'municipality', 'consent'],
    validate: (current) => ({
      ...(current.name.trim() ? {} : { name: 'Escribe tu nombre.' }),
      ...(normalizePhone(current.phone)
        ? {}
        : { phone: 'Escribe un teléfono válido.' }),
      ...(current.neighborhood.trim()
        ? {}
        : { neighborhood: 'Escribe tu barrio o vereda.' }),
      ...(current.municipality.trim()
        ? {}
        : { municipality: 'Escribe tu municipio.' }),
      ...(current.consent
        ? {}
        : { consent: 'Sin autorización no podemos inscribirte.' }),
    }),
    save: async ({ consent: _, ...person }) => {
      try {
        await sendSignup(props.eventId, person);
        setSent(true);
        return { ok: true };
      } catch (error) {
        const busy =
          error instanceof ApiRequestError &&
          error.code === 'too_many_attempts';
        return {
          ok: false,
          message: busy
            ? 'No podemos recibir más inscripciones ahora. Intenta más tarde.'
            : 'No se pudo enviar.',
        };
      }
    },
  });

  function set<Key extends keyof Values>(key: Key, value: Values[Key]) {
    setValues((current) => ({ ...current, [key]: value }));
    form.clear(key);
  }

  return (
    <Switch>
      <Match when={event.error}>
        <LoadFailure subject="el evento" onRetry={() => void refetch()} />
      </Match>
      <Match when={event() === null}>
        <Hero
          title="La inscripción no está abierta"
          version=""
          eyebrow="Evento"
        />
      </Match>
      <Match when={sent()}>
        <Hero
          title="Recibimos tu inscripción"
          version=""
          eyebrow="Evento"
          lead="Cuando la confirmemos te enviamos el lugar y la hora."
        />
      </Match>
      <Match when={event()}>
        {(found) => (
          <>
            <Hero title={found().name} version="" eyebrow="Inscripción" />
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
              <CheckRow
                label="Autorizo guardar mis datos"
                hint="Para registrar mi asistencia y contactarme."
                checked={values().consent}
                error={form.errors().consent}
                onChange={(checked) => set('consent', checked)}
              />
            </Group>
            <p class={styles.text}>
              Puedes pedir que borremos tus datos cuando quieras.
            </p>
            <FormError message={form.formError()} />
            <Button
              icon={SendIcon}
              variant="solid"
              tone="accent"
              onClick={() => void form.submit(values())}
            >
              Inscribirme
            </Button>
          </>
        )}
      </Match>
    </Switch>
  );
}
