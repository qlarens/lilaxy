import { createHash } from 'node:crypto';

const sessionId = hash => createHash('sha256').update(hash).digest('hex');
const active = `SELECT s.token_hash AS sessionHash, COALESCE(m.device_id,s.token_hash) AS device,
  UNIX_TIMESTAMP(COALESCE(m.created_at,DATE_SUB(s.expires_at,INTERVAL 30 DAY))) * 1000 AS createdAt,
  UNIX_TIMESTAMP(s.expires_at) * 1000 AS expiresAt, COALESCE(m.agent,'') AS agent
  FROM sessions s LEFT JOIN session_devices m ON m.token_hash=s.token_hash
  WHERE s.user_id=? AND s.expires_at>CURRENT_TIMESTAMP
  ORDER BY createdAt,s.token_hash`;

export function sessionDevices(pool) {
  return {
    rememberDevice(hash,device,agent) {
      return pool.query(`INSERT IGNORE INTO session_devices (token_hash,device_id,agent,created_at)
        SELECT token_hash,?,?,DATE_SUB(expires_at,INTERVAL 30 DAY) FROM sessions WHERE token_hash=?`,[device,agent,hash]);
    },
    async listSessions(user,hash) {
      const rows=await pool.query(active,[user]);
      return rows.map(row=>({
        id:sessionId(row.sessionHash), agent:row.agent, createdAt:Number(row.createdAt), expiresAt:Number(row.expiresAt),
        current:row.sessionHash===hash, trusted:row.device===rows[0].device
      }));
    },
    async revokeSession(user,hash,id) {
      const connection=await pool.getConnection();
      try {
        await connection.beginTransaction();
        await connection.query('SELECT id FROM users WHERE id=? FOR UPDATE',[user]);
        const rows=await connection.query(active,[user]);
        const actor=rows.find(row=>row.sessionHash===hash), target=rows.find(row=>sessionId(row.sessionHash)===id);
        if(!actor){await connection.rollback();return 'unauthorized';}
        if(!target){await connection.rollback();return 'sessionMissing';}
        if(actor!==target&&actor.device!==rows[0].device){await connection.rollback();return 'trustedSessionRequired';}
        await connection.query('DELETE FROM sessions WHERE user_id=? AND token_hash=?',[user,target.sessionHash]);
        await connection.commit();
        return actor===target?'current':'removed';
      }catch(error){await connection.rollback();throw error;}finally{connection.release();}
    }
  };
}
