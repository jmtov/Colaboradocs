import { installPopoverPolyfill } from '@colaboradocs/review-ui';
import { render } from 'solid-js/web';
import App from './app/App';
import '@enrique/ui/tokens.css';
import './index.css';
import './ui-theme.css';
import { offline } from './shared/offline/offline';
import { applyStoredTheme } from './shared/ui/ThemeSwitch/theme.utils';

installPopoverPolyfill();
applyStoredTheme();
offline.register();

const root = document.getElementById('root');
if (root) render(() => <App />, root);

// iOS solo aplica `:active` al tocar si alguien escucha el toque.
document.addEventListener('touchstart', () => {}, { passive: true });
