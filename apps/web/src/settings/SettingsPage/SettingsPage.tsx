import { AccessPanel, type PersonSheetProps } from '@colaboradocs/review-ui';
import { TabContent } from '@enrique/ui';
import TagIcon from 'lucide-solid/icons/tag';
import UserIcon from 'lucide-solid/icons/user';
import UsersIcon from 'lucide-solid/icons/users';
import { type JSX, Match, Show, Switch } from 'solid-js';
import PersonFormSheet from '@/person/components/PersonFormSheet/PersonFormSheet';
import { usePersonAvatar } from '@/person/person.hooks';
import { usePresence } from '@/shared/presence/presence.hooks';
import { type SettingsPageName, settingsPath } from '@/shared/router/router';
import IslandBar from '@/shared/ui/IslandBar/IslandBar';
import PresenceMark from '@/shared/ui/PresenceStack/components/PresenceMark/PresenceMark';
import Tabs, { type TabEntry } from '@/shared/ui/Tabs/Tabs';
import AccessToolbar from './components/AccessToolbar/AccessToolbar';
import LabelRolesPanel from './components/LabelRolesPanel/LabelRolesPanel';
import ProfilePanel from './components/ProfilePanel/ProfilePanel';
import { SETTINGS_ORDER, SETTINGS_TITLES } from './SettingsPage.constants';
import { useSettingsPage } from './SettingsPage.hooks';
import styles from './SettingsPage.module.css';

type Props = {
  page: SettingsPageName;
  /** Los datos de contacto, propios o (con `reviewer`) de otra persona; los arma quien los conoce. */
  contact?: (reviewer?: { id: string; name: string }) => JSX.Element;
};

const TAB_ICONS = {
  profile: UserIcon,
  access: UsersIcon,
  labels: TagIcon,
};

/** Configuración: el encabezado de siempre, las secciones en tabs (perfil para todas las personas; personas y roles de etiqueta, para admins) y, debajo, la que toca. */
export default function SettingsPage(props: Props) {
  const settings = useSettingsPage(() => props.page);
  const avatarOf = usePersonAvatar();
  const presence = usePresence();

  const PersonSheet = (sheet: PersonSheetProps) => (
    <PersonFormSheet
      {...sheet}
      extra={
        sheet.person &&
        props.contact?.({ id: sheet.person.id, name: sheet.person.name })
      }
    />
  );

  const tabs = (): TabEntry[] =>
    (['profile', 'access', 'labels'] as const)
      .filter((page) => page === 'profile' || settings.isAdmin())
      .map((page) => ({
        key: page,
        label: SETTINGS_TITLES[page],
        href: settingsPath(page),
        icon: TAB_ICONS[page],
      }));

  return (
    <>
      <IslandBar
        titleAfterScroll
        back={{ label: 'Inicio', href: '/' }}
        title="Configuración"
        status={settings.offline() ? 'Sin conexión' : ''}
      />
      <main class={styles.page}>
        <section class={`${styles.inner} ${styles.intro}`}>
          <h1 class={styles.title}>Configuración</h1>
        </section>
        <Show when={tabs().length > 1}>
          <Tabs
            label="Secciones de la configuración"
            tabs={tabs()}
            current={props.page}
            roomy
          />
        </Show>
        <Show
          when={settings.allowed()}
          fallback={
            <div class={`${styles.inner} ${styles.content}`}>
              <p class={styles.denied}>Solo para administradores</p>
            </div>
          }
        >
          <div class={`${styles.inner} ${styles.content}`}>
            <TabContent current={props.page} order={SETTINGS_ORDER}>
              {(shown) => (
                <Switch>
                  <Match when={shown() === 'profile'}>
                    <ProfilePanel extra={props.contact?.()} />
                  </Match>
                  <Match when={shown() === 'access'}>
                    <AccessPanel
                      Toolbar={AccessToolbar}
                      PersonSheet={PersonSheet}
                      avatarOf={(person) => (
                        <PresenceMark
                          active={presence.isOnline(person.id, person.name)}
                        >
                          {avatarOf(
                            person.id,
                            person.name,
                            person.avatarAt,
                            'md',
                          )()}
                        </PresenceMark>
                      )}
                    />
                  </Match>
                  <Match when={shown() === 'labels'}>
                    <LabelRolesPanel />
                  </Match>
                </Switch>
              )}
            </TabContent>
          </div>
        </Show>
      </main>
    </>
  );
}
