import { Sheet, type SheetLayerProps } from '@enrique/ui';
import CommentSection from '../comments/CommentSection/CommentSection';
import { useThreadSheet } from './ThreadSheet.hooks';
import styles from './ThreadSheet.module.css';

type Props = SheetLayerProps & {
  blockId: string;
  /** Texto completo del bloque; se muestra recortado y se guarda como extracto. */
  blockText: string;
};

export default function ThreadSheet(props: Props) {
  const sheet = useThreadSheet({
    blockId: () => props.blockId,
    blockText: () => props.blockText,
  });

  return (
    <Sheet
      open={props.open}
      title="Sobre este párrafo"
      closeButton
      onClose={props.onClose}
    >
      <blockquote class={styles.paragraph}>{sheet.text()}</blockquote>
      <hr class={styles.divider} />
      <CommentSection
        threads={sheet.threads()}
        source={sheet.source}
        placeholder="Escribe un comentario sobre este párrafo"
      />
    </Sheet>
  );
}
