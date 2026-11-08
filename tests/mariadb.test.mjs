import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connectDatabase } from '../server/database.mjs';
import { seed } from '../dist/model.js';
test('MariaDB schema, Unicode JSON, sessions and concurrent compare-and-swap persist across connections',{skip:!process.env.TEST_MARIADB},async()=>{
 const db=await connectDatabase(),id=randomUUID(),email=id+'@test.invalid',token=randomUUID();
 try{
  await db.addUser(id,email,'test-hash');await db.addSession(token,id);assert.equal((await db.session(token)).id,id);
  const state=seed();state.projects[0].name='Проверка 🌌';assert.equal(await db.save(id,state,0),1);
  const results=await Promise.all([db.save(id,state,1),db.save(id,state,1)]);assert.deepEqual(results.sort(),[2,null].sort());
  const other=await connectDatabase();try{assert.deepEqual((await other.workspace(id)).state,state);}finally{await other.close();}
  await db.logout(token);assert.equal(await db.session(token),undefined);
 }finally{await db.close();}
});
