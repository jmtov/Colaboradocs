import { useOverlay, useReview } from '@colaboradocs/review-ui';
import { Menu, type MenuGroup } from '@enrique/ui';
import BellIcon from 'lucide-solid/icons/bell';
import CloudCheckIcon from 'lucide-solid/icons/cloud-check';
import DownloadIcon from 'lucide-solid/icons/download';
import ListChecksIcon from 'lucide-solid/icons/list-checks';
import LogOutIcon from 'lucide-solid/icons/log-out';
import PrinterIcon from 'lucide-solid/icons/printer';
import SettingsIcon from 'lucide-solid/icons/settings';
import { Show } from 'solid-js';
import { useOfflineCopy } from '@/shared/offline/offlineCopy.hooks';
import NotificationsSheet from '@/shared/ui/Notifications/components/NotificationsSheet/NotificationsSheet';
import { useUserMenu } from '@/shared/ui/UserMenu/UserMenu.hooks';
import styles from './DocumentMenu.module.css';

type Props = {
  documentId: string;
  documentTitle: string;
  /** Sin regreso a la home no hay otra vía a lo de la cuenta: entra aquí. */
  withAccount: boolean;
  onPrint: () => void;
};

/** El «⋯» de un documento: lo secundario. El punto avisa de notificaciones sin leer. */
export default function DocumentMenu(props: Props) {
  const review = useReview();
  const overlay = useOverlay();
  const account = useUserMenu();
  const offlineCopy = useOfflineCopy(
    'document',
    () => props.documentId,
    () => ({ title: props.documentTitle }),
  );
  const unread = () => review.notifications.data()?.unread ?? 0;

  const groups = (): MenuGroup[] => [
    {
      items: [
        {
          icon: BellIcon,
          label: 'Notificaciones',
          description: unread() > 0 ? `${unread()} sin leer` : undefined,
          onSelect: () => void overlay.sheet(NotificationsSheet, {}),
        },
        {
          icon: ListChecksIcon,
          label: 'Cómo revisar',
          onSelect: account.openHowTo,
        },
      ],
    },
    {
      items: [
        {
          icon: offlineCopy.downloaded() ? CloudCheckIcon : DownloadIcon,
          label: offlineCopy.label(),
          disabled: offlineCopy.busy(),
          onSelect: () => void offlineCopy.toggle(),
        },
        { icon: PrinterIcon, label: 'Imprimir', onSelect: props.onPrint },
      ],
    },
    {
      items: props.withAccount
        ? [
            {
              icon: SettingsIcon,
              label: 'Configuración',
              onSelect: account.goToSettings,
            },
            { icon: LogOutIcon, label: 'Salir', onSelect: account.logout },
          ]
        : [],
    },
  ];

  return (
    <span class={styles.wrap}>
      <Menu label="Más opciones del documento" groups={groups()} />
      <Show when={unread() > 0}>
        <span class={styles.dot} aria-hidden="true" />
      </Show>
    </span>
  );
}
