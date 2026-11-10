import { mountTextColorMenu } from '../dist/text-color-menu.js';

export function mountColorMenu(root, editor, t, isSource, trigger) {
  let range;
  const menu = mountTextColorMenu(root, t, {
    trigger,
    readColor: mark => editor.getAttributes(mark).color,
    onPick(mark, color) {
      const chain = editor.chain().focus().setTextSelection(range);
      if (color) chain.setMark(mark, { color }).run();
      else chain.unsetMark(mark).run();
    },
    onEscape: () => editor.commands.focus()
  });
  const open = event => {
    if (isSource()) return;
    event.preventDefault();
    event.stopPropagation();
    const selection = editor.state.selection;
    range = { from: selection.from, to: selection.to };
    menu.open(() => {
      const bounds = editor.view.coordsAtPos(selection.from), surface = editor.view.dom.getBoundingClientRect();
      return {
        x: event.type === 'contextmenu' && event.clientX ? event.clientX : bounds.left,
        top: Math.max(surface.top, bounds.top),
        bottom: Math.min(surface.bottom, bounds.bottom)
      };
    });
  };
  const keyboard = event => {
    if (event.key === 'ContextMenu' || event.shiftKey && event.key === 'F10') open(event);
  };
  editor.view.dom.addEventListener('contextmenu', open);
  editor.view.dom.addEventListener('keydown', keyboard);
  return {
    close: menu.close,
    toggle(event) { if (menu.isOpen) menu.close(); else open(event); },
    destroy() {
      menu.destroy();
      editor.view.dom.removeEventListener('contextmenu', open);
      editor.view.dom.removeEventListener('keydown', keyboard);
    }
  };
}
