import { Avatar, Menu, type MenuGroup } from '@enrique/ui';
import ListChecksIcon from 'lucide-solid/icons/list-checks';
import LogOutIcon from 'lucide-solid/icons/log-out';
import SettingsIcon from 'lucide-solid/icons/settings';
import { onMount, Show } from 'solid-js';
import { howToAvailable } from '@/shared/ui/HowToReview/howto.state';
import NotificationsButton from '@/shared/ui/Notifications/NotificationsButton';
import { useUserMenu } from './UserMenu.hooks';
import styles from './UserMenu.module.css';

/**
 * La foto de quien tiene la sesión en el encabezado, el mismo en toda página (lo de la cuenta, nada del documento). Secciones
 * separadas por una línea: quién eres · cómo revisar · configuración (ahí está el tema) · salir.
 */
export default function UserMenu() {
  const userMenu = useUserMenu();

  onMount(userMenu.loadAvatar);

  /** El ícono del botón: la foto llena el recuadro; sin ella, las iniciales. */
  const face = () => (
    <Avatar
      name={userMenu.me()?.name ?? ''}
      src={userMenu.avatar()}
      class={styles.face}
    />
  );

  const header = () => (
    <Show when={userMenu.me()}>
      {(reviewer) => (
        <div class={styles.who}>
          <Avatar name={reviewer().name} src={userMenu.avatar()} />
          <div class={styles.whoText}>
            <Show when={reviewer().isAdmin}>
              <span class={styles.kicker}>Admin</span>
            </Show>
            <span class={styles.name}>{reviewer().name}</span>
            <Show when={reviewer().municipality}>
              {(municipality) => (
                <span class={styles.municipality}>{municipality()}</span>
              )}
            </Show>
          </div>
        </div>
      )}
    </Show>
  );

  const groups = (): MenuGroup[] => [
    {
      items: howToAvailable()
        ? [
            {
              icon: ListChecksIcon,
              label: 'Cómo revisar',
              onSelect: userMenu.openHowTo,
            },
          ]
        : [],
    },
    {
      items: [
        {
          icon: SettingsIcon,
          label: 'Configuración',
          description: userMenu.me()?.isAdmin
            ? 'Perfil, personas y roles de etiqueta'
            : 'Tu perfil',
          onSelect: userMenu.goToSettings,
        },
      ],
    },
    {
      items: [{ icon: LogOutIcon, label: 'Salir', onSelect: userMenu.logout }],
    },
  ];

  return (
    <>
      <NotificationsButton />
      <Menu
        label="Menú de la sesión"
        trigger={{ icon: face, size: 'sm' }}
        header={header}
        groups={groups()}
      />
    </>
  );
}
