import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer,get } from 'node:http';
import { createHomeRedirect } from '../server/sessions.mjs';
import { createApi,clientKey,passwordHash,verifyPassword } from '../server/api.mjs';
import { seed,validateState,normalizeBoards } from '../dist/model.js';
import { emptyPersonal } from '../dist/personal-model.js';

function memoryDatabase(){
 const users=new Map(),sessions=new Map(),spaces=new Map();
 return {health:async()=>{},findUser:async email=>users.get(email),
  addUser:async(id,email,password_hash)=>{if(users.has(email))throw Object.assign(Error(),{code:'ER_DUP_ENTRY'});const user={id,email,password_hash};users.set(email,user);return user;},
  userById:async id=>[...users.values()].find(user=>user.id===id),
  updateProfile:async(id,username,avatar,displayName)=>{
   const accounts=[...users.values()],user=accounts.find(candidate=>candidate.id===id);
   if(username&&accounts.some(candidate=>candidate.id!==id&&candidate.username===username))throw Object.assign(Error(),{code:'ER_DUP_ENTRY'});
   Object.assign(user,{username,avatar,...(displayName===undefined?{}:{display_name:displayName})});
  },
  updateUser:async(id,{email,displayName,passwordHash},sessionHash)=>{
   const user=[...users.values()].find(user=>user.id===id);
   if(users.has(email)&&users.get(email)!==user)throw Object.assign(Error(),{code:'ER_DUP_ENTRY'});
   users.delete(user.email);Object.assign(user,{email,...(displayName===undefined?{}:{display_name:displayName}),...(passwordHash?{password_hash:passwordHash}:{})});users.set(email,user);
   for(const [hash,owner] of sessions)if(owner.id===id&&hash!==sessionHash)sessions.delete(hash);
  },
  addSession:async(hash,id)=>sessions.set(hash,[...users.values()].find(u=>u.id===id)),session:async hash=>sessions.get(hash),logout:async hash=>sessions.delete(hash),
  workspace:async id=>spaces.get(id)||{state:null,revision:0},save:async(id,state,revision)=>{if((spaces.get(id)?.revision||0)!==revision)return null;spaces.set(id,{state,revision:revision+1});return revision+1;}};
}
test('password hashes use random salts and verify without plaintext storage',async()=>{const a=await passwordHash('a long password'),b=await passwordHash('a long password');assert.notEqual(a,b);assert.equal(await verifyPassword('a long password',a),true);assert.equal(await verifyPassword('wrong password',a),false);});
test('empty account workspace is valid',()=>{const s=seed();s.personal=emptyPersonal();s.projects=s.projects.slice(0,1);Object.assign(s.projects[0],{nodes:[],edges:[],releases:[]});assert.equal(validateState(normalizeBoards(s)),true);});

