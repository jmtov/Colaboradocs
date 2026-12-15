import { Button, useReview } from '@colaboradocs/review-ui';
import ArrowLeftIcon from 'lucide-solid/icons/arrow-left';
import ChevronDownIcon from 'lucide-solid/icons/chevron-down';
import CloudDownloadIcon from 'lucide-solid/icons/cloud-download';
import DownloadIcon from 'lucide-solid/icons/download';
import PencilIcon from 'lucide-solid/icons/pencil-line';
import PrinterIcon from 'lucide-solid/icons/printer';
import { Show } from 'solid-js';
import { useDocumentAccess } from '@/document/hooks/documentAccess.hooks';
import { useOfflineCopy } from '@/shared/offline/offlineCopy.hooks';
import { editPath, navigate } from '@/shared/router/router';
import HeaderSection from '@/shared/ui/HeaderSection/HeaderSection';
import UserMenu from '@/shared/ui/UserMenu/UserMenu';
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

  const documentAccess = useDocumentAccess(() => props.documentId);
  const offlineCopy = useOfflineCopy(
    'document',
    () => props.documentId,
    () => ({ title: props.documentTitle }),
  );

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
    <HeaderSection>
      <header class={styles.top}>
        <div class={styles.inner}>
          <Show when={backHref()}>
            {(href) => (
              <Button
                icon={ArrowLeftIcon}
                size="sm"
                href={href()}
                aria-label="Volver a los documentos"
                title="Volver a los documentos"
                onClick={() => navigate(href())}
              />
            )}
          </Show>
          <button
            type="button"
            class={styles.contents}
            data-flat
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
          <div class={styles.account}>
            <Show when={statusText()}>
              <span role="status">{statusText()}</span>
            </Show>
            <Show when={canEdit()}>
              <Button
                icon={PencilIcon}
                size="sm"
                href={editPath(props.documentId)}
                title="Editar el documento"
                onClick={() => navigate(editPath(props.documentId))}
              >
                Editar
              </Button>
            </Show>
            <Button
              icon={offlineCopy.downloaded() ? CloudDownloadIcon : DownloadIcon}
              size="sm"
              aria-label={offlineCopy.label()}
              pressed={offlineCopy.downloaded()}
              title={offlineCopy.label()}
              disabled={offlineCopy.busy()}
              onClick={() => void offlineCopy.toggle()}
            />
            {/* Llamada, fuera por ahora (se está rediseñando): `props.onCall` sigue disponible. */}
            <Button
              icon={PrinterIcon}
              size="sm"
              class={styles.print}
              aria-label="Imprimir"
              title="Imprimir o guardar como PDF"
              onClick={props.onPrint}
            />
            <UserMenu />
          </div>
        </div>
      </header>
    </HeaderSection>
  );
}
