import { render } from 'solid-js/web';
import './index.css';
import './ui/hud.css';
import './ui/title.css';
import './ui/dialogs.css';
import './ui/touch.css';
import { App } from './ui/App';
import { createAppStore } from './ui/store';
import { GameController, parseUrlOptions } from './game/loop';
import { Renderer } from './render/Renderer';

const root = document.getElementById('app');
if (!root) throw new Error('#app root element missing');

const store = createAppStore();
const game = new GameController(store, parseUrlOptions(window.location.search), (host) => Renderer.create(host));

window.addEventListener('error', () => store[1]('error', (e) => e ?? 'generic'));
window.addEventListener('unhandledrejection', () => store[1]('error', (e) => e ?? 'generic'));

render(() => <App state={store[0]} actions={game} />, root);
game.start();

if (import.meta.hot) {
  import.meta.hot.dispose(() => game.destroy());
}
