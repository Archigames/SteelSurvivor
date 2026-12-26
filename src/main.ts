import './style.css';
import { Game } from './game/Game';

const game = new Game(document.querySelector('#view')!, document.querySelector('#ui')!);
game.run();

// Handle for automated browser checks. Add ?debug to the address to get it.
if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, { ironSwarm: game });
}
