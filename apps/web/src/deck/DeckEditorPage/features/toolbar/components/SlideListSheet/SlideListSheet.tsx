import { type SheetLayerProps, useMediaQuery } from '@enrique/ui';
import LayersIcon from 'lucide-solid/icons/layers';
import { NARROW_QUERY } from '../../../../DeckEditorPage.constants';
import SlideList from '../../../slide-list/SlideList';
import ToolSheet from '../../../ui/ToolSheet/ToolSheet';

/** La lista de slides en una hoja. En pantalla angosta, elegir una slide la cierra; en ancha sigue abierta. */
export default function SlideListSheet(props: SheetLayerProps) {
  const narrow = useMediaQuery(NARROW_QUERY);
  return (
    <ToolSheet {...props} side="left" title="Slides" icon={<LayersIcon />}>
      <SlideList onSelect={() => narrow() && props.close()} />
    </ToolSheet>
  );
}
