import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from '@/app/App';
import 'leaflet/dist/leaflet.css';
import '../../../packages/config/brand/brand.css';
import '@/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Offline shell and push notifications ("Șoferul a ajuns" with the app closed).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/client-sw.js').catch(() => undefined);
  });
}
