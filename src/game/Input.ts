const DRIVING = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

/** Held keys for driving, plus one callback for single presses. */
export class Input {
  private readonly held = new Set<string>();
  private dashQueued = false;

  constructor(onPress: (code: string) => void, onZoom: (delta: number) => void) {
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Stop the page from scrolling, but let Space press a focused button.
      if (DRIVING.has(e.code) && !(e.target instanceof HTMLButtonElement)) e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      if (e.code === 'Space') this.dashQueued = true;
      onPress(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.release());
    window.addEventListener('wheel', (e) => onZoom(Math.sign(e.deltaY)), { passive: true });
  }

  release(): void {
    this.held.clear();
    this.dashQueued = false;
  }

  private axis(plus: string[], minus: string[]): number {
    return Number(plus.some((k) => this.held.has(k))) - Number(minus.some((k) => this.held.has(k)));
  }

  /** +1 is forward (or up the screen). */
  get forward(): number {
    return this.axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']);
  }

  /** +1 is right. */
  get right(): number {
    return this.axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']);
  }

  takeDash(): boolean {
    const d = this.dashQueued;
    this.dashQueued = false;
    return d;
  }
}
