import CloseIcon from 'lucide-solid/icons/x';
import { type JSX, Show } from 'solid-js';
import Button from '../Button/Button';
import { useBottomSheet } from './BottomSheet.hooks';
import styles from './BottomSheet.module.css';

type Props = {
  open: boolean;
  title: string;
  /** Etiqueta pequeña sobre el título ("Glosario", "Fuentes"…). */
  kicker?: string;
  /** El título solo para lectores de pantalla: el contenido ya muestra el nombre (la hoja de persona). */
  titleHidden?: boolean;
  /** Título pequeño, para hojas cuyo contenido es lo importante. */
  compact?: boolean;
  /** Crece hasta todo el alto de la pantalla (100 %) antes de hacer scroll: para hojas con formularios largos. */
  tall?: boolean;
  onClose: () => void;
  /** Botones que van en la cabecera, junto a «Cerrar» (p. ej. «Editar»). */
  headActions?: JSX.Element;
  children: JSX.Element;
};

/**
 * Hoja inferior sobre `<dialog>`: capa superior, foco atrapado y Escape.
 * Entra y sale deslizándose desde abajo (la duración y la curva están en el CSS):
 * al abrir se muestra el diálogo y un instante después se marca `data-state="open"`,
 * que dispara la transición; al cerrar se marca `data-state="closing"` y el diálogo
 * (con su contenido) sigue abierto hasta que termina de salir.
 */
export default function BottomSheet(props: Props) {
  const sheet = useBottomSheet({
    open: () => props.open,
    onClose: () => props.onClose(),
  });

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape ya cierra el <dialog>
    <dialog
      ref={sheet.setDialog}
      class={styles.sheet}
      classList={{ [styles.tall]: props.tall }}
      data-keyboard={sheet.keyboard() > 0 ? '' : undefined}
      aria-labelledby={sheet.titleId}
      onClick={sheet.onBackdropClick}
      onTransitionEnd={sheet.onTransitionEnd}
      // Escape: no se cierra el diálogo por su cuenta, sino por `open`, para que salga animado.
      on:cancel={sheet.onCancel}
      onClose={sheet.onNativeClose}
    >
      <Show when={sheet.rendered()}>
        <div class={styles.inner}>
          <div class={styles.head}>
            <span class={styles.kicker}>{props.kicker}</span>
            <div class={styles.headActions}>
              {props.headActions}
              <Button
                icon={CloseIcon}
                class={styles.close}
                onClick={sheet.onCloseClick}
              >
                Cerrar
              </Button>
            </div>
          </div>
          <h2
            id={sheet.titleId}
            class={styles.title}
            classList={{
              [styles.compact]: props.compact,
              [styles.hidden]: props.titleHidden,
            }}
          >
            {props.title}
          </h2>
          {props.children}
        </div>
      </Show>
    </dialog>
  );
}
