import { render } from 'solid-js/web';
import App from './app/App';
import SharedDeckPage from './deck/SharedDeckPage/SharedDeckPage';
import { sharedToken } from './deck/shared.utils';
import PublicPage from './event/PublicPage/PublicPage';
import { publicRoute } from './event/PublicPage/public.utils';
import '@enrique/ui/tokens.css';
import './index.css';
import './ui-theme.css';
import { offline } from './shared/offline/offline';
import { applyStoredTheme } from './shared/ui/ThemeSwitch/theme.utils';

applyStoredTheme();
// Quien se inscribe o abre su invitación no carga la app: sin sesión, sin copia sin conexión.
const open = publicRoute(window.location.pathname, window.location.hash);
const shared = sharedToken(window.location.pathname, window.location.hash);
if (!open && shared === undefined) offline.register();

const root = document.getElementById('root');
if (root) {
  render(() => {
    if (shared !== undefined) return <SharedDeckPage token={shared} />;
    return open ? <PublicPage route={open} /> : <App />;
  }, root);
}

// iOS solo aplica `:active` al tocar si alguien escucha el toque.
document.addEventListener('touchstart', () => {}, { passive: true });
