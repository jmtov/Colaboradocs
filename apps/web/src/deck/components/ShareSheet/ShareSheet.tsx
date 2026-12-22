import { SHARE_DAYS, type ShareLink } from '@colaboradocs/review-core';
import { useNotify, useReview } from '@colaboradocs/review-ui';
import {
  Button,
  Group,
  Row,
  SegmentedRow,
  type SheetLayerProps,
  TextRow,
  useOverlay,
} from '@enrique/ui';
import CopyIcon from 'lucide-solid/icons/copy';
import LinkIcon from 'lucide-solid/icons/link';
import { createResource, createSignal, For, Show } from 'solid-js';
import FormError from '@/shared/ui/FormError/FormError';
import FormSheet from '@/shared/ui/FormSheet/FormSheet';
import { sharePath } from '../../shared.utils';

type Props = SheetLayerProps<true> & { id: string };

const date = new Intl.DateTimeFormat('es', {
  dateStyle: 'long',
  timeStyle: 'short',
});
const formatted = (iso: string) => date.format(new Date(iso));

/**
 * Enlaces para ver la presentación sin PIN: crear uno (dura 7, 30 o 90 días), ver los vigentes y anularlos.
 * El enlace completo solo se ve al crearlo: en el servidor queda únicamente su huella.
 */
export default function ShareSheet(props: Props) {
  const review = useReview();
  const overlay = useOverlay();
  const notify = useNotify();
  const [links, { refetch }] = createResource(() =>
    review.shares.list('deck', props.id).catch((): ShareLink[] => []),
  );
  const [days, setDays] = createSignal<string>(String(SHARE_DAYS[0]));
  const [fresh, setFresh] = createSignal('');
  const [problem, setProblem] = createSignal('');
  const [busy, setBusy] = createSignal(false);

  async function create() {
    if (busy()) return;
    setBusy(true);
    setProblem('');
    try {
      const created = await review.shares.create(
        'deck',
        props.id,
        Number(days()),
      );
      setFresh(new URL(sharePath(created.token), window.location.origin).href);
      await refetch();
    } catch {
      setProblem('No se pudo crear el enlace. Revisa la conexión.');
    }
    setBusy(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(fresh());
      notify.success('Enlace copiado.');
    } catch {
      notify.error('No se pudo copiar.');
    }
  }

  const revoke = (link: ShareLink) =>
    void overlay.confirm({
      title: '¿Anular este enlace?',
      message: 'Deja de servir de inmediato para quien lo tenga.',
      confirmLabel: 'Anular',
      action: async () => {
        try {
          await review.shares.revoke('deck', props.id, link.id);
        } catch {
          notify.error('No se pudo anular.');
          return false;
        }
        await refetch();
        return true;
      },
    });

  return (
    <FormSheet
      open={props.open}
      kicker="Presentaciones"
      title="Compartir con enlace"
      onClose={props.onClose}
    >
      <Group
        title="Nuevo enlace"
        hint="Cualquiera que lo tenga ve la versión publicada, sin PIN: sin notas del orador, comentarios ni borradores. Si la publicas de nuevo, ve la nueva."
      >
        <SegmentedRow
          label="Dura"
          options={SHARE_DAYS.map((value) => ({
            id: String(value),
            name: `${value} días`,
          }))}
          value={days()}
          onChange={setDays}
        />
        <Show when={fresh()}>
          <TextRow
            label="Enlace"
            icon={LinkIcon}
            value={fresh()}
            readOnly
            selectOnFocus
            onInput={() => {}}
            hint="Cópialo ahora: por seguridad no se vuelve a mostrar."
          />
          <Button icon={CopyIcon} onClick={() => void copy()}>
            Copiar enlace
          </Button>
        </Show>
      </Group>
      <FormError message={problem()} />
      <Button variant="solid" icon={LinkIcon} onClick={() => void create()}>
        Crear enlace
      </Button>
      <Group title="Enlaces vigentes">
        <For
          each={links() ?? []}
          fallback={<Row title="No hay enlaces vigentes" />}
        >
          {(link) => (
            <Row
              title={`Vence el ${formatted(link.expiresAt)}`}
              description={`Creado por ${link.createdByName} el ${formatted(link.createdAt)}`}
              trailing={
                <Button size="sm" onClick={() => revoke(link)}>
                  Anular
                </Button>
              }
            />
          )}
        </For>
      </Group>
    </FormSheet>
  );
}
