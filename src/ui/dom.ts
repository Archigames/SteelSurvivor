/** Tiny element helper: h('div', 'class', 'text' | children). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  content: string | (Node | null)[] = '',
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (typeof content === 'string') e.textContent = content;
  else for (const c of content) if (c) e.append(c);
  return e;
}

export function button(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const b = h('button', className, label);
  b.type = 'button';
  b.addEventListener('click', () => {
    // Give the keyboard back to driving.
    b.blur();
    onClick();
  });
  return b;
}

export const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export function pips(rank: number, max: number): HTMLElement {
  const p = h('span', 'pips');
  for (let i = 0; i < max; i++) p.append(h('i', i < rank ? 'on' : ''));
  return p;
}
