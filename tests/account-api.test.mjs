import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApi,passwordHash,verifyPassword } from '../server/api.mjs';
import { seed,validateState,normalizeBoards } from '../dist/model.js';
import { emptyPersonal } from '../dist/personal-model.js';

function memoryDatabase(){
 const users=new Map(),sessions=new Map(),spaces=new Map();
 return {health:async()=>{},findUser:async email=>users.get(email),
  addUser:async(id,email,password_hash)=>{if(users.has(email))throw Object.assign(Error(),{code:'ER_DUP_ENTRY'});const user={id,email,password_hash};users.set(email,user);return user;},
  userById:async id=>[...users.values()].find(user=>user.id===id),
  updateUser:async(id,{email,displayName,passwordHash},sessionHash)=>{
   const user=[...users.values()].find(user=>user.id===id);
   if(users.has(email)&&users.get(email)!==user)throw Object.assign(Error(),{code:'ER_DUP_ENTRY'});
   users.delete(user.email);Object.assign(user,{email,display_name:displayName,...(passwordHash?{password_hash:passwordHash}:{})});users.set(email,user);
   for(const [hash,owner] of sessions)if(owner.id===id&&hash!==sessionHash)sessions.delete(hash);
  },
  addSession:async(hash,id)=>sessions.set(hash,[...users.values()].find(u=>u.id===id)),session:async hash=>sessions.get(hash),logout:async hash=>sessions.delete(hash),
  workspace:async id=>spaces.get(id)||{state:null,revision:0},save:async(id,state,revision)=>{if((spaces.get(id)?.revision||0)!==revision)return null;spaces.set(id,{state,revision:revision+1});return revision+1;}};
}
test('password hashes use random salts and verify without plaintext storage',async()=>{const a=await passwordHash('a long password'),b=await passwordHash('a long password');assert.notEqual(a,b);assert.equal(await verifyPassword('a long password',a),true);assert.equal(await verifyPassword('wrong password',a),false);});
test('empty account workspace is valid',()=>{const s=seed();s.personal=emptyPersonal();s.projects=s.projects.slice(0,1);Object.assign(s.projects[0],{nodes:[],edges:[],releases:[]});assert.equal(validateState(normalizeBoards(s)),true);});
test('account API isolates users, blocks CSRF, validates data, detects stale revisions and revokes sessions',async t=>{
 const origin='https://lilaxy.com',api=createApi({db:memoryDatabase(),origin,secure:true});
 const server=createServer((req,res)=>api(req,res,req.url));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const url='http://127.0.0.1:'+server.address().port;
 async function request(path,method='GET',data,auth={},extra={}){
  const r=await fetch(url+'/api/'+path,{method,headers:{Origin:origin,...(data?{'Content-Type':'application/json'}:{}),...(auth.cookie?{Cookie:auth.cookie,'X-Lilaxy-User':auth.id}:{}),...extra},body:data?JSON.stringify(data):undefined});
  return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')};
 }
 const credentials={email:'Owner@lilaxy.com',password:'correct-password-123'};
 assert.equal((await request('workspace')).status,401);
 assert.equal((await request('auth/register','POST',credentials,{}, {Origin:'https://evil.test'})).status,403);
 const reg=await request('auth/register','POST',credentials);assert.equal(reg.status,200);assert.match(reg.cookie,/HttpOnly/);assert.match(reg.cookie,/Secure/);assert.match(reg.cookie,/SameSite=Lax/);
 const a={cookie:reg.cookie.split(';')[0],id:reg.data.user.id};
 assert.equal(reg.data.user.email,'owner@lilaxy.com');assert.equal((await request('auth/register','POST',credentials)).status,409);
 assert.equal((await request('auth/login','POST',{...credentials,password:'wrong-password-123'})).status,401);
 assert.equal((await request('auth/login','POST',credentials)).status,200);
 const second=await request('auth/register','POST',{...credentials,email:'second@lilaxy.com'}),b={cookie:second.cookie.split(';')[0],id:second.data.user.id};
 const state=seed();state.personal=emptyPersonal();
 assert.equal((await request('workspace','PUT',{state,revision:0},a)).status,200);
 assert.deepEqual((await request('workspace','GET',undefined,a)).data.state,state);
 assert.equal((await request('workspace','GET',undefined,b)).data.state,null);
 assert.equal((await request('workspace','PUT',{state,revision:0},a)).status,409);
 assert.equal((await request('workspace','PUT',{state,revision:1},a)).data.revision,2);
 assert.equal((await request('workspace','PUT',{state:{},revision:2},a)).status,400);
 assert.equal((await request('workspace','PUT',{state,revision:2},b,{'X-Lilaxy-User':a.id})).status,401);
 const oldSession=await request('auth/login','POST',credentials),oldAuth={cookie:oldSession.cookie.split(';')[0],id:a.id};
 const update={displayName:'  Новое имя 🌌  ',email:'New@lilaxy.com',password:'replacement-password-123',currentPassword:credentials.password};
 assert.equal((await request('auth/account','PUT',update)).status,401);
 assert.equal((await request('auth/account','PUT',update,a,{Origin:'https://evil.test'})).status,403);
 assert.equal((await request('auth/account','PUT',update,a,{'X-Lilaxy-User':b.id})).status,401);
 assert.equal((await request('auth/account','PUT',{...update,currentPassword:'wrong'},a)).status,401);
 assert.equal((await request('auth/account','PUT',{...update,displayName:' '},a)).status,400);
 assert.equal((await request('auth/account','PUT',{...update,password:'short'},a)).status,400);
 assert.equal((await request('auth/account','PUT',{...update,email:'second@lilaxy.com'},a)).status,409);
 const changed=await request('auth/account','PUT',update,a);assert.equal(changed.status,200);
 assert.deepEqual(changed.data.user,{id:a.id,email:'new@lilaxy.com',displayName:'Новое имя 🌌'});
 assert.deepEqual((await request('auth/me','GET',undefined,a)).data,changed.data);
 assert.equal((await request('auth/me','GET',undefined,oldAuth)).status,401);
 assert.equal((await request('auth/login','POST',credentials)).status,401);
 assert.equal((await request('auth/login','POST',{email:'new@lilaxy.com',password:credentials.password})).status,401);
 assert.equal((await request('auth/login','POST',{email:'new@lilaxy.com',password:update.password})).status,200);
 assert.deepEqual((await request('workspace','GET',undefined,a)).data.state,state);
 assert.equal((await request('auth/account','PUT',{...update,password:'',currentPassword:update.password,displayName:'Other'},a)).status,200);
 assert.equal((await request('auth/login','POST',{email:'new@lilaxy.com',password:update.password})).status,200);
 assert.equal((await request('auth/logout','POST',{},a)).status,200);
 assert.equal((await request('workspace','GET',undefined,a)).status,401);
});
