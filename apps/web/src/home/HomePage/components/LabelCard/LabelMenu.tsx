import { Menu } from '@enrique/ui';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import PinIcon from 'lucide-solid/icons/pin';
import PinOffIcon from 'lucide-solid/icons/pin-off';
import { usePin } from '../../pin.hooks';

/** El menú de la tarjeta de una etiqueta: por ahora, fijarla (o quitarla de fijados). */
export default function LabelMenu(props: { id: string; name: string }) {
  const pin = usePin('label', () => props.id);

  return (
    <Menu
      label={`Acciones de «${props.name}»`}
      trigger={{ icon: EllipsisVerticalIcon, size: 'md' }}
      items={[
        {
          label: pin.label(),
          icon: pin.pinned() ? PinOffIcon : PinIcon,
          onSelect: pin.toggle,
        },
      ]}
    />
  );
}
