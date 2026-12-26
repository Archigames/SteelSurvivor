import type { SteeringMode } from '../game/GameConfig';
import type { GameState } from '../game/GameState';
import { formatTime, type RunStats } from '../progression/RunStats';
import type { FrameReport } from '../utils/Performance';
import { button, h } from './dom';

export interface ScreenActions {
  start(): void;
  resume(): void;
  restart(): void;
  toggleSteering(): void;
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
  private readonly steeringLabels: HTMLElement[] = [];
  private readonly menu: HTMLElement;
  private readonly pause: HTMLElement;
  private readonly over: HTMLElement;
  private readonly overStats = h('dl', 'stats');
  private readonly result: HTMLElement;
  private readonly resultStats = h('dl', 'stats');
  private showingResult = false;

  constructor(private readonly actions: ScreenActions) {
    this.menu = h('section', 'screen menu', [
      h('div', 'menu-body', [
        h('h1', '', 'IRON SWARM'),
        h('p', 'lead', 'You are the tank. Every weapon you find gets bolted on.'),
        button('Start run', 'primary', () => actions.start()),
        this.steeringButton(),
        this.controls(),
      ]),
    ]);
    this.pause = this.panel('Paused', [
      button('Resume', 'primary', () => actions.resume()),
      button('Restart run', '', () => actions.restart()),
      this.steeringButton(),
      this.controls(),
    ]);
    this.over = this.panel('Tank destroyed', [this.overStats, button('Restart run', 'primary', () => actions.restart())]);
    this.result = this.panel('Performance result', [this.resultStats, button('Back to a fresh run', 'primary', () => actions.restart())]);
    this.root.append(this.menu, this.pause, this.over, this.result);
    this.show('MENU');
  }

  private panel(title: string, content: Node[]): HTMLElement {
    return h('section', 'screen', [h('div', 'panel', [h('h2', '', title), ...content])]);
  }

  private steeringButton(): HTMLElement {
    const b = button('', 'steering', () => this.actions.toggleSteering());
    this.steeringLabels.push(b);
    return b;
  }

  private controls(): HTMLElement {
    const row = (keys: string[], text: string) => h('li', '', [h('span', '', keys.map(key)), h('em', '', text)]);
    return h('ul', 'controls', [
      row(['W', 'A', 'S', 'D'], 'Drive. Arrow keys work too'),
      row(['Space'], 'Dash'),
      row(['1', '–', '7'], 'Add or upgrade a weapon'),
      row(['T'], 'Test bench'),
      row(['M'], 'Switch steering'),
      row(['F'], 'Performance readout'),
      row(['Esc', 'P'], 'Pause'),
    ]);
  }

  setSteering(mode: SteeringMode): void {
    for (const l of this.steeringLabels)
      l.textContent = mode === 'tank' ? 'Steering: tank (A and D turn the hull)' : 'Steering: arcade (drive where you press)';
  }

  show(state: GameState): void {
    if (state !== 'PAUSED') this.showingResult = false;
    this.menu.hidden = state !== 'MENU';
    this.pause.hidden = state !== 'PAUSED' || this.showingResult;
    this.over.hidden = state !== 'GAME_OVER';
    this.result.hidden = !this.showingResult;
  }

  fillGameOver(stats: RunStats, weapons: string): void {
    this.fill(this.overStats, [
      ['Survived', formatTime(stats.time)],
      ['Enemies destroyed', String(stats.kills)],
      ['XP collected', String(stats.xp)],
      ['Weapons', weapons],
    ]);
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
