const DEAD_ZONE = 0.2;
const BUTTON_A = 0;
const BUTTON_START = 9;
const DPAD = { up: 12, down: 13, left: 14, right: 15 };

/** Reads the first connected gamepad with the standard layout. */
export class Controller {
  /** Stick position after the dead zone, length 0 to 1. Forward is up. */
  forward = 0;
  right = 0;
  /** True only on the poll where the button went down. */
  aPressed = false;
  startPressed = false;
  /** -1 or +1 on the poll where the stick or D-pad was pushed sideways. */
  step = 0;
  private lastSide = 0;
  private aHeld = false;
  private startHeld = false;

  get driving(): boolean {
    return this.forward !== 0 || this.right !== 0;
  }

  poll(): void {
    const pad = this.find();
    const down = (i: number) => pad?.buttons[i]?.pressed ?? false;
    const a = down(BUTTON_A);
    const start = down(BUTTON_START);
    this.aPressed = a && !this.aHeld;
    this.startPressed = start && !this.startHeld;
    this.aHeld = a;
    this.startHeld = start;

    let x = pad?.axes[0] ?? 0;
    let y = -(pad?.axes[1] ?? 0);
    const dx = Number(down(DPAD.right)) - Number(down(DPAD.left));
    const dy = Number(down(DPAD.up)) - Number(down(DPAD.down));
    if (dx || dy) {
      x = dx;
      y = dy;
    }
    // Rescale past the dead zone, so slow driving starts from zero.
    const length = Math.hypot(x, y);
    const strength = Math.min(1, Math.max(0, (length - DEAD_ZONE) / (0.95 - DEAD_ZONE)));
    this.right = strength ? (x / length) * strength : 0;
    this.forward = strength ? (y / length) * strength : 0;
    const side = Math.abs(this.right) > 0.5 ? Math.sign(this.right) : 0;
    this.step = side !== this.lastSide ? side : 0;
    this.lastSide = side;
  }

  private find(): Gamepad | null {
    try {
      return navigator.getGamepads().find((p) => p?.connected && p.mapping === 'standard') ?? null;
    } catch {
      // Embedded pages can be denied gamepad access.
      return null;
    }
  }
}