test('configured www origin can sign in while untrusted origins remain blocked',async t=>{
 const origin='https://lilaxy.com',www='https://www.lilaxy.com';
 const api=createApi({db:memoryDatabase(),origin,origins:[www],secure:true});
 const server=createServer((req,res)=>api(req,res,req.url));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const url='http://127.0.0.1:'+server.address().port+'/api/auth/';
 const credentials={email:'www@lilaxy.com',password:'correct-password-123'};
 async function request(path,requestOrigin,extra={}){
  const response=await fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json',...(requestOrigin?{Origin:requestOrigin}:{}),...extra},body:JSON.stringify(credentials)});
  await response.json();return response;
 }
 for(const invalid of [undefined,'null','https://evil.test','https://www.lilaxy.com.evil.test','http://www.lilaxy.com']){
  assert.equal((await request('register',invalid)).status,403);
 }
 assert.equal((await request('register',www,{'Sec-Fetch-Site':'cross-site'})).status,403);
 const registration=await request('register',www);assert.equal(registration.status,200);
 assert.match(registration.headers.get('set-cookie'),/^__Host-lilaxy_session=/);
 assert.doesNotMatch(registration.headers.get('set-cookie'),/Domain=/i);
 assert.equal((await request('login',www)).status,200);
 assert.equal((await request('login',origin)).status,200);
 const primaryOnly=createApi({db:memoryDatabase(),origin,secure:true});
 const primaryServer=createServer((req,res)=>primaryOnly(req,res,req.url));
 await new Promise(resolve=>primaryServer.listen(0,'127.0.0.1',resolve));t.after(()=>primaryServer.close());
 const rejected=await fetch('http://127.0.0.1:'+primaryServer.address().port+'/api/auth/register',{method:'POST',headers:{Origin:www,'Content-Type':'application/json'},body:JSON.stringify(credentials)});
 assert.equal(rejected.status,403);await rejected.json();
});
test('shared session cookies authenticate on apex and www and logout revokes both',async t=>{
 const origin='https://lilaxy.com',www='https://www.lilaxy.com';
 const api=createApi({db:memoryDatabase(),origin,origins:[www],secure:true,cookieDomain:'lilaxy.com'});
 const server=createServer((req,res)=>api(req,res,req.url));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port+'/api/';
 const credentials={email:'shared@lilaxy.com',password:'correct-password-123'};
 async function request(path,requestOrigin,auth={},data){
  const response=await fetch(base+path,{method:data?'POST':'GET',headers:{Origin:requestOrigin,Host:new URL(requestOrigin).host,...(data?{'Content-Type':'application/json'}:{}),...(auth.cookie?{Cookie:auth.cookie,'X-Lilaxy-User':auth.id}:{})},body:data?JSON.stringify(data):undefined});
  return {status:response.status,data:await response.json(),cookies:response.headers.getSetCookie()};
 }
 const registration=await request('auth/register',origin,{},credentials);assert.equal(registration.status,200);
 const shared=registration.cookies[0];
 assert.match(shared,/^__Secure-lilaxy_session=[a-f0-9]{64};/);
 for(const attribute of ['Domain=lilaxy.com','Path=/','HttpOnly','Secure','SameSite=Lax','Max-Age=2592000'])assert.ok(shared.includes(attribute),attribute);
 assert.match(registration.cookies[1],/^__Host-lilaxy_session=;.*Max-Age=0; Secure$/);
 const auth={cookie:shared.split(';')[0],id:registration.data.user.id};
 for(const host of [origin,www]){
  const me=await request('auth/me',host,auth);assert.equal(me.status,200);assert.equal(me.data.user.id,auth.id);
 }
 assert.equal((await request('auth/me',www,{...auth,cookie:auth.cookie.replace('__Secure-','__Host-')})).status,401);
 assert.equal((await request('auth/logout','https://other.lilaxy.com',auth,{})).status,403);
 const logout=await request('auth/logout',www,auth,{});assert.equal(logout.status,200);
 assert.match(logout.cookies[0],/^__Secure-lilaxy_session=;.*Max-Age=0; Secure; Domain=lilaxy.com$/);
 for(const host of [origin,www])assert.equal((await request('auth/me',host,auth)).status,401);
 const login=await request('auth/login',www,{},credentials);assert.equal(login.status,200);
 const reverseAuth={cookie:login.cookies[0].split(';')[0],id:login.data.user.id};
 assert.equal((await request('auth/me',origin,reverseAuth)).status,200);
 assert.equal((await request('auth/logout',origin,reverseAuth,{})).status,200);
 assert.equal((await request('auth/me',www,reverseAuth)).status,401);
});

test('shared session cookie configuration rejects insecure or unrelated domains',()=>{
 const config={db:memoryDatabase(),origin:'https://lilaxy.com',origins:['https://www.lilaxy.com'],secure:true,cookieDomain:'lilaxy.com'};
 assert.throws(()=>createApi({...config,secure:false}),/HTTPS/);
 for(const domain of ['evil.test','lilaxy.com; Secure','com\r\nX-Test: bad','.lilaxy.com'])assert.throws(()=>createApi({...config,cookieDomain:domain}));
 assert.throws(()=>createApi({...config,origins:['https://evil.test']}),/cover every/);
 assert.throws(()=>createApi({...config,origin:'http://lilaxy.com'}),/cover every/);
});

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

