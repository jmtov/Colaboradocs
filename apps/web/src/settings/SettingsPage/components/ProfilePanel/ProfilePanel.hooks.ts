import type { MyDevice, MyDevices } from '@colaboradocs/review-core';
import { useOverlay, useReview, useSnackbar } from '@colaboradocs/review-ui';
import { useOverlay as useDialogs } from '@enrique/ui';
import { createResource, onMount } from 'solid-js';
import { resizeToAvatar } from '@/shared/ui/Avatar/avatar.utils';

/** Cómo se llama cada nivel de acceso. */
function roleOf(me: { isAdmin: boolean; isAgent: boolean }): string {
  if (me.isAdmin) return 'Administración';
  if (me.isAgent) return 'Asistente';
  return 'Persona';
}

/** Lo propio de quien entró: sus datos, su tema y los dispositivos donde tiene sesión (puede cerrarlos). */
export function useProfilePanel() {
  const review = useReview();
  const snackbar = useSnackbar();
  const dialogs = useDialogs();

  const me = () => review.snapshot()?.me ?? review.session()?.reviewer;

  onMount(() => void review.avatar.load());

  /** Reduce la imagen elegida y la sube; si no es una imagen que se pueda abrir, avisa. */
  async function pickAvatar(file: File) {
    const image = await resizeToAvatar(file);
    if (!image) {
      snackbar.error(
        'Esa imagen no se pudo usar. Prueba con una foto JPG, PNG o WebP.',
      );
      return;
    }
    const result = await review.avatar.save(image);
    if (!result.ok) snackbar.error(result.message);
  }

  async function removeAvatar() {
    const result = await review.avatar.remove();
    if (!result.ok) snackbar.error(result.message);
  }

  const [devices, { refetch }] = createResource<MyDevices | null>(async () => {
    try {
      return await review.fetchMyDevices();
    } catch {
      return null;
    }
  });

  async function closeDevice(device: MyDevice) {
    const confirmed = await dialogs.confirm({
      title: device.current
        ? 'Cerrar la sesión de este dispositivo'
        : 'Cerrar la sesión de ese dispositivo',
      message: device.current
        ? 'Tendrás que volver a entrar con tu PIN.'
        : 'Quien lo use tendrá que volver a entrar con el PIN.',
      confirmLabel: 'Cerrar sesión',
      tone: 'danger',
    });
    if (!confirmed) return;
    try {
      await review.deleteMyDevice(device.id);
    } catch {
      snackbar.error('No se pudo cerrar la sesión de ese dispositivo.');
      return;
    }
    if (device.current) review.logout();
    else await refetch();
  }

  return {
    me,
    avatar: review.avatar.url,
    pickAvatar: (file: File) => void pickAvatar(file),
    removeAvatar: () => void removeAvatar(),
    role: () => {
      const person = me();
      return person ? roleOf(person) : '';
    },
    devices,
    retryDevices: () => void refetch(),
    closeDevice: (device: MyDevice) => void closeDevice(device),
    logout: () => review.logout(),
  };
}
