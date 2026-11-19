import { createServer } from 'node:http';
import { serveStatic } from './server/static.mjs';
import { createApi } from './server/api.mjs';
import { connectDatabase } from './server/database.mjs';
import { createHomeRedirect } from './server/sessions.mjs';
const production=process.env.NODE_ENV==='production';
const origin=process.env.APP_ORIGIN||'http://localhost:4173';
const origins=[origin,...(process.env.APP_ADDITIONAL_ORIGINS||'').split(',').map(value=>value.trim()).filter(Boolean)];
for(const value of origins){
  const parsed=new URL(value);
  if(parsed.origin!==value||!['http:','https:'].includes(parsed.protocol))throw Error('Application origins must contain only scheme, host and optional port');
  if(production&&parsed.protocol!=='https:')throw Error('HTTPS application origins required');
}
const db=await connectDatabase();
const api=createApi({db,origin,origins,secure:production,cookieDomain:process.env.SESSION_COOKIE_DOMAIN||''});
const redirectHome=createHomeRedirect({db,secure:production,cookieDomain:process.env.SESSION_COOKIE_DOMAIN||''});
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','same-origin');
  // Images stay open to https: Markdown notes may embed external pictures.
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https:; connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  if(production)res.setHeader('Strict-Transport-Security','max-age=31536000');
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if(pathname.startsWith('/api/'))return await api(req,res,pathname);
    if(await redirectHome(req,res,pathname))return;
    await serveStatic(req,res,pathname);
  } catch { res.writeHead(404).end('Not found'); }
});
server.requestTimeout=30000;
server.listen(Number(process.env.PORT || 4173), process.env.HOST||'127.0.0.1', () => console.log('Lilaxy: port ' + server.address().port));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(async()=>{await db.close();process.exit(0);}));
