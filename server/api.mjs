import { randomBytes,randomUUID,createHash,scrypt,timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { validateState } from '../dist/model.js';
const derive=promisify(scrypt),hashToken=value=>createHash('sha256').update(value).digest('hex');
export async function passwordHash(password,salt=randomBytes(16).toString('hex')){
  const key=await derive(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});return `${salt}:${key.toString('hex')}`;
}
export async function verifyPassword(password,stored){
  const [salt,key]=stored.split(':');const actual=(await passwordHash(password,salt)).split(':')[1];
  return timingSafeEqual(Buffer.from(actual,'hex'),Buffer.from(key,'hex'));
}
const dummyHash=await passwordHash('invalid credentials');
const publicUser=user=>({id:user.id,email:user.email,displayName:user.display_name||''});
const fail=(status,code)=>Object.assign(Error(code),{status,code});
async function body(req){let size=0;const chunks=[];
  for await(const chunk of req){size+=chunk.length;if(size>16*1024*1024)throw fail(413,'too_large');chunks.push(chunk);}
  try{return JSON.parse(Buffer.concat(chunks).toString());}catch{throw fail(400,'invalid_json');}
}
export function createApi({db,origin,secure}){
  const cookieName=secure?'__Host-lilaxy_session':'lilaxy_session',attempts=new Map();let activeAuth=0;
  const cookie=(token,age)=>`${cookieName}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure?'; Secure':''}`;
  return async(req,res,pathname)=>{
    const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
    try{
      if(!['GET','HEAD'].includes(req.method)){
        if(req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site')throw fail(403,'origin');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))throw fail(415,'content_type');
      }
      if(pathname==='/api/health'&&req.method==='GET'){await db.health();return send(200,{ok:true});}
      if(['/api/auth/login','/api/auth/register'].includes(pathname)&&req.method==='POST'){
        const now=Date.now();for(const[key,value]of attempts)if(value.until<now)attempts.delete(key);
        // nginx overwrites X-Real-IP, app binds loopback only. Never expose app port publicly.
        const ip=req.headers['x-real-ip']||req.socket.remoteAddress;
        const entry=attempts.get(ip)||{count:0,until:now+15*60*1000};
        if(entry.count>=30||activeAuth>=4||attempts.size>10000){res.setHeader('Retry-After','900');throw fail(429,'rate_limit');}
        entry.count++;attempts.set(ip,entry);
        const data=await body(req),email=typeof data?.email==='string'?data.email.trim().toLowerCase():'',password=data?.password;
        if(email.length>254||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<12||password.length>128)throw fail(400,'credentials_format');
        activeAuth++;
        try{
          let user;
          if(pathname.endsWith('register')){
            try{user=await db.addUser(randomUUID(),email,await passwordHash(password));}
            catch(error){if(error.code==='ER_DUP_ENTRY')throw fail(409,'email_exists');throw error;}
          }else{
            user=await db.findUser(email);const valid=await verifyPassword(password,user?.password_hash||dummyHash);
            if(!user||!valid)throw fail(401,'invalid_credentials');
          }
          const token=randomBytes(32).toString('hex');await db.addSession(hashToken(token),user.id);
          res.setHeader('Set-Cookie',cookie(token,30*86400));return send(200,{user:publicUser(user)});
        }finally{activeAuth--;}
      }
      const token=(req.headers.cookie||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1)||'';
      const user=token?await db.session(hashToken(token)):null;if(!user)throw fail(401,'unauthorized');
      if(pathname!=='/api/auth/me'&&req.headers['x-lilaxy-user']!==user.id)throw fail(401,'account_changed');
      if(pathname==='/api/auth/me'&&req.method==='GET')return send(200,{user:publicUser(user)});
      if(pathname==='/api/auth/account'&&req.method==='PUT'){
        const key='account:'+user.id,now=Date.now(),entry=attempts.get(key)||{count:0,until:now+15*60*1000};
        if(entry.until<now){entry.count=0;entry.until=now+15*60*1000;}
        if(entry.count>=30||activeAuth>=4)throw fail(429,'rate_limit');
        entry.count++;attempts.set(key,entry);
        const data=await body(req),email=typeof data?.email==='string'?data.email.trim().toLowerCase():'',displayName=typeof data?.displayName==='string'?data.displayName.trim():'',password=data?.password||'';
        if(!displayName||displayName.length>100)throw fail(400,'name_format');
        if(email.length>254||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password&&(password.length<12||password.length>128))throw fail(400,'credentials_format');
        if(typeof data.currentPassword!=='string'||data.currentPassword.length>128)throw fail(400,'invalid_credentials');
        activeAuth++;
        try{
          const current=await db.userById(user.id);
          if(!current||!await verifyPassword(data.currentPassword,current.password_hash))throw fail(401,'invalid_credentials');
          try{await db.updateUser(user.id,{email,displayName,passwordHash:password?await passwordHash(password):null},hashToken(token));}
          catch(error){if(error.code==='ER_DUP_ENTRY')throw fail(409,'email_exists');throw error;}
          return send(200,{user:{id:user.id,email,displayName}});
        }finally{activeAuth--;}
      }
      if(pathname==='/api/auth/logout'&&req.method==='POST'){await db.logout(hashToken(token));res.setHeader('Set-Cookie',cookie('',0));return send(200,{ok:true});}
      if(pathname==='/api/workspace'&&req.method==='GET')return send(200,await db.workspace(user.id));
      if(pathname==='/api/workspace'&&req.method==='PUT'){
        const data=await body(req);let valid=false;try{valid=validateState(data?.state);}catch{}
        if(!valid||!Number.isSafeInteger(data.revision)||data.revision<0)throw fail(400,'invalid_workspace');
        const revision=await db.save(user.id,data.state,data.revision);if(!revision)throw fail(409,'conflict');return send(200,{revision});
      }
      throw fail(404,'not_found');
    }catch(error){if(!error.status)console.error('API failed',error.code||error.name);send(error.status||503,{error:error.status?error.code:'unavailable'});}
  };
}
