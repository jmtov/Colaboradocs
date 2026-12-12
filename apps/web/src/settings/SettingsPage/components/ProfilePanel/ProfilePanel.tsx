import { Button } from '@colaboradocs/review-ui';
import ImageIcon from 'lucide-solid/icons/image';
import LogOutIcon from 'lucide-solid/icons/log-out';
import TrashIcon from 'lucide-solid/icons/trash';
import XIcon from 'lucide-solid/icons/x';
import { For, Show } from 'solid-js';
import Avatar from '@/shared/ui/Avatar/Avatar';
import { FieldGroup, FieldRow } from '@/shared/ui/FieldGroup/FieldGroup';
import LoadFailure from '@/shared/ui/LoadFailure/LoadFailure';
import SectionTitle from '@/shared/ui/SectionTitle/SectionTitle';
import ThemeSwitch from '@/shared/ui/ThemeSwitch/ThemeSwitch';
import { useProfilePanel } from './ProfilePanel.hooks';
import styles from './ProfilePanel.module.css';

/** El perfil: quién eres, el tema y los dispositivos con sesión. */
export default function ProfilePanel() {
  const profile = useProfilePanel();
  let fileInput: HTMLInputElement | undefined;

  return (
    <div class={styles.panel}>
      <Show when={profile.me()}>
        {(me) => (
          <FieldGroup title="Cuenta">
            <div class={styles.photo}>
              <Avatar name={me().name} src={profile.avatar()} size="lg" />
              <div class={styles.photoActions}>
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/*"
                  class={styles.file}
                  aria-label="Imagen de perfil"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    if (file) profile.pickAvatar(file);
                  }}
                />
                <Button
                  icon={ImageIcon}
                  size="sm"
                  onClick={() => fileInput?.click()}
                >
                  {profile.avatar() ? 'Cambiar imagen' : 'Subir imagen'}
                </Button>
                <Show when={profile.avatar()}>
                  <Button
                    icon={TrashIcon}
                    size="sm"
                    onClick={profile.removeAvatar}
                  >
                    Quitar
                  </Button>
                </Show>
              </div>
            </div>
            <FieldRow label="Nombre">
              <span class={styles.value}>{me().name}</span>
            </FieldRow>
            <FieldRow label="Acceso">
              <span class={styles.value}>{profile.role()}</span>
            </FieldRow>
            <Show when={me().municipality}>
              {(municipality) => (
                <FieldRow label="Municipio">
                  <span class={styles.value}>{municipality()}</span>
                </FieldRow>
              )}
            </Show>
          </FieldGroup>
        )}
      </Show>

      <div class={styles.block}>
        <SectionTitle>Dispositivos</SectionTitle>
        <Show
          when={profile.devices()}
          fallback={
            <Show
              when={!profile.devices.loading}
              fallback={<p class={styles.hint}>Cargando…</p>}
            >
              <LoadFailure
                compact
                subject="los dispositivos"
                onRetry={profile.retryDevices}
              />
            </Show>
          }
        >
          {(data) => (
            <>
              <p class={styles.hint}>
                {data().devices.length} de {data().max} dispositivos con sesión.
                Si cierras uno, quien lo use tendrá que entrar de nuevo con el
                PIN.
              </p>
              <ul class={styles.list}>
                <For each={data().devices}>
                  {(device) => (
                    <li class={styles.device}>
                      <span class={styles.deviceInfo}>
                        <span class={styles.deviceName}>
                          {device.current
                            ? 'Este dispositivo'
                            : `Dispositivo ${device.id.slice(0, 6)}`}
                        </span>
                        <span class={styles.hint}>
                          Desde el{' '}
                          {new Date(device.firstSeenAt).toLocaleDateString(
                            'es',
                            { day: 'numeric', month: 'long', year: 'numeric' },
                          )}
                        </span>
                      </span>
                      <Button
                        icon={XIcon}
                        size="sm"
                        onClick={() => profile.closeDevice(device)}
                      >
                        Cerrar sesión
                      </Button>
                    </li>
                  )}
                </For>
              </ul>
            </>
          )}
        </Show>
      </div>

      <div class={styles.block}>
        <SectionTitle>Tema</SectionTitle>
        <ThemeSwitch fill />
      </div>

      <Button icon={LogOutIcon} onClick={profile.logout}>
        Salir
      </Button>
    </div>
  );
}