test('account cookies keep two sessions isolated and username routes only select signed-in accounts',async t=>{
 const db=memoryDatabase();
 const origin='https://app.lilaxy.com';
 const api=createApi({db,origin,secure:true,cookieDomain:'lilaxy.com'});
 const redirect=createHomeRedirect({db,secure:true,cookieDomain:'lilaxy.com'});
 const server=createServer(async(req,res)=>{
  const path=new URL(req.url,origin).pathname;
  if(!await redirect(req,res,path))await api(req,res,path);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const url='http://127.0.0.1:'+server.address().port+'/api/';
 const jar=new Map();
 async function request(path,{method='GET',data,id,handle}={}){
  const response=await fetch(url+path,{method,headers:{Origin:origin,
   Cookie:[...jar].map(([key,value])=>key+'='+value).join('; '),
   ...(data?{'Content-Type':'application/json'}:{}),
   ...(id?{'X-Lilaxy-User':id}:{}),...(handle?{'X-Lilaxy-Account':handle}:{})
  },body:data?JSON.stringify(data):undefined});
  for(const value of response.headers.getSetCookie()){
   const [pair]=value.split(';'),[name,token]=pair.split('=');
   if(token)jar.set(name,token);else jar.delete(name);
  }
  return {status:response.status,...await response.json()};
 }
 const register=email=>request('auth/register',{method:'POST',data:{email,password:'correct-password-123'}});
 const first=(await register('first@test.invalid')).user;
 const second=(await register('second@test.invalid')).user;
 const save=(id,username,avatar='',displayName)=>request('auth/profile',{method:'PUT',id,data:{username,avatar,displayName}});
 const jpeg='data:image/jpeg;base64,/9j//9k=';
 const profile=(await save(first.id,' First_User ',jpeg,'  Олексій 🌌  ')).user;
 assert.equal(profile.username,'first_user');
 assert.equal(profile.displayName,'Олексій 🌌');
 assert.equal((await save(first.id,'first_user',jpeg)).user.displayName,profile.displayName);
 assert.equal((await save(first.id,'first_user','','a'.repeat(101))).status,400);
 assert.equal((await save(second.id,'bad/handle')).status,400);
 assert.equal((await save(second.id,'second_user','data:image/svg+xml;base64,AAAA')).status,400);
 assert.equal((await save(second.id,'second_user','',profile.displayName)).status,200);
 assert.equal((await save(second.id,'first_user','','Name from rejected update')).status,409);
 const accounts=(await request('auth/accounts')).accounts;
 assert.deepEqual(new Set(accounts.map(account=>account.username)),new Set(['first_user','second_user']));
 assert.ok(accounts.every(account=>account.displayName===profile.displayName));
 assert.equal(accounts.find(account=>account.id===first.id).avatar,jpeg);
 assert.equal(accounts.find(account=>account.id===second.id).avatar,'');
 assert.equal((await request('auth/me',{handle:'first_user'})).user.id,first.id);
 assert.equal((await request('auth/me',{handle:'second_user'})).user.id,second.id);
 assert.equal((await request('auth/select',{method:'POST',id:first.id,data:{}})).status,200);
 assert.equal((await request('auth/me')).user.id,first.id);
 const home=await new Promise((resolve,reject)=>get(url.replace(/api\/$/,''),{headers:{Host:'lilaxy.com',
  Cookie:[...jar].map(([name,value])=>name+'='+value).join('; ')}},response=>{
   response.resume();resolve(response.headers.location);
 }).on('error',reject));
 assert.equal(home,'https://app.lilaxy.com/@first_user');
 const credentials=await request('auth/account',{method:'PUT',id:second.id,
  data:{email:'updated@test.invalid',currentPassword:'correct-password-123'}});
 assert.equal(credentials.status,200);
 assert.equal(credentials.user.displayName,profile.displayName);
 assert.equal((await request('auth/me',{handle:'unowned'})).status,401);
 await request('auth/logout',{method:'POST',id:first.id,data:{}});
 assert.equal((await request('auth/me',{handle:'first_user'})).status,401);
 assert.equal((await request('auth/me',{handle:'second_user'})).user.id,second.id);
 assert.deepEqual((await request('auth/accounts')).accounts.map(account=>account.id),[second.id]);
});

test('production accepts sign-in on the workspace subdomain with the old origin settings',async t=>{
 const apex='https://lilaxy.com',app='https://app.lilaxy.com';
 const api=createApi({db:memoryDatabase(),origin:apex,secure:true,cookieDomain:'lilaxy.com'});
 const server=createServer((req,res)=>api(req,res,req.url));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port+'/api/auth/';
 const credentials={email:'workspace@test.invalid',password:'correct-password-123'};
 const request=(action,origin,site='same-origin')=>fetch(base+action,{method:'POST',headers:{
  Origin:origin,'Content-Type':'application/json','Sec-Fetch-Site':site
 },body:JSON.stringify(credentials)});
 assert.equal((await request('register',apex)).status,200);
 const login=await request('login',app);
 assert.equal(login.status,200);
 assert.match(login.headers.getSetCookie()[0],/Domain=lilaxy\.com/);
 assert.equal((await login.json()).user.email,credentials.email);
 for(const origin of ['http://app.lilaxy.com','https://app.lilaxy.com.invalid','https://other.lilaxy.com']){
  assert.equal((await request('login',origin)).status,403);
 }
 assert.equal((await request('login',app,'cross-site')).status,403);
});

test('closing every session requires the trusted browser and password and preserves another account',async t=>{
 const db=memoryDatabase(),origin='https://app.lilaxy.com',tokens=new Map(),trusted=new Map();
 const addSession=db.addSession;
 db.addSession=async(hash,id,device)=>{tokens.set(hash,{id,device});await addSession(hash,id);};
 db.trustDevice=async(id,hash,device)=>{
   if(tokens.get(hash)?.device!==device)return 'deviceUnavailable';
   trusted.set(id,device);return 'trusted';
 };
 db.revokeAllSessions=async(id,hash,device)=>{
   if(!trusted.has(id)||tokens.get(hash)?.device!==device||trusted.get(id)!==device)return 'trustedSessionRequired';
   for(const [token,session] of tokens)if(session.id===id)await db.logout(token);
   return 'current';
 };
 const api=createApi({db,origin,secure:true,cookieDomain:'lilaxy.com'});
 const server=createServer((req,res)=>api(req,res,new URL(req.url,origin).pathname));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port+'/api/';
 const password='correct-password-123',first=new Map(),second=new Map();
 async function call(jar,path,{method='GET',data,id}={}){
   const response=await fetch(base+path,{method,headers:{Origin:origin,
     Cookie:[...jar].map(pair=>pair.join('=')).join('; '),
     ...(id?{'X-Lilaxy-User':id}:{}),...(data?{'Content-Type':'application/json'}:{})
   },body:data?JSON.stringify(data):undefined});
   for(const line of response.headers.getSetCookie()){
     const [key,value]=line.split(';')[0].split('=');
     if(value)jar.set(key,value);else jar.delete(key);
   }
   return {status:response.status,...await response.json()};
 }
 const owner={email:'owner@test.invalid',password},other={email:'other@test.invalid',password};
 const {user}=await call(first,'auth/register',{method:'POST',data:owner});
 assert.equal((await call(second,'auth/login',{method:'POST',data:owner})).status,200);
 const trust=currentPassword=>call(first,'auth/trusted-device',{method:'PUT',id:user.id,data:{currentPassword}});
 const close=(jar,currentPassword)=>call(jar,'auth/sessions',{method:'DELETE',id:user.id,data:{all:true,currentPassword}});
 assert.equal((await close(first,password)).status,403);
 assert.equal((await trust('wrong')).status,401);
 assert.equal((await trust(password)).status,200);
 assert.equal((await close(second,password)).status,403);
 assert.equal((await close(first,'wrong')).status,401);
 const otherAccount=(await call(first,'auth/register',{method:'POST',data:other})).user;
 const primary=first.get('__Secure-lilaxy_session');
 assert.equal((await close(first,password)).current,true);
 assert.equal(first.get('__Secure-lilaxy_session'),primary);
 assert.equal(first.has('__Secure-lilaxy_session_'+user.id),false);
 assert.equal((await call(second,'auth/status',{id:user.id})).status,401);
 assert.equal((await call(first,'auth/status',{id:otherAccount.id})).status,200);
});

test('rate limits group IPv6 by /64 and trust X-Real-IP only from the loopback proxy',()=>{
 const key=(remoteAddress,real)=>clientKey({socket:{remoteAddress},headers:real?{'x-real-ip':real}:{}});
 assert.equal(key('203.0.113.9','198.51.100.1'),'203.0.113.9');
 assert.equal(key('127.0.0.1','198.51.100.1'),'198.51.100.1');
 assert.equal(key('::ffff:127.0.0.1','2001:db8:1:2:aaaa::1'),'2001:db8:1:2::/64');
 assert.equal(key('2001:db8:1:2:ffff:ffff:ffff:1'),key('2001:0db8:0001:0002::7'));
 assert.notEqual(key('2001:db8:1:2::1'),key('2001:db8:1:3::1'));
 assert.equal(key('::1'),'0:0:0:0::/64');
});

test('login is limited per email across addresses and queues concurrent hashing',async t=>{
 const origin='http://localhost:4173',api=createApi({db:memoryDatabase(),origin,secure:false});
 const server=createServer((req,res)=>api(req,res,req.url));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
 const url='http://127.0.0.1:'+server.address().port+'/api/auth/';
 const post=(path,email,ip)=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,'X-Real-IP':ip},
  body:JSON.stringify({email,password:'correct-password-123'})}).then(async response=>(await response.json(),response.status));
 assert.equal(await post('register','victim@lilaxy.com','198.51.100.1'),200);
 const statuses=await Promise.all(Array.from({length:12},(_,i)=>post('login','victim@lilaxy.com','2001:db8:'+i+'::1')));
 assert.deepEqual(statuses,Array(12).fill(200));
 for(let i=0;i<8;i++)await post('login','victim@lilaxy.com','203.0.113.'+i);
 assert.equal(await post('login','victim@lilaxy.com','203.0.113.200'),429);
 assert.equal(await post('login','other@lilaxy.com','203.0.113.201'),401);
});
