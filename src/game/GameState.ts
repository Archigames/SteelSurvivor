export type GameState =
  | 'MENU'
  | 'PLAYING'
  | 'LEVEL_UP'
  | 'PAUSED'
  | 'BOSS_INTRO'
  | 'VICTORY'
  | 'GAME_OVER';

/** The only place that knows the current state. Exactly one state is active. */
export class StateController {
  private state: GameState = 'MENU';
  constructor(private readonly onChange: (next: GameState, prev: GameState) => void) {}

  get current(): GameState {
    return this.state;
  }

  is(state: GameState): boolean {
    return this.state === state;
  }

  set(next: GameState): void {
    if (next === this.state) return;
    const prev = this.state;
    this.state = next;
    this.onChange(next, prev);
  }
}
