import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/barlow-condensed/900.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import './styles.css';

// Short links: mvmnttribe.com/santa-run opens the event with that short name. The server sends every
// single-segment path to this page; we turn it into the hash route the app already understands.
const path = window.location.pathname.replace(/^\/+|\/+$/g, '');
if (path && !path.includes('/') && !window.location.hash) {
  window.history.replaceState(null, '', `/#/e/${encodeURIComponent(path.toLowerCase())}`);
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
