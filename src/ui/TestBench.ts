import { MAX_RANK, MOUNTED_WEAPONS, WEAPONS, type WeaponId } from '../game/GameConfig';
import type { WeaponManager } from '../weapons/WeaponManager';
import { button, h, hex, pips } from './dom';

export interface BenchActions {
  acquire(id: WeaponId): void;
  levelUp(): void;
  heal(): void;
  maxAll(): void;
  stripAll(): void;
  toggleGod(): boolean;
  toggleSpawning(): boolean;
  spawnHorde(): void;
  skipMinute(): void;
  callElite(): void;
  callBoss(): void;
  benchmark(): void;
}

/** Order of the number keys 1 to 7. */
export const BENCH_ORDER: WeaponId[] = [...MOUNTED_WEAPONS, 'cannon'];

/**
 * Development tools: hands out weapons and ranks on demand, and holds the
 * performance test. The number keys work only while it is open.
 */
export class TestBench {
  readonly root = h('aside', 'bench');
  private readonly rows = h('div', 'rows');
  private revision = -1;

  constructor(private readonly actions: BenchActions) {
    const toggle = (label: string, act: () => boolean) => {
      const b = button(label, '', () => b.setAttribute('aria-pressed', String(act())));
      b.setAttribute('aria-pressed', 'false');
      return b;
    };
    this.root.append(
      h('header', '', [h('strong', '', 'Test bench'), h('kbd', '', 'T')]),
      this.rows,
      h('div', 'grid', [
        button('Level up', '', () => actions.levelUp()),
        button('Heal', '', () => actions.heal()),
        button('Max weapons', '', () => actions.maxAll()),
        button('Strip weapons', '', () => actions.stripAll()),
        toggle('Invincible', () => actions.toggleGod()),
        toggle('Stop spawns', () => actions.toggleSpawning()),
        button('Spawn 40', '', () => actions.spawnHorde()),
        button('Skip 1 minute', '', () => actions.skipMinute()),
        button('Call a Warden', '', () => actions.callElite()),
        button('Go to the boss', '', () => actions.callBoss()),
      ]),
      button('Run performance test (20 s)', 'wide', () => actions.benchmark()),
    );
  }

  resetToggles(): void {
    for (const b of this.root.querySelectorAll('[aria-pressed]')) b.setAttribute('aria-pressed', 'false');
  }

  update(weapons: WeaponManager): void {
    if (weapons.revision === this.revision) return;
    this.revision = weapons.revision;
    this.rows.replaceChildren(
      ...BENCH_ORDER.map((id, i) => {
        const def = WEAPONS[id];
        const rank = weapons.rankOf(id);
        const b = button('', 'row', () => this.actions.acquire(id));
        b.disabled = rank >= MAX_RANK;
        const next = rank >= MAX_RANK ? 'Max rank' : def.ranks[rank].summary;
        b.append(h('kbd', '', String(i + 1)), h('span', 'name', def.name), pips(rank, MAX_RANK), h('small', '', rank ? next : `New: ${def.description}`));
        b.style.setProperty('--accent', hex(def.accent));
        return b;
      }),
    );
  }
}
