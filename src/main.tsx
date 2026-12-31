import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/app.css';
import './styles/v6.css';
import './styles/academy-overlay.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

// Register PWA service worker for offline Mobile TFT companion support (web origins only)
if (
  'serviceWorker' in navigator &&
  /^https?:$/.test(window.location.protocol) &&
  !window.location.search.includes('mode=overlay')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
