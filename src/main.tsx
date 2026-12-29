import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/views.css';
import './styles/overlay.css';
import './styles/trade-overlay.css';
import App from './App';

const params = new URLSearchParams(window.location.search);
if (params.get('overlay') === '1') {
  document.documentElement.classList.add('overlay-window');
}
if (params.get('tradeOverlay') === '1') {
  document.documentElement.classList.add('trade-overlay-window');
  if (window.poeMirrorTrader) document.documentElement.classList.add('trade-overlay-window--desktop');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
