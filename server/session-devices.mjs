import { createHash } from 'node:crypto';

const digest = value => createHash('sha256').update(value).digest('hex');
const active = `SELECT s.token_hash AS sessionHash, m.device_id AS device,
  UNIX_TIMESTAMP(COALESCE(m.created_at,DATE_SUB(s.expires_at,INTERVAL 30 DAY))) * 1000 AS createdAt,
  UNIX_TIMESTAMP(s.expires_at) * 1000 AS expiresAt, COALESCE(m.agent,'') AS agent
  FROM sessions s LEFT JOIN session_devices m ON m.token_hash=s.token_hash
  WHERE s.user_id=? AND s.expires_at>CURRENT_TIMESTAMP`;
const trustQuery='SELECT device_hash FROM account_trusted_devices WHERE user_id=?';
const hasTrust=(device,trusted)=>!!device&&!!trusted&&digest(device)===trusted;

export function sessionDevices(pool) {
  async function manage(user,hash,device,operation,argument,passwordHash) {
    const connection=await pool.getConnection();
    try {
      await connection.beginTransaction();
      // Lock the account before checking trust or changing sessions.
      const [account]=await connection.query('SELECT password_hash FROM users WHERE id=? FOR UPDATE',[user]);
      const rows=await connection.query(active,[user]);
      const actor=rows.find(row=>row.sessionHash===hash);
      const [trust]=await connection.query(trustQuery,[user]);
      const trusted=actor?.device===device&&hasTrust(device,trust?.device_hash);
      let result;
      if(!actor)result='unauthorized';
      else if(passwordHash!==undefined&&account?.password_hash!==passwordHash)result='invalid_credentials';
      else if(operation==='trust'){
        if(!device||actor.device!==device)result='deviceUnavailable';
        else {
          await connection.query(`INSERT INTO account_trusted_devices(user_id,device_hash) VALUES(?,?)
            ON DUPLICATE KEY UPDATE device_hash=VALUES(device_hash)`,[user,digest(device)]);
          if(trust&&!trusted)await connection.query('DELETE FROM sessions WHERE user_id=? AND token_hash<>?',[user,hash]);
          result='trusted';
        }
      }else if(operation==='all'){
        if(!trusted)result='trustedSessionRequired';
        else {
          await connection.query('DELETE FROM sessions WHERE user_id=?',[user]);
          result='current';
        }
      }else{
        const target=rows.find(row=>digest(row.sessionHash)===argument);
        if(!target)result='sessionMissing';
        else if(actor!==target&&!trusted)result='trustedSessionRequired';
        else {
          await connection.query('DELETE FROM sessions WHERE user_id=? AND token_hash=?',[user,target.sessionHash]);
          result=actor===target?'current':'removed';
        }
      }
      await connection.commit();
      return result;
    }catch(error){await connection.rollback();throw error;}finally{connection.release();}
  }

  return {
    rememberDevice(hash,device,agent) {
      return pool.query(`INSERT IGNORE INTO session_devices (token_hash,device_id,agent,created_at)
        SELECT token_hash,?,?,DATE_SUB(expires_at,INTERVAL 30 DAY) FROM sessions WHERE token_hash=?`,[device,agent,hash]);
    },
    async listSessions(user,hash,device) {
      const rows=await pool.query(`SELECT active_sessions.*, t.device_hash AS trustedHash
        FROM (${active}) AS active_sessions
        LEFT JOIN account_trusted_devices t ON t.user_id=?
        ORDER BY active_sessions.createdAt,active_sessions.sessionHash`,[user,user]);
      const trustedHash=rows[0]?.trustedHash;
      return {
        hasTrustedDevice:!!trustedHash,
        sessions:rows.map(row=>{
          const current=row.sessionHash===hash;
          return {
            id:digest(row.sessionHash),agent:row.agent,createdAt:Number(row.createdAt),expiresAt:Number(row.expiresAt),
            current,trusted:(!current||row.device===device)&&hasTrust(row.device,trustedHash)
          };
        })
      };
    },
    trustDevice:(user,hash,device,passwordHash)=>manage(user,hash,device,'trust',null,passwordHash),
    revokeAllSessions:(user,hash,device,passwordHash)=>manage(user,hash,device,'all',null,passwordHash),
    revokeSession:(user,hash,device,id)=>manage(user,hash,device,'one',id)
  };
}
