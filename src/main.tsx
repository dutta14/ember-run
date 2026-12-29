import { render } from 'solid-js/web';
import './index.css';
import './ui/overlays.css';
import './ui/hud.css';
import './ui/title.css';
import './ui/dialogs.css';
import './ui/touch.css';
import { App } from './ui/App';
import { createAppStore } from './ui/store';
import { GameController } from './game/loop';
import type { RendererFactory } from './game/rendererHost';
import { parseUrlOptions } from './game/urlOptions';
import { initialInputMode } from './game/input';
import { loadRenderer, probeWebGL2 } from './render/createRenderer';

const root = document.getElementById('app');
if (!root) throw new Error('#app root element missing');

const store = createAppStore({ input: initialInputMode() });
const factory: RendererFactory = { probe: probeWebGL2, load: loadRenderer };
const game = new GameController(store, parseUrlOptions(window.location.search), factory);

window.addEventListener('error', () => store[1]('error', (e) => e ?? 'generic'));
window.addEventListener('unhandledrejection', () => store[1]('error', (e) => e ?? 'generic'));

render(() => <App state={store[0]} actions={game} />, root);
game.start();

if (import.meta.hot) {
  import.meta.hot.dispose(() => game.destroy());
}
