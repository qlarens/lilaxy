import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeSchema } from '../server/initialize-schema.mjs';

function database({legacy=false}={}){
  let exists=legacy,hasName=false;
  return {async query(sql){
    if(/^ALTER\b/i.test(sql))throw Object.assign(Error('ALTER command denied'),{code:'ER_TABLEACCESS_DENIED_ERROR'});
    if(/^CREATE TABLE IF NOT EXISTS users\b/i.test(sql)&&!exists){exists=true;hasName=/display_name VARCHAR\(100\) NOT NULL DEFAULT ''/.test(sql);}
    if(sql==='SELECT display_name FROM users LIMIT 0'&&!hasName)throw Object.assign(Error('Unknown column'),{code:'ER_BAD_FIELD_ERROR'});
    return [];
  },migrate(){hasName=true;}};
}

test('fresh schema initializes and restarts without requiring ALTER permission',async()=>{
  const pool=database();await initializeSchema(pool);await initializeSchema(pool);
});

test('legacy schema reports the required migration and starts after an administrator applies it',async()=>{
  const pool=database({legacy:true});
  await assert.rejects(initializeSchema(pool),error=>error.code==='MIGRATION_REQUIRED'&&error.message.includes('001-display-name.sql'));
  pool.migrate();await initializeSchema(pool);await initializeSchema(pool);
});

test('other database failures retain their original cause',async()=>{
  const error=Object.assign(Error('Connection lost'),{code:'ECONNRESET'});
  const pool={async query(sql){if(sql.startsWith('SELECT'))throw error;}};
  await assert.rejects(initializeSchema(pool),actual=>actual===error);
});
