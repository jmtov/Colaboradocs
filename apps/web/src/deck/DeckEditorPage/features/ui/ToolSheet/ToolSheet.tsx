import { Sheet, type SheetLayerProps, useMediaQuery } from '@enrique/ui';
import type { JSX } from 'solid-js';
import { NARROW_QUERY } from '../../../DeckEditorPage.constants';
import { useCloseOnLeave } from '../closeOnLeave.hooks';

type Props = SheetLayerProps & {
  /** El lado por el que sale en pantalla ancha (en angosta siempre sale de abajo). */
  side: 'left' | 'right';
  title: string;
  icon?: JSX.Element;
  children: JSX.Element;
};

/**
 * La hoja de una herramienta del editor (lista de slides o campos). En pantalla angosta sale de abajo,
 * a pantalla completa. En ancha, por su lado (`side`) y sin velo: la vista previa de atrás sigue a la vista y usable.
 * El contenedor `data-deck-editor` le da al contenido las variables y clases del editor, que la hoja
 * (dibujada fuera de él) no hereda.
 */
export default function ToolSheet(props: Props) {
  const narrow = useMediaQuery(NARROW_QUERY);
  useCloseOnLeave(() => props.onClose());
  return (
    <Sheet
      open={props.open}
      title={props.title}
      icon={props.icon}
      side={narrow() ? 'bottom' : props.side}
      fullScreen={narrow()}
      modal={narrow()}
      closeButton
      autofocus={false}
      onClose={props.onClose}
    >
      <div data-deck-editor>{props.children}</div>
    </Sheet>
  );
}
