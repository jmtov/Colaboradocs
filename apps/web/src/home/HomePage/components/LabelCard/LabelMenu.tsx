import { ActionMenu } from '@colaboradocs/review-ui';
import PinIcon from 'lucide-solid/icons/pin';
import PinOffIcon from 'lucide-solid/icons/pin-off';
import { usePin } from '../../pin.hooks';

/** El menú de la tarjeta de una etiqueta: por ahora, fijarla (o quitarla de fijados). */
export default function LabelMenu(props: { id: string; name: string }) {
  const pin = usePin('label', () => props.id);

  return (
    <ActionMenu
      label={`Acciones de «${props.name}»`}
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
