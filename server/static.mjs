import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=path.resolve(fileURLToPath(new URL('../dist/',import.meta.url)));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8'};

export async function serveStatic(req,res,pathname){
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  const page=pathname==='/'||pathname==='/register';
  const target=path.resolve(root,'.'+(page?'/index.html':pathname));
  if(!target.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{
    let data=await readFile(target);
    if(pathname==='/register')data=Buffer.from(data.toString().replace('href="https://lilaxy.com/"','href="https://lilaxy.com/register"').replace('<title>Lilaxy — ваше пространство</title>','<title>Создать аккаунт — Lilaxy</title>'));
    res.writeHead(200,{'Content-Type':types[path.extname(target)]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(404).end('Not found');}
}
