import mariadb from 'mariadb';
import { collaboration } from './collaboration.mjs';
import { sessionDevices } from './session-devices.mjs';
import { initializeSchema } from './initialize-schema.mjs';
export async function connectDatabase() {
  if(!process.env.DB_PASSWORD)throw Error('Set DB_PASSWORD. See DEPLOYMENT.md');
  const pool=mariadb.createPool({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),
    user:process.env.DB_USER||'lilaxy',password:process.env.DB_PASSWORD,database:process.env.DB_NAME||'lilaxy',
    connectionLimit:10,acquireTimeout:5000,socketTimeout:15000,charset:'utf8mb4',jsonStrings:true});
  try{await initializeSchema(pool);}catch(error){await pool.end();throw error;}
  return {
    ...collaboration(pool),
    ...sessionDevices(pool),
    health:()=>pool.query('SELECT 1'),
    findUser:async email=>(await pool.query('SELECT u.*,p.username,p.avatar FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.email=?',[email]))[0],
    userById:async id=>(await pool.query('SELECT u.*,p.username,p.avatar FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.id=?',[id]))[0],
    updateProfile:async(id,username,avatar,displayName)=>{
      const connection=await pool.getConnection();
      try{
        await connection.beginTransaction();
        if(displayName!==undefined)await connection.query('UPDATE users SET display_name=? WHERE id=?',[displayName,id]);
        await connection.query('INSERT IGNORE INTO user_profiles(user_id) VALUES(?)',[id]);
        await connection.query('UPDATE user_profiles SET username=?,avatar=? WHERE user_id=?',[username,avatar,id]);
        await connection.commit();
      }catch(error){await connection.rollback();throw error;}finally{connection.release();}
    },
    updateUser:async(id,{email,displayName,passwordHash},sessionHash)=>{
      const connection=await pool.getConnection();
      try{
        await connection.beginTransaction();
        await connection.query('UPDATE users SET email=?,display_name=COALESCE(?,display_name),password_hash=COALESCE(?,password_hash) WHERE id=?',[email,displayName??null,passwordHash||null,id]);
        await connection.query('DELETE FROM sessions WHERE user_id=? AND token_hash<>?',[id,sessionHash]);
        await connection.commit();
      }catch(error){await connection.rollback();throw error;}finally{connection.release();}
    },
    addUser:async(id,email,hash)=>{await pool.query('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)',[id,email,hash]);return{id,email,username:null,avatar:null};},
    addSession:async(hash,id,device,agent)=>{
      const connection=await pool.getConnection();
      try{
        await connection.beginTransaction();
        await connection.query('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,DATE_ADD(CURRENT_TIMESTAMP,INTERVAL 30 DAY))',[hash,id]);
        if(device)await connection.query('INSERT INTO session_devices(token_hash,device_id,agent,created_at) VALUES(?,?,?,CURRENT_TIMESTAMP(6))',[hash,device,agent]);
        await connection.commit();
      }catch(error){await connection.rollback();throw error;}finally{connection.release();}
      await pool.query('DELETE FROM sessions WHERE expires_at<=CURRENT_TIMESTAMP');
    },
    session:async hash=>(await pool.query('SELECT u.id,u.email,u.display_name,p.username,p.avatar FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE s.token_hash=? AND s.expires_at>CURRENT_TIMESTAMP',[hash]))[0],
    logout:hash=>pool.query('DELETE FROM sessions WHERE token_hash=?',[hash]),
    close:()=>pool.end()
  };
}
