import type { GameState } from '../game/GameState';
import { MAX_RANK } from '../game/GameConfig';
import type { WeaponManager } from '../weapons/WeaponManager';
import { formatTime, type RunStats } from '../progression/RunStats';
import type { FrameReport } from '../utils/Performance';
import { button, h, hex, pips } from './dom';

export interface ScreenActions {
  start(): void;
  resume(): void;
  restart(): void;
}

export interface BenchmarkResult extends FrameReport {
  enemies: number;
  drawCalls: number;
  triangles: number;
  resolution: string;
  gpu: string;
}

const key = (k: string) => h('kbd', '', k);

/** Start, pause, game-over and performance-result screens. */
export class Screens {
  readonly root = h('div', 'screens');
  private readonly menu: HTMLElement;
  private readonly pause: HTMLElement;
  private readonly over: HTMLElement;
  private readonly overTitle: HTMLElement;
  private readonly overStats = h('dl', 'stats');
  private readonly overWeapons = h('ul', 'loadout');
  private readonly result: HTMLElement;
  private readonly resultStats = h('dl', 'stats');
  private showingResult = false;

  constructor(actions: ScreenActions) {
    this.menu = h('section', 'screen menu', [
      h('div', 'menu-body', [
        h('h1', '', 'IRON SWARM'),
        h('p', 'lead', 'You are the tank. Level up, and bolt on another weapon.'),
        button('Start run', 'primary', () => actions.start()),
        this.controls(),
      ]),
    ]);
    this.pause = this.panel('Paused', [
      button('Resume', 'primary', () => actions.resume()),
      button('Restart run', '', () => actions.restart()),
      this.controls(),
    ]);
    this.over = this.panel('Tank destroyed', [this.overStats, this.overWeapons, button('Restart run', 'primary', () => actions.restart())]);
    this.overTitle = this.over.querySelector('h2')!;
    this.result = this.panel('Performance result', [this.resultStats, button('Back to a fresh run', 'primary', () => actions.restart())]);
    this.root.append(this.menu, this.pause, this.over, this.result);
    this.show('MENU');
  }

  private panel(title: string, content: Node[]): HTMLElement {
    return h('section', 'screen', [h('div', 'panel', [h('h2', '', title), ...content])]);
  }

  private controls(): HTMLElement {
    const row = (keys: string[], text: string) => h('li', '', [h('span', '', keys.map(key)), h('em', '', text)]);
    return h('ul', 'controls', [
      row(['W', 'A', 'S', 'D'], 'Drive. Arrow keys work too'),
      row(['Space'], 'Dash'),
      row(['1', '2', '3'], 'Choose an upgrade when you level up'),
      row(['T'], 'Test bench with performance test'),
      row(['F'], 'Performance readout'),
      row(['Esc', 'P'], 'Pause'),
      row(['Controller'], 'Left stick drives, A dashes, Start pauses'),
    ]);
  }

  /** Presses the main button of the visible screen, for controllers. */
  pressPrimary(): void {
    this.root.querySelector<HTMLButtonElement>('.screen:not([hidden]) .primary')?.click();
  }

  show(state: GameState): void {
    if (state !== 'PAUSED') this.showingResult = false;
    this.menu.hidden = state !== 'MENU';
    this.pause.hidden = state !== 'PAUSED' || this.showingResult;
    this.over.hidden = state !== 'GAME_OVER' && state !== 'VICTORY';
    this.result.hidden = !this.showingResult;
  }

  fillRunEnd(won: boolean, stats: RunStats, level: number, weapons: WeaponManager, boss: string): void {
    this.over.classList.toggle('won', won);
    this.overTitle.textContent = won ? 'Victory' : 'Tank destroyed';
    this.fill(this.overStats, [
      [won ? 'Finished in' : 'Survived', formatTime(stats.time)],
      ['Enemies destroyed', String(stats.kills)],
      ['Level', String(level)],
      ['Final boss', boss],
    ]);
    const total = Math.max(1, [...stats.damage.values()].reduce((a, b) => a + b, 0));
    const list = [weapons.cannon, ...weapons.slots]
      .filter((w) => w !== null)
      .map((w) => ({ w, damage: stats.damage.get(w.def.id) ?? 0 }))
      .sort((a, b) => b.damage - a.damage);
    this.overWeapons.replaceChildren(
      ...list.map(({ w, damage }) => {
        const bar = h('i');
        bar.style.transform = `scaleX(${damage / total})`;
        const row = h('li', '', [
          h('span', '', w.def.name), pips(w.rank, MAX_RANK), h('div', 'track', [bar]),
          h('b', '', `${Math.round((damage / total) * 100)}% damage`),
        ]);
        row.style.setProperty('--accent', hex(w.def.accent));
        return row;
      }),
    );
  }

  showResult(r: BenchmarkResult): void {
    this.showingResult = true;
    this.fill(this.resultStats, [
      ['Average', `${r.averageFps.toFixed(0)} FPS`],
      ['Slowest 1% of frames', `${r.onePercentLowFps.toFixed(0)} FPS`],
      ['Longest frame', `${r.worstFrameMs.toFixed(0)} ms`],
      ['CPU work per frame', `${r.averageWorkMs.toFixed(1)} ms`],
      ['Enemies on the field', r.enemies.toFixed(0)],
      ['Draw calls', String(r.drawCalls)],
      ['Triangles', `${Math.round(r.triangles / 1000)}k`],
      ['Resolution', r.resolution],
      ['Graphics', r.gpu],
    ]);
  }

  private fill(list: HTMLElement, rows: [string, string][]): void {
    list.replaceChildren(...rows.map(([k, v]) => h('div', '', [h('dt', '', k), h('dd', '', v)])));
  }
}
