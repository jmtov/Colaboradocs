import { useReview } from '@colaboradocs/review-ui';
import ChevronDownIcon from 'lucide-solid/icons/chevron-down';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import { Show } from 'solid-js';
import { useResourceAccess } from '@/access/hooks/resourceAccess.hooks';
import { editPath } from '@/shared/router/router';
import IslandBar from '@/shared/ui/IslandBar/IslandBar';
import PrimaryAction from '@/shared/ui/PrimaryAction/PrimaryAction';
import DocumentMenu from './components/DocumentMenu/DocumentMenu';
import styles from './TopBar.module.css';

type Props = {
  /** Id del documento: el enlace «Editar» (admins y quienes pueden editarlo) va a su editor. */
  documentId: string;
  /** Título completo: con él se guarda la copia sin conexión. */
  documentTitle: string;
  documentName: string;
  /** Enlace de regreso a la home de documentos. */
  showBack?: boolean;
  /** Sección que se está leyendo, o "Inicio". */
  currentLabel: string;
  /** Título de grupo (h3) que se está leyendo dentro de la sección, si hay. */
  currentHeading: string;
  onOpenContents: () => void;
  /** Imprimir el documento o guardarlo como PDF. */
  onPrint: () => void;
  /** Abrir la llamada de video del documento. */
  onCall: () => void;
};

export default function TopBar(props: Props) {
  const review = useReview();

  const documentAccess = useResourceAccess('document', () => props.documentId);

  const isAdmin = () =>
    (review.snapshot()?.me ?? review.session()?.reviewer)?.isAdmin === true;
  const canEdit = () => isAdmin() || documentAccess.access()?.canEdit === true;

  /** Quien administra siempre vuelve a la home (con un solo documento, los demás no tienen adónde volver). */
  const backHref = () => (props.showBack || canEdit() ? '/' : undefined);

  const statusText = () => {
    switch (review.status()) {
      case 'loading':
        return 'Cargando revisión…';
      case 'error':
        return 'Sin conexión';
      default:
        return '';
    }
  };

  return (
    <IslandBar
      back={{ label: 'Volver a los documentos', href: backHref() }}
      status={statusText()}
      title={
        <button
          type="button"
          class={styles.contents}
          aria-haspopup="dialog"
          title="Ver el contenido del documento"
          onClick={props.onOpenContents}
        >
          <span class={styles.prefix}>{props.documentName} /</span>
          <span class={styles.current}>{props.currentLabel}</span>
          <Show when={props.currentHeading}>
            <span class={styles.separator} aria-hidden="true">
              /
            </span>
            <span class={styles.heading}>{props.currentHeading}</span>
          </Show>
          <ChevronDownIcon class={`${styles.icon} ${styles.chevron}`} />
        </button>
      }
      actions={
        <>
          <Show when={canEdit()}>
            <PrimaryAction
              icon={PencilIcon}
              text="Editar"
              label="Editar el documento"
              href={editPath(props.documentId)}
            />
          </Show>
          {/* Llamada, fuera por ahora (se está rediseñando): `props.onCall` sigue disponible. */}
          <DocumentMenu
            documentId={props.documentId}
            documentTitle={props.documentTitle}
            withAccount={!backHref()}
            onPrint={props.onPrint}
          />
        </>
      }
    />
  );
}
