import { createRoot } from 'solid-js';
import { render } from 'solid-js/web';
import { App } from './App';
import { StudioContext } from './context';
import { httpSaveClient } from './saveClient';
import { createStudio } from './store';
import './styles/tokens.css';
import './styles/studio.css';

const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
// The store lives for the page's lifetime; its root is never disposed.
const studio = createRoot(() => createStudio({ client: httpSaveClient, storage: window.localStorage, reducedMotion: () => reduced?.matches ?? false }));

const root = document.getElementById('root');
if (!root) throw new Error('studio: #root missing from index.html');
render(
  () => (
    <StudioContext.Provider value={studio}>
      <App />
    </StudioContext.Provider>
  ),
  root,
);
