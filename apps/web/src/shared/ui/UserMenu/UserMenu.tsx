import { MenuItem, MenuPanel } from '@colaboradocs/review-ui';
import { Button } from '@enrique/ui';
import EllipsisVerticalIcon from 'lucide-solid/icons/ellipsis-vertical';
import ListChecksIcon from 'lucide-solid/icons/list-checks';
import LogOutIcon from 'lucide-solid/icons/log-out';
import SettingsIcon from 'lucide-solid/icons/settings';
import { Show } from 'solid-js';
import Avatar from '@/shared/ui/Avatar/Avatar';
import { howToAvailable } from '@/shared/ui/HowToReview/howto.state';
import { useUserMenu } from './UserMenu.hooks';
import styles from './UserMenu.module.css';

/**
 * Tres puntos en el encabezado, el mismo en toda página (lo de la cuenta, nada del documento). Secciones
 * separadas por una línea: quién eres · cómo revisar · configuración (ahí está el tema) · salir.
 */
export default function UserMenu() {
  const userMenu = useUserMenu();

  return (
    <>
      <Button
        icon={EllipsisVerticalIcon}
        size="sm"
        ref={userMenu.refs.trigger}
        label="Menú de la sesión"
        aria-haspopup="true"
        aria-expanded={userMenu.open()}
        onClick={userMenu.toggle}
      />
      <MenuPanel
        ref={(element) => {
          userMenu.refs.menu = element;
        }}
        onToggle={userMenu.onToggle}
        wide
      >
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
        <Show when={howToAvailable()}>
          <div class={styles.group}>
            <MenuItem
              icon={ListChecksIcon}
              label="Cómo revisar"
              onClick={userMenu.openHowTo}
            />
          </div>
        </Show>
        <div class={styles.group}>
          <MenuItem
            icon={SettingsIcon}
            label="Configuración"
            description={
              userMenu.me()?.isAdmin
                ? 'Perfil, accesos y etiquetas'
                : 'Tu perfil'
            }
            onClick={userMenu.goToSettings}
          />
        </div>
        <div class={styles.group}>
          <MenuItem icon={LogOutIcon} label="Salir" onClick={userMenu.logout} />
        </div>
      </MenuPanel>
    </>
  );
}
