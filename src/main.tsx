import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

// Register bundled local Japanese font relative to Vite's BASE_URL so subdirectory deployments
// (e.g. '/pdf-editor/' or GitHub Pages repo subpath) work cleanly offline without external CDNs.
if (typeof FontFace !== 'undefined' && typeof document !== 'undefined' && document.fonts) {
  const baseUrl = import.meta.env.BASE_URL || '/';
  const jpFontFace = new FontFace(
    'LocalJapaneseFont',
    `url("${baseUrl}fonts/JPFont-Regular.ttf") format("truetype")`,
    { weight: '400', style: 'normal', display: 'swap' },
  );
  jpFontFace
    .load()
    .then((loaded) => {
      document.fonts.add(loaded);
    })
    .catch((err) => {
      console.warn('Local font registration skipped:', err);
    });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
