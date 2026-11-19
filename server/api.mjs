import { randomBytes,randomUUID,createHash,scrypt,timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { validateState } from '../dist/model.js';
import { readSessionAccounts,sessionCookieName,userHandle } from './sessions.mjs';
const derive=promisify(scrypt),hashToken=value=>createHash('sha256').update(value).digest('hex');
export async function passwordHash(password,salt=randomBytes(16).toString('hex')){
  const key=await derive(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});return `${salt}:${key.toString('hex')}`;
}
export async function verifyPassword(password,stored){
  const [salt,key]=stored.split(':');const actual=(await passwordHash(password,salt)).split(':')[1];
  return timingSafeEqual(Buffer.from(actual,'hex'),Buffer.from(key,'hex'));
}
const dummyHash=await passwordHash('invalid credentials');
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const usernamePattern=/^[a-z0-9][a-z0-9_]{2,31}$/;
const publicUser=user=>({id:user.id,email:user.email,displayName:user.display_name||'',
  ...('username' in user?{username:userHandle(user),avatar:user.avatar||''}:{})});
function validAvatar(avatar){
  if(avatar==='')return true;
  if(typeof avatar!=='string'||avatar.length>350000||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+={0,2}$/.test(avatar))return false;
  const bytes=Buffer.from(avatar.slice('data:image/jpeg;base64,'.length),'base64');
  return bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217;
}
const fail=(status,code)=>Object.assign(Error(code),{status,code});
function readDisplayName(data){
  if(data?.displayName===undefined)return;
  if(typeof data.displayName!=='string')throw fail(400,'name_format');
  const name=data.displayName.trim();
  if(name.length>100)throw fail(400,'name_format');
  return name;
}
async function body(req,limit=16*1024*1024){let size=0;const chunks=[];
  for await(const chunk of req){size+=chunk.length;if(size>limit)throw fail(413,'too_large');chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString());}catch{throw fail(400,'invalid_json');}
}
// One IPv6 customer usually owns a whole /64, so count attempts per /64.
export function clientKey(req){
  const peer=req.socket.remoteAddress||'';
  // nginx resolves the Cloudflare client address (realip module) and is the only loopback peer.
  const ip=(['127.0.0.1','::1','::ffff:127.0.0.1'].includes(peer)&&req.headers['x-real-ip'])||peer;
  if(!ip.includes(':')||ip.startsWith('::ffff:'))return ip.replace('::ffff:','');
  const [head,tail='']=ip.split('%')[0].split('::'),left=head?head.split(':'):[],right=tail?tail.split(':'):[];
  const groups=ip.includes('::')?[...left,...Array(Math.max(0,8-left.length-right.length)).fill('0'),...right]:left;
  return groups.slice(0,4).map(part=>parseInt(part||'0',16).toString(16)).join(':')+'::/64';
}
// Address counters can be flooded and evicted; per-account counters grow only at hashing speed, so the cap is not reached within a window.
function hit(map,key,max,window,cap){
  const now=Date.now();let entry=map.get(key);
  if(!entry||entry.until<now){
    map.delete(key);
    if(map.size>=cap){for(const[name,value]of map)if(value.until<now)map.delete(name);for(const name of map.keys()){if(map.size<cap)break;map.delete(name);}}
    entry={count:0,until:now+window};map.set(key,entry);
  }
  if(++entry.count>max)throw Object.assign(fail(429,'rate_limit'),{retry:Math.ceil((entry.until-now)/1000)});
}
export function createApi({db,origin,origins=[],secure,cookieDomain=''}){
  const allowedOrigins=new Set([origin,...origins]);
  // The public site sends users to the app even with an older production environment file.
  if(secure&&(origin==='https://lilaxy.com'||origin==='https://www.lilaxy.com'))allowedOrigins.add('https://app.lilaxy.com');
  if(cookieDomain){
    if(!secure||!/^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(cookieDomain))throw Error('Shared session cookies require HTTPS and a valid domain');
    for(const value of allowedOrigins){
      const url=new URL(value);
      if(url.protocol!=='https:'||!(url.hostname===cookieDomain||url.hostname.endsWith('.'+cookieDomain)))throw Error('Session cookie domain must cover every application origin');
    }
  }
  const cookieName=sessionCookieName(secure,cookieDomain),attempts=new Map(),addresses=new Map(),waiting=[];let activeAuth=0;
  const window=15*60*1000,limit=(key,max,span=window)=>hit(attempts,key,max,span,100000);
  // Password hashing is slow: run at most 4 at once and queue the rest instead of rejecting everyone.
  async function authSlot(work){
    if(activeAuth<4)activeAuth++;
    else if(waiting.length<100)await new Promise(resolve=>waiting.push(resolve));
    else throw fail(429,'rate_limit');
    try{return await work();}finally{const next=waiting.shift();if(next)next();else activeAuth--;}
  }
  const cookie=(token,age,name=cookieName)=>`${name}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure?'; Secure':''}${cookieDomain?'; Domain='+cookieDomain:''}`;
  const sessionCookies=(token,age)=>cookieDomain?[cookie(token,age),'__Host-lilaxy_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure']:cookie(token,age);
  const accountCookie=id=>cookieName+'_'+id;
  const sessionAge=30*86400;
  async function verifySessionPassword(user,password){
    limit('account:'+user.id,30);
    if(typeof password!=='string'||password.length>128)throw fail(400,'invalid_credentials');
    return authSlot(async()=>{
      const current=await db.userById(user.id);
      if(!current||!await verifyPassword(password,current.password_hash))throw fail(401,'invalid_credentials');
      return current.password_hash;
    });
  }
  return async(req,res,pathname)=>{
    const cookies=new Map((req.headers.cookie||'').split(';').map(part=>part.trim().split('=')).filter(part=>part.length===2));
    const deviceName=cookieName+'_device';
    const deviceCookie=cookies.get(deviceName);
    const existingDevice=/^[a-f0-9]{64}$/.test(deviceCookie||'')?deviceCookie:undefined;
    const device=existingDevice||randomBytes(32).toString('hex');
    const agent=(req.headers['user-agent']||'').slice(0,300);
    const session=async token=>/^[a-f0-9]{64}$/.test(token||'')?db.session(hashToken(token)):null;
    const accountIds=[...cookies.keys()].filter(name=>name.startsWith(cookieName+'_'))
      .map(name=>name.slice(cookieName.length+1)).filter(id=>uuid.test(id)).slice(0,8);
    async function accounts(){
      return readSessionAccounts(req,db,cookieName);
    }
    const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
    try{
      if(!['GET','HEAD'].includes(req.method)){
        if(!req.headers.origin||!allowedOrigins.has(req.headers.origin)||req.headers['sec-fetch-site']==='cross-site')throw fail(403,'origin');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw fail(415,'content_type');
      }
      if(pathname==='/api/health'&&req.method==='GET'){await db.health();return send(200,{ok:true});}
      if(['/api/auth/login','/api/auth/register'].includes(pathname)&&req.method==='POST'){
        hit(addresses,'ip:'+clientKey(req),30,window,50000);
        const data=await body(req,16*1024),email=typeof data?.email==='string'?data.email.trim().toLowerCase():'',password=data?.password;
        if(email.length>254||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<12||password.length>128)throw fail(400,'credentials_format');
        const register=pathname.endsWith('register');
        return await authSlot(async()=>{
          // Per-email limit stops password guessing spread over many addresses.
          if(!register)limit('login:'+email,20);
          let user;
          if(register){
            try{user=await db.addUser(randomUUID(),email,await passwordHash(password));}
            catch(error){if(error.code==='ER_DUP_ENTRY')throw fail(409,'email_exists');throw error;}
          }else{
            user=await db.findUser(email);const valid=await verifyPassword(password,user?.password_hash||dummyHash);
            if(!user||!valid)throw fail(401,'invalid_credentials');
          }
          const token=randomBytes(32).toString('hex');await db.addSession(hashToken(token),user.id,device,agent);
          const base=[sessionCookies(token,sessionAge)].flat();
          const oldToken=cookies.get(cookieName),oldUser=await session(oldToken);
          const legacy=oldUser&&oldUser.id!==user.id&&!accountIds.includes(oldUser.id)&&accountIds.length<7
            ?[cookie(oldToken,sessionAge,accountCookie(oldUser.id))]:[];
          const removed=accountIds.length>=8&&!accountIds.includes(user.id)?[cookie('',0,accountCookie(accountIds.at(-1)))]:[];
          res.setHeader('Set-Cookie',[...base,cookie(token,sessionAge,accountCookie(user.id)),...legacy,...removed,cookie(device,31536000,deviceName)]);
          return send(200,{user:publicUser(user)});
        });
      }
      if(pathname==='/api/auth/accounts'&&req.method==='GET'){
        return send(200,{accounts:(await accounts()).map(({id,email,display_name,username,avatar})=>
          ({id,email,displayName:display_name||'',username:userHandle({id,username}),avatar:avatar||''}))});
      }
      if(pathname==='/api/auth/me'&&req.method==='GET'){
        const handle=req.headers['x-lilaxy-account'];
        const available=await accounts();
        const user=handle?available.find(user=>userHandle(user)===handle):available[0];
        if(!user)throw fail(401,'unauthorized');
        return send(200,{user:publicUser(user)});
      }
      const expected=req.headers['x-lilaxy-user'];
      const token=(uuid.test(expected||'')&&cookies.get(accountCookie(expected)))||cookies.get(cookieName);
      const user=await session(token);if(!user)throw fail(401,'unauthorized');
      if(pathname!=='/api/auth/me'&&req.headers['x-lilaxy-user']!==user.id)throw fail(401,'account_changed');
      const sessionHash=hashToken(token);
      if(pathname==='/api/auth/select'&&req.method==='POST'){
        await db.rememberDevice?.(sessionHash,device,agent);
        res.setHeader('Set-Cookie',[...[sessionCookies(token,sessionAge)].flat(),cookie(device,31536000,deviceName)]);
        return send(200,{ok:true});
      }
      if(pathname==='/api/auth/status'&&req.method==='GET')return send(200,{ok:true});
      if(pathname==='/api/auth/sessions'&&req.method==='GET'){
        return send(200,await db.listSessions(user.id,sessionHash,existingDevice));
      }
      if((pathname==='/api/auth/sessions'&&req.method==='DELETE')||
        (pathname==='/api/auth/trusted-device'&&req.method==='PUT')){
        const data=await body(req);
        let result,clearPrimary=token===cookies.get(cookieName);
        if(pathname==='/api/auth/trusted-device'||data?.all===true){
          const passwordHash=await verifySessionPassword(user,data?.currentPassword);
          if(pathname==='/api/auth/sessions'&&!clearPrimary)clearPrimary=(await session(cookies.get(cookieName)))?.id===user.id;
          result=pathname==='/api/auth/trusted-device'
            ?await db.trustDevice(user.id,sessionHash,existingDevice,passwordHash)
            :await db.revokeAllSessions(user.id,sessionHash,existingDevice,passwordHash);
        }else{
          if(typeof data?.id!=='string'||!/^[a-f0-9]{64}$/.test(data.id))throw fail(400,'sessionMissing');
          result=await db.revokeSession(user.id,sessionHash,existingDevice,data.id);
        }
        if(result==='trustedSessionRequired'||result==='deviceUnavailable')throw fail(403,result);
        if(result==='sessionMissing')throw fail(404,result);
        if(result==='unauthorized'||result==='invalid_credentials')throw fail(401,result);
        if(result==='current'){
          const base=clearPrimary?[sessionCookies('',0)].flat():[];
          res.setHeader('Set-Cookie',[...base,cookie('',0,accountCookie(user.id))]);
        }
        return send(200,{current:result==='current'});
      }
      if(pathname==='/api/auth/profile'&&req.method==='PUT'){
        const data=await body(req);
        const username=typeof data?.username==='string'?data.username.trim().toLowerCase():'';
        if(username&&!usernamePattern.test(username))throw fail(400,'username_format');
        if(!validAvatar(data?.avatar))throw fail(400,'avatar_format');
        const displayName=readDisplayName(data);
        try{await db.updateProfile(user.id,username||null,data.avatar||null,displayName);}
        catch(error){if(error.code==='ER_DUP_ENTRY')throw fail(409,'username_exists');throw error;}
        return send(200,{user:publicUser({...user,username,avatar:data.avatar,display_name:displayName??user.display_name})});
      }
      if(pathname==='/api/auth/account'&&req.method==='PUT'){
        limit('account:'+user.id,30);
        const data=await body(req),email=typeof data?.email==='string'?data.email.trim().toLowerCase():'',password=data?.password||'';
        const displayName=readDisplayName(data);
        if(displayName==='')throw fail(400,'name_format');
        if(email.length>254||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password&&(password.length<12||password.length>128))throw fail(400,'credentials_format');
        if(typeof data.currentPassword!=='string'||data.currentPassword.length>128)throw fail(400,'invalid_credentials');
        return await authSlot(async()=>{
          const current=await db.userById(user.id);
          if(!current||!await verifyPassword(data.currentPassword,current.password_hash))throw fail(401,'invalid_credentials');
          try{await db.updateUser(user.id,{email,displayName,passwordHash:password?await passwordHash(password):null},hashToken(token));}
          catch(error){if(error.code==='ER_DUP_ENTRY')throw fail(409,'email_exists');throw error;}
          return send(200,{user:publicUser({...current,email,display_name:displayName??current.display_name})});
        });
      }
      if(pathname==='/api/auth/logout'&&req.method==='POST'){
        await db.logout(hashToken(token));
        const base=token===cookies.get(cookieName)?[sessionCookies('',0)].flat():[];
        res.setHeader('Set-Cookie',[...base,cookie('',0,accountCookie(user.id))]);
        return send(200,{ok:true});
      }
      if(pathname==='/api/people'&&req.method==='GET'){
        const raw=(new URL(req.url,'http://localhost').searchParams.get('q')||'').trim().toLowerCase();
        const q=raw.startsWith('@')?raw.slice(1):raw;
        const handle=usernamePattern.test(q)||(q.startsWith('user-')&&uuid.test(q.slice(5)));
        const email=/^[^@\s]+@[^@\s]+$/.test(q);
        if(q.length>254||(!handle&&!email))return send(200,{people:[]});
        limit('directory:'+user.id,30,60000);
        return send(200,{people:await db.findPeople(user.id,q)});
      }
      if(pathname==='/api/project-invitations'&&req.method==='POST'){
        const data=await body(req);
        if(typeof data?.projectId!=='string'||data.projectId.length>100||!uuid.test(data?.recipient||''))throw fail(400,'invalid_invitation');
        limit('invite:'+user.id,30,3600000);
        await db.invite(user.id,data.projectId,data.recipient);
        return send(200,{ok:true});
      }
      if(pathname==='/api/notifications'&&req.method==='GET')return send(200,{notifications:await db.notifications(user.id)});
      if(pathname==='/api/project-invitations'&&req.method==='PUT'){
        const data=await body(req);
        if(!uuid.test(data?.id||'')||typeof data?.accept!=='boolean')throw fail(400,'invalid_invitation');
        await db.respond(user.id,data.id,data.accept);
        return send(200,{ok:true});
      }
      if(pathname==='/api/workspace'&&req.method==='GET'){
        const workspace=await db.workspace(user.id);
        const version=hashToken(JSON.stringify([user.id,workspace.revision,workspace.shared]));
        res.setHeader('ETag','"'+version+'"');
        if(req.headers['if-none-match']==='"'+version+'"'){res.writeHead(304,{'Cache-Control':'no-store'}).end();return;}
        return send(200,workspace);
      }
      if(pathname==='/api/workspace'&&req.method==='PUT'){
        const data=await body(req);let valid=false;try{valid=validateState(data?.state);}catch{}
        if(!valid||!Number.isSafeInteger(data.revision)||data.revision<0)throw fail(400,'invalid_workspace');
        const changes=data.changes??{};
        if(!changes||typeof changes!=='object'||Array.isArray(changes)||Object.keys(changes).length>200||
          Object.entries(changes).some(([id,version])=>id.length>100||!Number.isSafeInteger(version)||version<1))throw fail(400,'invalid_workspace');
        const known=data.known;
        if(known!==undefined&&(!Array.isArray(known)||known.length>200||known.some(id=>typeof id!=='string'||id.length>100)))throw fail(400,'invalid_workspace');
        const result=await db.save(user.id,data.state,data.revision,changes,known);
        if(!result)throw fail(409,'conflict');
        return send(200,typeof result==='number'?{revision:result}:result);
      }
      throw fail(404,'not_found');
    }catch(error){if(!error.status)console.error('API failed',error.code||error.name);if(error.retry)res.setHeader('Retry-After',String(error.retry));send(error.status||503,{error:error.status?error.code:'unavailable'});}
  };
}
