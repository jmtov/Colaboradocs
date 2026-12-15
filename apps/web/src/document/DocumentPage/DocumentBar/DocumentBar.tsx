import { Button } from '@colaboradocs/review-ui';
import ArrowLeftIcon from 'lucide-solid/icons/arrow-left';
import { useHideOfflineNotice } from '@/shared/offline/OfflineNotice/OfflineNotice.hooks';
import { navigate } from '@/shared/router/router';
import HeaderSection from '@/shared/ui/HeaderSection/HeaderSection';
import UserMenu from '@/shared/ui/UserMenu/UserMenu';
import styles from './DocumentBar.module.css';

/**
 * La barra de un documento que no se pudo mostrar (sin red, error): solo volver y el menú de la cuenta.
 * Así quien llega a un hueco no se queda sin salida; el resto de la barra necesita el documento.
 */
export default function DocumentBar() {
  // Aquí el documento no cargó: «mostrando la copia» sería contradictorio.
  useHideOfflineNotice();
  return (
    <HeaderSection>
      <header class={styles.top}>
        <div class={styles.inner}>
          <Button
            icon={ArrowLeftIcon}
            size="sm"
            href="/"
            aria-label="Volver a los documentos"
            title="Volver a los documentos"
            onClick={() => navigate('/')}
          />
          <div class={styles.account}>
            <UserMenu />
          </div>
        </div>
      </header>
    </HeaderSection>
  );
}
