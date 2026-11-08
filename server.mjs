import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createApi } from './server/api.mjs';
import { connectDatabase } from './server/database.mjs';
const production=process.env.NODE_ENV==='production';
const origin=process.env.APP_ORIGIN||'http://localhost:4173';
if(production&&new URL(origin).protocol!=='https:')throw Error('HTTPS APP_ORIGIN required');
const db=await connectDatabase();
const api=createApi({db,origin,secure:production});
const root = path.resolve(fileURLToPath(new URL('./dist/', import.meta.url)));
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.json':'application/json' };
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','same-origin');
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if(pathname.startsWith('/api/'))return await api(req,res,pathname);
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
    const target = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!target.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    const data = await readFile(target);
    res.writeHead(200, { 'Content-Type': types[path.extname(target)] || 'application/octet-stream', 'Cache-Control':'no-cache', 'X-Content-Type-Options':'nosniff' });
    res.end(req.method==='HEAD'?undefined:data);
  } catch { res.writeHead(404).end('Not found'); }
});
server.requestTimeout=30000;
server.listen(Number(process.env.PORT || 4173), process.env.HOST||'127.0.0.1', () => console.log('Lilaxy: port ' + server.address().port));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(async()=>{await db.close();process.exit(0);}));
