import { randomUUID } from 'node:crypto';

const guestId = id => 'shared:' + id;
const first = rows => rows[0];
const parse = value => typeof value === 'string' ? JSON.parse(value) : value;
const error = (status, code) => Object.assign(new Error(code), {status, code});

export function collaboration(pool) {
  async function transaction(work) {
    const db = await pool.getConnection();
    try {
      await db.beginTransaction();
      const result = await work(db);
      await db.commit();
      return result;
    } catch (cause) {
      await db.rollback();
      throw cause;
    } finally {
      db.release();
    }
  }

  async function sharedRows(db, user, lock = false) {
    const keys = await db.query(`SELECT id FROM shared_projects WHERE owner_id=?
      UNION SELECT project_id AS id FROM project_invitations WHERE recipient_id=? AND status='accepted'`, [user, user]);
    if (!keys.length) return [];
    return db.query(`SELECT id, owner_id, project_id, project, revision FROM shared_projects
      WHERE id IN (${keys.map(() => '?').join(',')}) ORDER BY id${lock ? ' FOR UPDATE' : ''}`, keys.map(row => row.id));
  }

  function localId(row, user) {
    return row.owner_id === user ? row.project_id.toString() : guestId(row.id);
  }

  return {
    async findPeople(user, query) {
      const email = query.includes('@');
      const generated = query.startsWith('user-');
      const condition = email ? 'u.email=?' : generated ? 'u.id=? AND p.username IS NULL' : "p.username LIKE CONCAT(?, '%') ESCAPE '!'";
      const term = email ? query : generated ? query.slice(5) : query.replaceAll('_', '!_');
      return pool.query(`SELECT u.id, u.display_name AS displayName, p.username
        FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id
        WHERE u.id<>? AND ${condition} ORDER BY p.username LIMIT 8`, [user, term])
        .then(rows=>rows.map(person=>({...person,username:person.username||'user-'+person.id})));
    },

    async invite(owner, projectId, recipient) {
      return transaction(async db => {
        const row = first(await db.query('SELECT state FROM workspaces WHERE user_id=? FOR UPDATE', [owner]));
        const project = row && parse(row.state).projects.find(item => item.id === projectId);
        if (!project || projectId.startsWith('shared:')) throw error(404, 'project_missing');
        if (owner === recipient || !first(await db.query('SELECT id FROM users WHERE id=?', [recipient]))) {
          throw error(404, 'person_missing');
        }
        let share = first(await db.query('SELECT id FROM shared_projects WHERE owner_id=? AND project_id=?', [owner, projectId]));
        if (!share) {
          share = {id:randomUUID()};
          await db.query('INSERT INTO shared_projects(id,owner_id,project_id,project) VALUES(?,?,?,?)',
            [share.id, owner, projectId, JSON.stringify(project)]);
        }
        const membership = first(await db.query('SELECT status FROM project_invitations WHERE project_id=? AND recipient_id=? FOR UPDATE', [share.id, recipient]));
        if (!membership) {
          await db.query('INSERT INTO project_invitations(project_id,recipient_id) VALUES(?,?)', [share.id, recipient]);
        } else if (membership.status === 'declined') {
          await db.query("UPDATE project_invitations SET status='pending',sent_at=CURRENT_TIMESTAMP WHERE project_id=? AND recipient_id=?", [share.id, recipient]);
        }
      });
    },

    async notifications(user) {
      const rows = await pool.query(`SELECT s.id, JSON_UNQUOTE(JSON_EXTRACT(s.project, '$.name')) AS project, u.display_name AS sender, p.username
        FROM project_invitations i JOIN shared_projects s ON s.id=i.project_id JOIN users u ON u.id=s.owner_id
        LEFT JOIN user_profiles p ON p.user_id=u.id
        WHERE i.recipient_id=? AND i.status='pending' ORDER BY i.sent_at DESC LIMIT 50`, [user]);
      return rows.map(row => ({id:row.id, project:row.project, sender:row.sender || row.username || 'Lilaxy'}));
    },

    async respond(user, share, accept) {
      return transaction(async db => {
        const workspace = first(await db.query('SELECT state FROM workspaces WHERE user_id=? FOR UPDATE', [user]));
        const invite = first(await db.query('SELECT status FROM project_invitations WHERE project_id=? AND recipient_id=? FOR UPDATE', [share, user]));
        if (!invite) throw error(404, 'invitation_missing');
        if (invite.status !== 'pending') return;
        if (accept) {
          const owned = workspace ? parse(workspace.state).projects.length : 1;
          const rows = await db.query("SELECT project_id FROM project_invitations WHERE recipient_id=? AND status='accepted'", [user]);
          if (owned + rows.length >= 200) throw error(409, 'project_limit');
        }
        await db.query('UPDATE project_invitations SET status=? WHERE project_id=? AND recipient_id=?',
          [accept ? 'accepted' : 'declined', share, user]);
      });
    },

    async workspace(user) {
      return transaction(async db => {
        const row = first(await db.query('SELECT state,revision FROM workspaces WHERE user_id=?', [user]));
        if (!row) return {state:null, revision:0};
        const state = parse(row.state);
        const projects = new Map(state.projects.map(project => [project.id, project]));
        const shared = Object.create(null);
        for (const share of await sharedRows(db, user)) {
          const id = localId(share, user), owner = share.owner_id === user;
          shared[id] = {revision:share.revision, owner};
          const pinned = owner ? projects.get(id)?.pinned : state.guestPins?.[id];
          projects.set(id, {...parse(share.project), id, pinned:!!pinned});
        }
        state.projects = [...new Set([...(Array.isArray(state.projectOrder) ? state.projectOrder : []), ...projects.keys()])]
          .filter(id => projects.has(id)).map(id => projects.get(id));
        if (projects.has(state.sharedActiveProject)) state.activeProject = state.sharedActiveProject;
        if (!projects.has(state.activeProject)) state.activeProject = state.projects[0].id;
        delete state.sharedActiveProject;
        delete state.projectOrder;
        delete state.guestPins;
        return {state, revision:row.revision, shared};
      });
    },

    async save(user, state, revision, changes = {}, seen) {
      return transaction(async db => {
        const workspace = first(await db.query('SELECT revision FROM workspaces WHERE user_id=? FOR UPDATE', [user]));
        if ((workspace?.revision || 0) !== revision) return null;
        const rows = await sharedRows(db, user, true);
        const proposed = new Map(state.projects.map(project => [project.id, project]));
        const next = Object.create(null);
        const known = new Set(rows.map(share => localId(share, user)));
        for (const id of Object.keys(changes)) {
          if (!known.has(id)) throw error(409, 'conflict');
        }
        for (const share of rows) {
          const id = localId(share, user), owner = share.owner_id === user;
          const project = proposed.get(id), expected = changes[id];
          if (owner && seen && !seen.includes(id)) throw error(409, 'conflict');
          if (!Object.hasOwn(changes, id)) {
            if (owner) proposed.set(id, {...parse(share.project), id, pinned:!!project?.pinned});
            continue;
          }
          if (expected !== share.revision) throw error(409, 'conflict');
          if (!project) {
            if (!owner) throw error(403, 'owner_required');
            await db.query('DELETE FROM shared_projects WHERE id=?', [share.id]);
          } else {
            await db.query('UPDATE shared_projects SET project=?,revision=revision+1 WHERE id=?',
              [JSON.stringify(project), share.id]);
            next[id] = {revision:share.revision+1, owner};
          }
        }
        const projects = [...proposed.values()].filter(project => !project.id.startsWith('shared:'));
        if (!projects.length) throw error(409, 'last_owned_project');
        const guestActive = state.activeProject.startsWith('shared:');
        const stored = {...state, projects,
          activeProject:projects.some(project=>project.id===state.activeProject)?state.activeProject:projects[0].id,
          sharedActiveProject:guestActive&&known.has(state.activeProject)?state.activeProject:undefined,
          projectOrder:state.projects.map(project => project.id),
          guestPins:Object.fromEntries(state.projects.filter(project => known.has(project.id) && project.id.startsWith('shared:'))
            .map(project => [project.id, !!project.pinned]))};
        if (projects.length + rows.filter(row => row.owner_id !== user).length > 200) throw error(409, 'project_limit');
        if (!revision) {
          try {
            await db.query('INSERT INTO workspaces(user_id,state) VALUES(?,?)', [user, JSON.stringify(stored)]);
          } catch (cause) {
            if (cause.code === 'ER_DUP_ENTRY') throw error(409, 'conflict');
            throw cause;
          }
        } else {
          await db.query('UPDATE workspaces SET state=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE user_id=?',
            [JSON.stringify(stored), user]);
        }
        return {revision:revision+1, shared:next};
      }).catch(cause => {
        if (cause.code === 'ER_LOCK_DEADLOCK') throw error(409, 'conflict');
        throw cause;
      });
    }
  };
}
