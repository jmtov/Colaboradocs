import FailedIcon from 'lucide-solid/icons/circle-x';
import RefreshIcon from 'lucide-solid/icons/rotate-cw';
import WifiOffIcon from 'lucide-solid/icons/wifi-off';
import { createEffect, on } from 'solid-js';
import { useOnline } from '@/shared/offline/online';
import StateCard from '@/shared/ui/StateCard/StateCard';

type Props = {
  /** Lo que no cargó, con su artículo: «los documentos», «las tareas». */
  subject: string;
  onRetry: () => void;
  /** La versión baja, para un hueco dentro de un panel. */
  compact?: boolean;
};

/**
 * Una lista que no pudo cargar: «Sin conexión» si el navegador no tiene red, «No se pudo cargar» si la
 * tiene. Los dos con «Reintentar»; al volver la red, además, vuelve a pedir sola.
 */
export default function LoadFailure(props: Props) {
  const online = useOnline();
  createEffect(on(online, (now) => now && props.onRetry(), { defer: true }));

  return (
    <StateCard
      compact={props.compact}
      icon={online() ? FailedIcon : WifiOffIcon}
      title={online() ? 'No se pudo cargar' : 'Sin conexión'}
      description={
        online()
          ? `No pudimos traer ${props.subject}. Intenta de nuevo.`
          : `Verás ${props.subject} cuando vuelva la red.`
      }
      action={{
        label: 'Reintentar',
        icon: RefreshIcon,
        onClick: props.onRetry,
      }}
    />
  );
}
