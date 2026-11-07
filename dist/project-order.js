// Array order is the saved order within each group. Legacy projects are unpinned.
export const orderedProjects = state => [
  ...state.projects.filter(project => project.pinned === true),
  ...state.projects.filter(project => project.pinned !== true)
];

export function moveProject(state, id, beforeId = null) {
  const project = state.projects.find(item => item.id === id);
  if (!project || id === beforeId) return false;
  const group = orderedProjects(state).filter(item => !!item.pinned === !!project.pinned);
  if (beforeId !== null && !group.some(item => item.id === beforeId)) return false;
  const next = group.filter(item => item !== project);
  next.splice(beforeId === null ? next.length : next.findIndex(item => item.id === beforeId), 0, project);
  if (next.every((item, index) => item === group[index])) return false;
  const other = orderedProjects(state).filter(item => !!item.pinned !== !!project.pinned);
  state.projects = project.pinned ? [...next, ...other] : [...other, ...next];
  return true;
}

export function setProjectPinned(state, id, pinned) {
  const project = state.projects.find(item => item.id === id);
  if (!project || !!project.pinned === pinned) return false;
  const others = orderedProjects(state).filter(item => item !== project);
  project.pinned = pinned;
  const boundary = others.filter(item => item.pinned).length;
  others.splice(boundary, 0, project);
  state.projects = others;
  return true;
}
