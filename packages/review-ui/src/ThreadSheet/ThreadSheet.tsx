import BottomSheet from '../BottomSheet/BottomSheet';
import CommentSection from '../comments/CommentSection/CommentSection';
import type { SheetLayerProps } from '../overlay/overlay.types';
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
    <BottomSheet
      open={props.open}
      title="Sobre este párrafo"
      compact
      onClose={props.onClose}
    >
      <blockquote class={styles.paragraph}>{sheet.text()}</blockquote>
      <hr class={styles.divider} />
      <CommentSection
        threads={sheet.threads()}
        source={sheet.source}
        placeholder="Escribe un comentario sobre este párrafo"
      />
    </BottomSheet>
  );
}
