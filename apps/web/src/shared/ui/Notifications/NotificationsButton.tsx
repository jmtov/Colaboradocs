import { useOverlay, useReview } from '@colaboradocs/review-ui';
import BellIcon from 'lucide-solid/icons/bell';
import { Show } from 'solid-js';
import IndicatorButton from '@/shared/ui/IndicatorButton/IndicatorButton';
import NotificationsSheet from './components/NotificationsSheet/NotificationsSheet';

/** La campana del encabezado, con cuántos comentarios hay sin leer. */
export default function NotificationsButton() {
  const review = useReview();
  const overlay = useOverlay();
  const unread = () => review.notifications.data()?.unread ?? 0;

  return (
    <Show when={review.notifications.data()}>
      <IndicatorButton
        icon={BellIcon}
        count={unread()}
        label={
          unread() > 0
            ? `Notificaciones: ${unread()} sin leer`
            : 'Notificaciones'
        }
        onClick={() => void overlay.sheet(NotificationsSheet, {})}
      />
    </Show>
  );
}
