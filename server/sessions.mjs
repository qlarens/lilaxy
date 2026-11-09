import { createHash } from 'node:crypto';

const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const userHandle=user=>user.username||'user-'+user.id;
export const sessionCookieName=(secure,cookieDomain)=>
  secure?(cookieDomain?'__Secure-lilaxy_session':'__Host-lilaxy_session'):'lilaxy_session';

export async function readSessionAccounts(req,db,cookieName){
  const cookies=new Map((req.headers.cookie||'').split(';')
    .map(part=>part.trim().split('=')).filter(part=>part.length===2));
  const accountIds=[...cookies.keys()].filter(name=>name.startsWith(cookieName+'_'))
    .map(name=>name.slice(cookieName.length+1)).filter(id=>uuid.test(id)).slice(0,8);
  const tokens=[cookies.get(cookieName),...accountIds.map(id=>cookies.get(cookieName+'_'+id))];
  const users=await Promise.all(tokens.map(token=>
    /^[a-f0-9]{64}$/.test(token||'')
      ?db.session(createHash('sha256').update(token).digest('hex')):null));
  return [...new Map(users.filter(Boolean).map(user=>[user.id,user])).values()];
}

export function createHomeRedirect({db,secure,cookieDomain=''}){
  const cookieName=sessionCookieName(secure,cookieDomain);
  return async(req,res,pathname)=>{
    const host=(req.headers.host||'').toLowerCase().split(':')[0];
    if(pathname!=='/'||!['GET','HEAD'].includes(req.method)||
      !['lilaxy.com','www.lilaxy.com'].includes(host))return false;
    // Both guest pages and account redirects depend on session cookies.
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Vary','Cookie');
    let user;
    try{[user]=await readSessionAccounts(req,db,cookieName);}
    catch{ return false; }
    if(!user)return false;
    const query=new URL(req.url,'https://lilaxy.com').search;
    res.writeHead(302,{
      Location:'https://app.lilaxy.com/@'+encodeURIComponent(userHandle(user))+query,
      'Cache-Control':'no-store'
    }).end();
    return true;
  };
}
