import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { connectDatabase } from '../server/database.mjs';
import { seed } from '../dist/model.js';
test('MariaDB schema, Unicode JSON, sessions and concurrent compare-and-swap persist across connections',{skip:!process.env.TEST_MARIADB},async()=>{
 const db=await connectDatabase(),id=randomUUID(),email=id+'@test.invalid',token=randomUUID();
 try{
  await db.addUser(id,email,'test-hash');await db.addSession(token,id);assert.equal((await db.session(token)).id,id);
  await db.rememberDevice(token,'1'.repeat(64),'First device');
  const newer='2'.repeat(64);await db.addSession(newer,id,'2'.repeat(64),'Second device');
  const firstDevice='1'.repeat(64),secondDevice='2'.repeat(64);
  const initial=await db.listSessions(id,token,firstDevice);
  assert.equal(initial.hasTrustedDevice,false);
  assert.ok(initial.sessions.every(session=>!session.trusted));
  assert.equal(await db.trustDevice(id,token,firstDevice,'stale-hash'),'invalid_credentials');
  assert.equal(await db.trustDevice(id,token,secondDevice,'test-hash'),'deviceUnavailable');
  assert.equal(await db.trustDevice(id,token,firstDevice,'test-hash'),'trusted');
  const {sessions}=await db.listSessions(id,token,firstDevice);
  const first=sessions.find(session=>session.current),second=sessions.find(session=>!session.current);
  assert.equal(first.trusted,true);assert.equal(second.trusted,false);
  assert.equal(await db.revokeSession(id,newer,secondDevice,first.id),'trustedSessionRequired');
  assert.equal(await db.revokeAllSessions(id,newer,secondDevice,'test-hash'),'trustedSessionRequired');
  assert.equal(await db.revokeAllSessions(id,token,secondDevice,'test-hash'),'trustedSessionRequired');
  assert.equal(await db.revokeSession(id,token,firstDevice,second.id),'removed');
  assert.equal(await db.session(newer),undefined);
  await db.addSession(newer,id,secondDevice,'Second device');
  assert.equal(await db.trustDevice(id,newer,secondDevice,'test-hash'),'trusted');
  assert.equal(await db.session(token),undefined);
  await db.addSession(token,id,firstDevice,'First device');
  assert.equal(await db.revokeAllSessions(id,newer,secondDevice,'test-hash'),'current');
  assert.equal(await db.session(newer),undefined);
  assert.equal(await db.session(token),undefined);
  await db.addSession(token,id,secondDevice,'Trusted device after signing in again');
  assert.equal((await db.listSessions(id,token,secondDevice)).sessions[0].trusted,true);
  const otherToken=randomUUID();await db.addSession(otherToken,id);
  await db.updateUser(id,{email:'updated-'+email,displayName:'Имя 🌌',passwordHash:'updated-hash'},token);
  assert.equal((await db.session(token)).display_name,'Имя 🌌');
  assert.equal(await db.session(otherToken),undefined);
  assert.equal((await db.userById(id)).password_hash,'updated-hash');
  assert.equal((await db.findUser('updated-'+email)).id,id);
  await db.updateUser(id,{email:'updated-'+email,displayName:'Other',passwordHash:null},token);
  assert.equal((await db.userById(id)).password_hash,'updated-hash');
  const state=seed();state.projects[0].name='Проверка 🌌';assert.equal((await db.save(id,state,0)).revision,1);
  const results=await Promise.all([db.save(id,state,1),db.save(id,state,1)]);assert.deepEqual(results.map(result=>result?.revision??null).sort(),[2,null].sort());
  const other=await connectDatabase();try{assert.deepEqual((await other.workspace(id)).state,state);}finally{await other.close();}
  await db.logout(token);assert.equal(await db.session(token),undefined);
 }finally{await db.close();}
});

test('project invitations share one revisioned project without sharing private workspaces',{skip:!process.env.TEST_MARIADB},async()=>{
 const db=await connectDatabase(),owner=randomUUID(),guest=randomUUID(),stranger=randomUUID();
 try{
  for(const id of [owner,guest,stranger]){
   await db.addUser(id,id+'@test.invalid','test-hash');
   await db.save(id,seed(),0);
  }
  const ownerState=(await db.workspace(owner)).state,projectId=ownerState.activeProject;
  const guestHandle='guest_'+guest.slice(0,8),ownerHandle='owner_'+owner.slice(0,8);
  await db.updateProfile(guest,guestHandle,null,'Гість 🌌');
  await db.updateProfile(owner,ownerHandle,null,'Owner');
  await assert.rejects(db.updateProfile(owner,guestHandle,null,'Rejected name'),{code:'ER_DUP_ENTRY'});
  const unchangedOwner=await db.userById(owner);
  assert.equal(unchangedOwner.display_name,'Owner');
  assert.equal(unchangedOwner.username,ownerHandle);
  assert.equal((await db.findPeople(owner,guest+'@test.invalid'))[0].id,guest);
  const person=(await db.findPeople(owner,guestHandle))[0];
  assert.equal(person.id,guest);
  assert.equal(person.displayName,'Гість 🌌');
  await db.invite(owner,projectId,guest);
  await db.invite(owner,projectId,guest);
  assert.equal(Object.keys((await db.workspace(guest)).shared).length,0);
  const inbox=await db.notifications(guest);
  assert.equal(inbox.length,1);
  assert.deepEqual(await db.notifications(stranger),[]);
  await assert.rejects(db.respond(stranger,inbox[0].id,true),{status:404});
  await db.respond(guest,inbox[0].id,false);
  assert.deepEqual(await db.notifications(guest),[]);
  await db.invite(owner,projectId,guest);
  await db.respond(guest,inbox[0].id,true);
  const guestWorkspace=await db.workspace(guest),guestProject=Object.keys(guestWorkspace.shared)[0];
  assert.equal(guestWorkspace.shared[guestProject].owner,false);
  assert.equal(guestWorkspace.state.projects.length,3);
  const edit=guestWorkspace.state.projects.find(project=>project.id===guestProject);
  edit.name='Updated by guest';
  await db.save(guest,guestWorkspace.state,guestWorkspace.revision,{[guestProject]:1},[guestProject]);
  const refreshed=await db.workspace(owner);
  assert.equal(refreshed.state.projects.find(project=>project.id===projectId).name,'Updated by guest');
  assert.equal(refreshed.shared[projectId].revision,2);
  assert.equal(Object.keys((await db.workspace(stranger)).shared).length,0);
  await assert.rejects(db.save(owner,ownerState,1,{[projectId]:1},[projectId]),{status:409});
  const next=refreshed.state;
  next.projects=next.projects.filter(project=>project.id!==projectId);
  next.activeProject=next.projects[0].id;
  await db.save(owner,next,refreshed.revision,{[projectId]:2},[projectId]);
  assert.equal(Object.keys((await db.workspace(guest)).shared).length,0);
 }finally{await db.close();}
});
