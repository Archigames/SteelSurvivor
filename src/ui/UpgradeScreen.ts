import { MAX_RANK } from '../game/GameConfig';
import { describe, type BuildState, type Choice } from '../progression/UpgradeManager';
import { h, hex, pips } from './dom';
import type { Thumbnails } from './Thumbnails';

/** Ignores input this long after opening, so held keys cannot pick a card. */
const GUARD_MS = 350;

/** The level-up overlay. The run stands still until one card is chosen. */
export class UpgradeScreen {
  readonly root = h('section', 'screen upgrade');
  private readonly title = h('h2');
  private readonly note = h('p');
  private readonly cards = h('div', 'cards');
  private choices: Choice[] = [];
  private openedAt = 0;

  constructor(private readonly thumbnails: Thumbnails, private readonly onChoose: (c: Choice) => void) {
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'Choose an upgrade');
    this.root.append(h('div', 'upgrade-body', [this.title, this.note, this.cards]));
    this.root.hidden = true;
  }

  open(choices: Choice[], build: BuildState, level: number, waiting: number): void {
    this.choices = choices;
    this.openedAt = performance.now();
    this.title.textContent = `Level ${level}`;
    this.note.textContent = waiting > 0 ? `Choose one. ${waiting} more after this.` : 'Choose one.';
    this.cards.replaceChildren(
      ...choices.map((c, i) => {
        const t = describe(c, build);
        const el = h('button', `card ${t.rarity}`, [
          h('div', 'picture', [this.thumbnails.get(c), h('kbd', '', String(i + 1))]),
          h('div', 'badge', [h('span', '', t.badge), t.rarity === 'rare' ? h('b', '', 'Rare') : null]),
          h('strong', '', t.name),
          t.rank ? pips(t.rank, MAX_RANK) : null,
          h('p', '', t.effect),
          t.bonus ? h('p', 'bonus', t.bonus) : null,
        ]);
        el.type = 'button';
        el.style.setProperty('--accent', hex(t.accent));
        el.addEventListener('click', () => this.choose(i));
        return el;
      }),
    );
    this.root.hidden = false;
  }

  close(): void {
    this.root.hidden = true;
    this.choices = [];
  }

  choose(index: number): void {
    const c = this.choices[index];
    if (!c || performance.now() - this.openedAt < GUARD_MS) return;
    this.close();
    this.onChoose(c);
  }

  /** Moves the highlight, for controllers and arrow keys. */
  move(step: number): void {
    const list = [...this.cards.children] as HTMLButtonElement[];
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    const next = at < 0 ? (step > 0 ? 0 : list.length - 1) : (at + step + list.length) % list.length;
    list[next]?.focus({ focusVisible: true } as FocusOptions);
  }

  /** Chooses the highlighted card, or highlights one if none is. */
  confirm(): void {
    const at = [...this.cards.children].indexOf(document.activeElement!);
    if (at < 0) this.move(1);
    else this.choose(at);
  }
}
