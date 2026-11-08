import mariadb from 'mariadb';
import { readFile } from 'node:fs/promises';
export async function connectDatabase() {
  if(!process.env.DB_PASSWORD)throw Error('Set DB_PASSWORD. See DEPLOYMENT.md');
  const pool=mariadb.createPool({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),
    user:process.env.DB_USER||'lilaxy',password:process.env.DB_PASSWORD,database:process.env.DB_NAME||'lilaxy',
    connectionLimit:10,acquireTimeout:5000,socketTimeout:15000,charset:'utf8mb4',jsonStrings:true});
  const sql=await readFile(new URL('./schema.sql',import.meta.url),'utf8');
  for(const statement of sql.split(';').map(s=>s.trim()).filter(Boolean))await pool.query(statement);
  return {
    health:()=>pool.query('SELECT 1'),
    findUser:async email=>(await pool.query('SELECT * FROM users WHERE email=?',[email]))[0],
    userById:async id=>(await pool.query('SELECT * FROM users WHERE id=?',[id]))[0],
    updateUser:async(id,{email,displayName,passwordHash},sessionHash)=>{
      const connection=await pool.getConnection();
      try{
        await connection.beginTransaction();
        await connection.query('UPDATE users SET email=?,display_name=?,password_hash=COALESCE(?,password_hash) WHERE id=?',[email,displayName,passwordHash||null,id]);
        await connection.query('DELETE FROM sessions WHERE user_id=? AND token_hash<>?',[id,sessionHash]);
        await connection.commit();
      }catch(error){await connection.rollback();throw error;}finally{connection.release();}
    },
    addUser:async(id,email,hash)=>{await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)',[id,email,hash]);return{id,email};},
    addSession:async(hash,id)=>{
      await pool.query('DELETE FROM sessions WHERE expires_at<=CURRENT_TIMESTAMP');
      await pool.query('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,DATE_ADD(CURRENT_TIMESTAMP,INTERVAL 30 DAY))',[hash,id]);
    },
    session:async hash=>(await pool.query('SELECT u.id,u.email,u.display_name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP',[hash]))[0],
    logout:hash=>pool.query('DELETE FROM sessions WHERE token_hash=?',[hash]),
    workspace:async id=>{const row=(await pool.query('SELECT state,revision FROM workspaces WHERE user_id=?',[id]))[0];return row?{state:JSON.parse(row.state),revision:row.revision}:{state:null,revision:0};},
    save:async(id,state,revision)=>{
      if(revision===0){
        try{await pool.query('INSERT INTO workspaces(user_id,state) VALUES(?,?)',[id,JSON.stringify(state)]);return 1;}
        catch(error){if(error.code==='ER_DUP_ENTRY')return null;throw error;}
      }
      const result=await pool.query('UPDATE workspaces SET state=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE user_id=? AND revision=?',[JSON.stringify(state),id,revision]);
      return result.affectedRows?revision+1:null;
    },
    close:()=>pool.end()
  };
}
