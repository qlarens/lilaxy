import { textPalette, displayTextColor } from '../dist/color-palette.js';

export function mountColorMenu(root, editor, t, isSource, trigger) {
  const menu = document.createElement('div');
  menu.className = 'md-color-menu'; menu.hidden = true;
  menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', t('mdFormatting'));
  menu.innerHTML = ['textColor', 'textHighlight'].map(mark => `<div class="md-palette-section"><span>${t(mark === 'textColor' ? 'mdTextColor' : 'mdHighlightColor')}</span><div class="md-palette-row" role="group" aria-label="${t(mark === 'textColor' ? 'mdTextColor' : 'mdHighlightColor')}"><button type="button" class="md-swatch md-swatch-reset" data-clear="${mark}" aria-label="${t('mdClearColor')}" title="${t('mdClearColor')}">×</button>${textPalette.map(entry => {
    const color = mark === 'textColor' ? entry.ink : entry.fill;
    return `<button type="button" class="md-swatch" data-mark="${mark}" data-color="${color}" style="--swatch:${displayTextColor(color, mark)}" aria-label="${t('palette' + entry.key)}" title="${t('palette' + entry.key)}" aria-pressed="false">${mark === 'textColor' ? 'A' : ''}</button>`;
  }).join('')}</div></div>`).join('');
  root.append(menu);
  let range;
  trigger?.setAttribute('aria-haspopup','dialog');
  const close = () => { menu.hidden = true; trigger?.setAttribute('aria-expanded','false'); };
  close();
  const open = event => {
    if (isSource()) return;
    event.preventDefault(); event.stopPropagation();
    const selection = editor.state.selection;
    range = { from: selection.from, to: selection.to };
    // Keep the opening animation consumed for the rest of this editing session.
    root.classList.add('md-palette-used');
    menu.hidden = false;
    trigger?.setAttribute('aria-expanded','true');
    const bounds = editor.view.coordsAtPos(selection.from);
    for (const button of menu.querySelectorAll('[data-mark]')) {
      button.setAttribute('aria-pressed', String(editor.getAttributes(button.dataset.mark).color === button.dataset.color));
    }
    const box = menu.getBoundingClientRect(), surface = editor.view.dom.getBoundingClientRect();
    const x = event.type === 'contextmenu' && event.clientX ? event.clientX : bounds.left;
    const y = Math.max(surface.top, bounds.top);
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft || 0, top = viewport?.offsetTop || 0;
    const right = left + (viewport?.width || innerWidth), bottom = top + (viewport?.height || innerHeight);
    const above = y - box.height - 8;
    const vertical = above < top + 8 ? Math.min(surface.bottom, bounds.bottom) + 8 : above;
    menu.style.left = `${Math.max(left + 8, Math.min(right - box.width - 8, x - box.width / 2))}px`;
    menu.style.top = `${Math.max(top + 8, Math.min(bottom - box.height - 8, vertical))}px`;
    menu.querySelector('button').focus({ preventScroll: true });
  };
  const keyboard = event => {
    if (event.key === 'ContextMenu' || event.shiftKey && event.key === 'F10') open(event);
  };
  const outside = event => { if (!menu.contains(event.target) && !trigger?.contains(event.target)) close(); };
  const scroll = event => { if (!menu.contains(event.target)) close(); };
  editor.view.dom.addEventListener('contextmenu', open);
  editor.view.dom.addEventListener('keydown', keyboard);
  root.addEventListener('pointerdown', outside);
  root.addEventListener('scroll', scroll, true);
  window.addEventListener('resize', close);
  menu.addEventListener('pointerdown', event => event.preventDefault());
  menu.addEventListener('click', event => {
    const button = event.target.closest('button'); if (!button) return;
    const chain = editor.chain().focus().setTextSelection(range);
    if (button.dataset.clear) chain.unsetMark(button.dataset.clear).run();
    else chain.setMark(button.dataset.mark, { color: button.dataset.color }).run();
    close();
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); editor.commands.focus(); }
  });
  return { close, toggle(event) { if (menu.hidden) open(event); else close(); }, destroy() {
    close(); menu.remove();
    if (!root.open) root.classList.remove('md-palette-used');
    editor.view.dom.removeEventListener('contextmenu', open);
    editor.view.dom.removeEventListener('keydown', keyboard);
    root.removeEventListener('pointerdown', outside);
    root.removeEventListener('scroll', scroll, true);
    window.removeEventListener('resize', close);
  } };
}
