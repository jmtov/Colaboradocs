import SearchIcon from 'lucide-solid/icons/search';
import styles from './SearchField.module.css';

type Props = {
  value: string;
  /** Lo que se lee en el campo vacío y lo que anuncia un lector de pantalla. */
  label: string;
  onInput: (value: string) => void;
};

/** El buscador de una hoja: un campo con borde y la lupa a la izquierda. */
export default function SearchField(props: Props) {
  return (
    <div class={styles.search}>
      <input
        class={styles.input}
        type="search"
        value={props.value}
        placeholder={props.label}
        aria-label={props.label}
        onInput={(event) => props.onInput(event.currentTarget.value)}
      />
      <SearchIcon class={styles.icon} aria-hidden="true" />
    </div>
  );
}
