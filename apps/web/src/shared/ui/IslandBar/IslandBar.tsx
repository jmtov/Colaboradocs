import { Button, TextMarquee } from '@enrique/ui';
import ArrowLeftIcon from 'lucide-solid/icons/arrow-left';
import { type JSX, Show } from 'solid-js';
import { navigate } from '@/shared/router/router';
import ActionIsland from '@/shared/ui/ActionIsland/ActionIsland';
import HeaderSection from '@/shared/ui/HeaderSection/HeaderSection';
import { BIG_TITLE_SCROLL } from './IslandBar.constants';
import { useScrolledPast } from './IslandBar.hooks';
import styles from './IslandBar.module.css';

type Props = {
  /** El regreso, en su propio bloque. Con `href` es un enlace; con `onClick`, un botón (p. ej. para preguntar antes de salir). */
  back?: { label: string; href?: string; onClick?: () => void };
  /** Dónde se está: va suelto, junto al regreso, en una línea (si no cabe, se desliza). */
  title: JSX.Element;
  /** La página ya tiene un título grande: este solo aparece cuando aquel deja de verse. */
  titleAfterScroll?: boolean;
  /** Estado breve (p. ej. «Sin conexión»). */
  status?: JSX.Element;
  /** Las acciones de la página, juntas en un bloque. */
  actions?: JSX.Element;
  /** Sin desvanecido ni blur detrás de los bloques (la barra flota sobre algo que no es la página). */
  fade?: boolean;
  /** Sin las barras de aviso de la app: para una página que se abre sin sesión. */
  notices?: boolean;
};

/** El encabezado de las páginas: sin barra, solo bloques flotantes y el título. */
export default function IslandBar(props: Props) {
  const scrolled = useScrolledPast(BIG_TITLE_SCROLL);

  return (
    <HeaderSection floating fade={props.fade} notices={props.notices}>
      <header class={styles.top}>
        <div class={styles.inner}>
          <Show when={props.back?.href || props.back?.onClick}>
            <ActionIsland>
              <Button
                variant="ghost"
                icon={ArrowLeftIcon}
                size="sm"
                href={props.back?.href}
                label={props.back?.label}
                data-flat
                onClick={() => {
                  const href = props.back?.href;
                  if (href) navigate(href);
                  else props.back?.onClick?.();
                }}
              />
            </ActionIsland>
          </Show>
          <div
            class={styles.title}
            classList={{
              [styles.hidden ?? '']: props.titleAfterScroll && !scrolled(),
            }}
          >
            <TextMarquee render={() => props.title} />
          </div>
          <Show when={props.status}>
            <span class={styles.status} role="status">
              {props.status}
            </span>
          </Show>
          <Show when={props.actions}>
            <ActionIsland>{props.actions}</ActionIsland>
          </Show>
        </div>
      </header>
    </HeaderSection>
  );
}
