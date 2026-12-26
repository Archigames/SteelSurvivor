import { ENEMIES, MAX_RANK, RUN } from '../game/GameConfig';
import type { ExperienceSystem } from '../progression/ExperienceSystem';
import { formatTime, type RunStats } from '../progression/RunStats';
import type { Enemy } from '../enemies/Enemy';
import type { Tank } from '../player/Tank';
import type { WeaponManager } from '../weapons/WeaponManager';
import { h, hex, pips } from './dom';

/** Reads game state once per frame and touches the DOM only on change. */
export class HUD {
  readonly root = h('div', 'hud');
  private readonly timer = h('div', 'timer', '00:00');
  private readonly goal = h('div', 'goal');
  private readonly kills = h('b', '', '0');
  private readonly level = h('b', '', '1');
  private readonly xpFill = h('i');
  private readonly hpFill = h('i');
  private readonly hpText = h('b');
  private readonly dashFill = h('i');
  private readonly dash = h('div', 'bar dash', [h('span', '', 'Dash'), h('div', 'track', [this.dashFill]), h('b', '', 'Space')]);
  private readonly health = h('div', 'bar health', [h('span', '', 'Armor'), h('div', 'track', [this.hpFill]), this.hpText]);
  private readonly weapons = h('div', 'weapons');
  private readonly vignette = h('div', 'vignette');
  private readonly bossFill = h('i');
  private readonly bossBar = h('div', 'boss', [h('b', '', ENEMIES.boss.name), h('div', 'track', [this.bossFill])]);
  private readonly banner = h('div', 'banner');
  private readonly toast = h('div', 'toast');
  private readonly cache = new Map<string, string | number>();
  private toastTimer = 0;
  private hurt = 0;

  constructor() {
    this.root.append(
      this.vignette,
      h('div', 'xpbar', [this.xpFill]),
      h('div', 'top', [this.timer, this.goal, this.bossBar]),
      h('div', 'score', [
        h('div', '', [h('span', '', 'Kills'), this.kills]),
        h('div', '', [h('span', '', 'Level'), this.level]),
      ]),
      h('div', 'status', [this.health, this.dash]),
      this.weapons,
      this.toast,
      this.banner,
    );
    this.toast.setAttribute('role', 'status');
  }

  private changed(key: string, value: string | number): boolean {
    if (this.cache.get(key) === value) return false;
    this.cache.set(key, value);
    return true;
  }

  /** Large announcement across the screen, or null to remove it. */
  announce(title: string | null, note = ''): void {
    this.banner.replaceChildren(...(title ? [h('strong', '', title), h('span', '', note)] : []));
    this.banner.classList.toggle('show', title !== null);
  }

  flashDamage(): void {
    this.hurt = 1;
  }

  message(text: string, seconds = 2): void {
    this.toast.textContent = text;
    this.toast.classList.add('show');
    this.toastTimer = seconds;
  }

  reset(): void {
    this.hurt = 0;
    this.toastTimer = 0;
    this.toast.classList.remove('show');
    this.announce(null);
  }

  update(dt: number, stats: RunStats, tank: Tank, weapons: WeaponManager, xp: ExperienceSystem, boss: Enemy | null): void {
    const { maxHealth, dashCooldown } = tank.stats;
    const second = Math.floor(stats.time);
    if (this.changed('time', second)) {
      this.timer.textContent = formatTime(stats.time);
      const left = RUN.bossSpawnTime - second;
      this.goal.textContent = left > 0 ? `Final boss in ${formatTime(left)}` : 'Destroy the boss to win';
    }
    if (this.changed('kills', stats.kills)) this.kills.textContent = String(stats.kills);
    // Levels that still wait for a choice do not count yet.
    const level = xp.level - xp.pending;
    if (this.changed('level', level)) this.level.textContent = String(level);
    const filled = Math.round((xp.progress / xp.needed) * 200) / 200;
    if (this.changed('xp', filled)) this.xpFill.style.transform = `scaleX(${filled})`;
    const bossHp = boss ? Math.ceil((boss.health / boss.maxHealth) * 500) / 500 : -1;
    if (this.changed('boss', bossHp)) {
      this.bossBar.hidden = !boss;
      this.bossFill.style.transform = `scaleX(${Math.max(0, bossHp)})`;
    }
    const hp = Math.ceil(tank.health);
    if (this.changed('hp', hp + maxHealth * 1000)) {
      this.hpFill.style.transform = `scaleX(${tank.health / maxHealth})`;
      this.hpText.textContent = `${hp} / ${maxHealth}`;
      this.health.classList.toggle('low', hp <= maxHealth * 0.3);
    }
    const ready = Math.round((1 - tank.control.dashCooldown / dashCooldown) * 100);
    if (this.changed('dash', ready)) {
      this.dashFill.style.transform = `scaleX(${ready / 100})`;
      this.dash.classList.toggle('ready', ready >= 100);
    }
    if (this.changed('weapons', weapons.revision)) this.drawWeapons(weapons);

    this.hurt = Math.max(0, this.hurt - dt * 2.4);
    const low = hp > 0 && hp <= maxHealth * 0.3 ? 0.35 : 0;
    const v = Math.round(Math.max(this.hurt, low) * 50) / 50;
    if (this.changed('hurt', v)) this.vignette.style.opacity = String(v);
    if (this.toastTimer > 0 && (this.toastTimer -= dt) <= 0) this.toast.classList.remove('show');
  }

  private drawWeapons(weapons: WeaponManager): void {
    const items = [weapons.cannon, ...weapons.slots].map((w) => {
      if (!w) return h('div', 'slot empty', [h('span', '', 'Empty')]);
      const el = h('div', 'slot', [h('span', '', w.def.short), pips(w.rank, MAX_RANK)]);
      el.style.setProperty('--accent', hex(w.def.accent));
      return el;
    });
    this.weapons.replaceChildren(...items);
  }
}
