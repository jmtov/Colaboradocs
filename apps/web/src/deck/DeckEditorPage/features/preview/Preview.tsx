import { Show } from 'solid-js';
import Deck from '@/deck/Deck/Deck';
import { usePreview } from './Preview.hooks';
import styles from './Preview.module.css';

export default function Preview() {
  const preview = usePreview();
  return (
    <div class={styles.preview}>
      <Show when={preview.initial()}>
        {(initial) => (
          <Deck
            preview
            deck={initial().deck}
            theme={initial().theme}
            files={initial().files}
            initialIndex={initial().index}
            themeKey="deck-theme-editor"
            ref={preview.setHandle}
            onSlide={preview.onSlide}
            onBlock={preview.onBlock}
            onAdd={preview.onAdd}
            onDelete={preview.onDelete}
            onHover={preview.onHover}
            onError={preview.setError}
          />
        )}
      </Show>
      <Show when={preview.error()}>
        {(message) => (
          <p class={styles.error}>No se puede dibujar: {message()}</p>
        )}
      </Show>
    </div>
  );
}
