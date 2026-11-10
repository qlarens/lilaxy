const content = project => {
  if (!project) return;
  const {pinned, updatedAt, ...value} = project;
  return JSON.stringify(value);
};

export function workspaceSync({api, remote, pending, state, key, normalize, onStatus}) {
  let revision = remote.revision, shared = remote.shared || {};
  let base = fingerprints(remote.state);
  let resumed = pending?.changes || {};
  const known = () => Object.keys(shared);
  let queued = pending ? JSON.stringify(state) : null;
  const pendingStale = pending && (pending.revision !== revision ||
    (pending.known && Object.keys(shared).some(id=>shared[id].owner&&!pending.known.includes(id))));
  let blocked = pendingStale ? 'conflict' : '';
  let request, timer, refreshing, listener;

  function fingerprints(workspace) {
    const projects = new Map((workspace?.projects || []).map(project => [project.id, project]));
    return new Map(Object.keys(shared).map(id => [id, content(projects.get(id))]));
  }
  function changes(workspace) {
    const current = fingerprints(workspace);
    return {...Object.fromEntries([...base].filter(([id, value]) => value !== current.get(id))
      .map(([id]) => [id, shared[id].revision])), ...resumed};
  }
  function store() {
    try {
      if (queued) localStorage.setItem(key, JSON.stringify({state:JSON.parse(queued), revision, changes:changes(JSON.parse(queued)), known:known()}));
      else localStorage.removeItem(key);
    } catch {}
  }
  function status(value) { onStatus(blocked || value); }
  async function flush() {
    if (request || blocked || !queued) return request;
    clearTimeout(timer);
    const snapshot = queued, sent = JSON.parse(snapshot), updates = changes(sent);
    status('saving');
    request = (async () => {
      try {
        const result = await api('workspace','PUT',{state:sent,revision,changes:updates,known:known()});
        revision = result.revision;
        for (const id of Object.keys(updates)) {
          if (Object.hasOwn(result.shared || {}, id)) {
            const project = sent.projects.find(project => project.id === id);
            Object.defineProperty(shared, id, {value:result.shared[id],writable:true,enumerable:true,configurable:true});
            base.set(id, content(project));
          } else {
            delete shared[id];
            base.delete(id);
          }
        }
        resumed = {};
        if (queued === snapshot) queued = null;
        store();
        status(queued ? 'saving' : 'saved');
      } catch (error) {
        if (error.status === 409 || error.status === 403) blocked = 'conflict';
        if (error.status === 401) blocked = 'expired';
        status('offline');
      } finally {
        request = null;
        if (queued && !blocked) timer = setTimeout(flush, 3000);
      }
    })();
    return request;
  }
  function save(next) {
    queued = JSON.stringify(next);
    store();
    status('saving');
    clearTimeout(timer);
    timer = setTimeout(flush, 500);
  }
  async function prepare() {
    await flush();
    if (queued) throw Error('pending');
  }
  let etag = remote.etag;
  async function refresh(force = false) {
    if (refreshing) {
      if (force) {await refreshing;return refresh(true);}
      return;
    }
    if (queued || request || blocked || !listener || (!force && !listener.ready())) return;
    refreshing = (async () => {
      try {
        const data = await api('workspace','GET',undefined,etag ? {'If-None-Match':etag} : {});
        if (!data?.state || queued || request || (!force && !listener.ready())) return;
        etag = data.etag;
        const changed = data.revision !== revision || JSON.stringify(data.shared || {}) !== JSON.stringify(shared);
        if (!changed) return;
        revision = data.revision;
        shared = data.shared || {};
        const next = normalize(data.state);
        base = fingerprints(next);
        listener.update(next);
      } catch {
        // Leave the last workspace visible during a failed background refresh.
      }
    })();
    try {await refreshing;} finally {refreshing = null;}
  }
  function start(update, ready) {
    listener = {update, ready};
    setInterval(() => refresh(), 5000);
    addEventListener('online', () => {flush(); refresh();});
    addEventListener('beforeunload', event => {
      if ((queued || request) && blocked!=='expired') {event.preventDefault();event.returnValue='';}
    });
    if (!remote.state && !pending) save(state);
    else if (pending && !blocked) timer = setTimeout(flush,500);
    else if (blocked) status(blocked);
  }
  function discard() {
    queued = null;
    clearTimeout(timer);
    store();
  }
  function endSession(){blocked='expired';clearTimeout(timer);}
  return {save, start, refresh, prepare, discard, endSession, queued:()=>queued, shared:id=>Object.hasOwn(shared,id)?shared[id]:null};
}
