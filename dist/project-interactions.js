import { releaseDropTarget } from './release-interactions.js';

export function mountProjectDrag(container, onMove, layout = 'grid') {
  const listeners = [], screen = container.closest('.content-scroll') || container;
  let source, insertion, point, frame, allowed = false, suppressUntil = 0;
  const cards = () => [...container.querySelectorAll('[data-project-id]')];
  const markers = () => cards().forEach(card => card.classList.remove('project-drop-before', 'project-drop-after'));
  const place = () => {
    markers(); insertion = null;
    const surface = container.ownerDocument.elementFromPoint(point.x, point.y);
    const hit = surface?.closest('[data-project-id]');
    if (!surface || !container.contains(surface) || hit === source || (hit && hit.dataset.pinned !== source.dataset.pinned)) return;
    const vertical = layout === 'list' || getComputedStyle(container).gridTemplateColumns.split(' ').length === 1;
    insertion = releaseDropTarget(cards().filter(card => card !== source && card.dataset.pinned === source.dataset.pinned)
      .map(card => ({ id: card.dataset.projectId, rect: card.getBoundingClientRect() })), point, vertical ? 'list' : 'grid');
    const target = cards().find(card => card.dataset.projectId === insertion?.targetId);
    target?.classList.add(insertion.after ? 'project-drop-after' : 'project-drop-before');
    container.classList.toggle('project-drop-vertical', vertical);
  };
  const clean = () => {
    cancelAnimationFrame(frame); frame = null; markers(); source?.classList.remove('being-dragged');
    source = insertion = point = null; allowed = false; container.classList.remove('project-drop-vertical');
  };
  const autoScroll = () => {
    if (!source || !point) return;
    const rect = screen.getBoundingClientRect(), previous = screen.scrollTop;
    screen.scrollTop += point.y < rect.top + 40 ? -12 : point.y > rect.bottom - 40 ? 12 : 0;
    if (previous !== screen.scrollTop) place();
    frame = requestAnimationFrame(autoScroll);
  };
  const listen = (...args) => { container.addEventListener(...args); listeners.push(args); };
  listen('pointerdown', event => {
    allowed = event.button === 0 && event.pointerType === 'mouse' && (layout === 'list' || !event.target.closest('button,a,input'));
  });
  listen('dragstart', event => {
    const card = event.target.closest('[data-project-id]');
    if (!allowed || !card) { event.preventDefault(); return; }
    source = card; source.classList.add('being-dragged');
    event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', card.dataset.projectId);
  });
  listen('dragover', event => {
    if (!source) return;
    event.preventDefault(); point = { x: event.clientX, y: event.clientY }; place();
    event.dataTransfer.dropEffect = insertion ? 'move' : 'none';
    frame ??= requestAnimationFrame(autoScroll);
  });
  listen('dragleave', event => {
    if (container.contains(container.ownerDocument.elementFromPoint(event.clientX, event.clientY))) return;
    markers(); insertion = point = null; cancelAnimationFrame(frame); frame = null;
  });
  listen('drop', event => {
    if (!source) return;
    event.preventDefault(); point = { x: event.clientX, y: event.clientY }; place();
    const id = source.dataset.projectId, before = insertion?.beforeId, valid = !!insertion;
    suppressUntil = performance.now() + 250; clean();
    if (valid) onMove(id, before);
  });
  listen('dragend', () => { suppressUntil = performance.now() + 250; clean(); });
  listen('click', event => { if (performance.now() < suppressUntil) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
  listen('keydown', event => {
    const card = event.target.closest('[data-project-id]');
    if (!card || !event.altKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const group = cards().filter(item => item.dataset.pinned === card.dataset.pinned), index = group.indexOf(card);
    if (['ArrowLeft', 'ArrowUp'].includes(event.key) && index > 0) onMove(card.dataset.projectId, group[index - 1].dataset.projectId);
    if (['ArrowRight', 'ArrowDown'].includes(event.key) && index < group.length - 1) onMove(card.dataset.projectId, group[index + 2]?.dataset.projectId ?? null);
  });
  return () => { clean(); listeners.forEach(args => container.removeEventListener(...args)); };
}
