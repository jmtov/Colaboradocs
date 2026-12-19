import type { SheetLayerProps } from '@enrique/ui';
import SquarePenIcon from 'lucide-solid/icons/square-pen';
import SlidePanel from '../../../slide-panel/SlidePanel';
import ToolSheet from '../../../ui/ToolSheet/ToolSheet';

/** El panel de campos de la slide en una hoja. */
export default function SlidePanelSheet(props: SheetLayerProps) {
  return (
    <ToolSheet {...props} side="right" title="Campos" icon={<SquarePenIcon />}>
      <SlidePanel />
    </ToolSheet>
  );
}
