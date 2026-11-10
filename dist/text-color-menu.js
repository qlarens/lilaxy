import { textPalette, displayTextColor } from './color-palette.js';

export function mountTextColorMenu(root, t, { trigger, label = t('mdFormatting'), readColor, onPick, closeOnPick = true, onEscape }) {
  const menu = document.createElement('div');
  menu.className = 'md-color-menu';
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', label);
  menu.innerHTML = ['textColor', 'textHighlight'].map(mark => {
    const isInk = mark === 'textColor';
    const title = t(isInk ? 'mdTextColor' : 'mdHighlightColor');
    return `<div class="md-palette-section"><span>${title}</span><div class="md-palette-row" role="group" aria-label="${title}"><button type="button" class="md-swatch md-swatch-reset" data-clear="${mark}" aria-label="${t('mdClearColor')}" title="${t('mdClearColor')}">×</button>${textPalette.map(entry => {
      const color = isInk ? entry.ink : entry.fill;
      return `<button type="button" class="md-swatch" data-mark="${mark}" data-color="${color}" data-key="${entry.key}" style="--swatch:${displayTextColor(color, mark)}" aria-label="${t('palette' + entry.key)}" title="${t('palette' + entry.key)}" aria-pressed="false">${isInk ? 'A' : ''}</button>`;
    }).join('')}</div></div>`;
  }).join('');
  root.append(menu);
  trigger?.setAttribute('aria-haspopup', 'dialog');

  function close() {
    menu.hidden = true;
    trigger?.setAttribute('aria-expanded', 'false');
  }
  function syncSelection() {
    for (const button of menu.querySelectorAll('[data-mark]')) {
      button.setAttribute('aria-pressed', String(readColor(button.dataset.mark) === button.dataset.color));
    }
  }
  function open(anchor) {
    // A transform on the dialog would change the coordinate system of the fixed menu.
    root.classList.add('md-palette-used');
    const { x, top: anchorTop, bottom: anchorBottom } = anchor();
    menu.hidden = false;
    trigger?.setAttribute('aria-expanded', 'true');
    syncSelection();
    const { width, height } = menu.getBoundingClientRect();
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft || 0, top = viewport?.offsetTop || 0;
    const right = left + (viewport?.width || innerWidth), bottom = top + (viewport?.height || innerHeight);
    const above = anchorTop - height - 8;
    const vertical = above < top + 8 ? anchorBottom + 8 : above;
    menu.style.left = `${Math.max(left + 8, Math.min(right - width - 8, x - width / 2))}px`;
    menu.style.top = `${Math.max(top + 8, Math.min(bottom - height - 8, vertical))}px`;
    menu.querySelector('button').focus({ preventScroll: true });
  }
  const outside = event => { if (!menu.contains(event.target) && !trigger?.contains(event.target)) close(); };
  const scroll = event => { if (!menu.contains(event.target)) close(); };
  root.addEventListener('pointerdown', outside);
  root.addEventListener('scroll', scroll, true);
  window.addEventListener('resize', close);
  menu.addEventListener('pointerdown', event => event.preventDefault());
  menu.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { clear, mark, color, key } = button.dataset;
    onPick(clear || mark, color, key);
    if (closeOnPick) close();
    else syncSelection();
  });
  menu.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close();
    if (onEscape) onEscape();
    else trigger?.focus({ preventScroll: true });
  });
  close();
  return {
    get isOpen() { return !menu.hidden; },
    open,
    close,
    destroy() {
      close();
      menu.remove();
      if (!root.open) root.classList.remove('md-palette-used');
      root.removeEventListener('pointerdown', outside);
      root.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', close);
    }
  };
}
