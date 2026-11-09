import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=path.resolve(fileURLToPath(new URL('../dist/',import.meta.url)));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8','.webm':'video/webm','.webp':'image/webp','.png':'image/png','.vtt':'text/vtt; charset=utf-8'};

export async function serveStatic(req,res,pathname){
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  const host=(req.headers.host||'').toLowerCase().split(':')[0];
  const publicSite=host==='lilaxy.com'||host==='www.lilaxy.com';
  const workspacePath=pathname==='/register'||/^\/@(?:[a-z0-9_]{3,32}|user-[a-f0-9-]{36})$/i.test(pathname);
  if(publicSite&&workspacePath){
    res.writeHead(308,{Location:'https://app.lilaxy.com'+pathname+new URL(req.url,'http://localhost').search}).end();
    return;
  }
  const landing=pathname==='/welcome'||(publicSite&&pathname==='/')||pathname==='/landing.html';
  const app=!landing&&(pathname==='/'||workspacePath);
  const target=path.resolve(root,'.'+(landing?'/landing.html':app?'/index.html':pathname));
  if(!target.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  try{
    let data=await readFile(target);
    if(host==='app.lilaxy.com'||pathname.startsWith('/@'))res.setHeader('X-Robots-Tag','noindex, nofollow');
    if(pathname==='/register')data=Buffer.from(data.toString().replace('href="https://lilaxy.com/"','href="https://lilaxy.com/register"').replace('<title>Lilaxy — ваше пространство</title>','<title>Создать аккаунт — Lilaxy</title>'));
    const extension=path.extname(target);
    const headers={'Content-Type':types[extension]||'application/octet-stream','Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'};
    let status=200;
    if(extension==='.webm'){
      headers['Accept-Ranges']='bytes';
      const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||'');
      if(range&&(range[1]||range[2])){
        const start=range[1]?Number(range[1]):Math.max(0,data.length-Number(range[2]));
        const end=range[1]&&range[2]?Math.min(Number(range[2]),data.length-1):data.length-1;
        if(start>end||start>=data.length){res.writeHead(416,{'Content-Range':'bytes */'+data.length}).end();return;}
        headers['Content-Range']=`bytes ${start}-${end}/${data.length}`;
        data=data.subarray(start,end+1);
        status=206;
      }
    }
    res.writeHead(status,{...headers,'Content-Length':data.length});
    res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(404).end('Not found');}
}
