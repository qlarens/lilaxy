import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=path.resolve(fileURLToPath(new URL('../dist/',import.meta.url)));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.json':'application/json','.txt':'text/plain; charset=utf-8','.xml':'application/xml; charset=utf-8','.webp':'image/webp','.png':'image/png'};

const assetType=/\.(?:js|css|svg|png|webp)$/;
const versionedAsset=/^\/_assets\/([0-9a-f]{40})(\/.+)$/;
const htmlAsset=/((?:href|src)=")((?:\/[\w.-]+)+\.(?:js|css|svg|png|webp))(?=["?#])/g;

export function createStaticHandler(dist){
  const release=path.basename(path.dirname(dist)),releases=path.dirname(path.dirname(dist));
  // The deployment keeps each commit in releases/<sha> so open tabs can still load its modules.
  const versioned=path.basename(releases)==='releases'&&/^[0-9a-f]{40}$/.test(release);
  return async function serveStatic(req,res,pathname){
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
    const asset=versionedAsset.exec(pathname);
    if(pathname.startsWith('/_assets/')&&(!versioned||!asset||!assetType.test(asset[2]))){
      res.writeHead(404,{'Cache-Control':'no-store'}).end();return;
    }
    const directory=asset?path.join(releases,asset[1],'dist'):dist;
    const target=path.resolve(directory,'.'+(asset?asset[2]:landing?'/landing.html':app?'/index.html':pathname));
    if(!target.startsWith(directory+path.sep)){res.writeHead(403).end();return;}
    try{
      let data=await readFile(target);
      if(host==='app.lilaxy.com'||pathname.startsWith('/@'))res.setHeader('X-Robots-Tag','noindex, nofollow');
      if(pathname==='/register')data=Buffer.from(data.toString().replace('href="https://lilaxy.com/"','href="https://lilaxy.com/register"').replace('<title>Lilaxy — ваше пространство</title>','<title>Создать аккаунт — Lilaxy</title>'));
      const extension=path.extname(target);
      if(versioned&&extension==='.html'){
        data=Buffer.from(data.toString().replace(htmlAsset,(_match,attribute,file)=>attribute+'/_assets/'+release+file));
      }
      const cache=asset?'public, max-age=31536000, immutable':extension==='.html'?'no-store':'no-cache';
      const headers={'Content-Type':types[extension]||'application/octet-stream','Cache-Control':cache,'X-Content-Type-Options':'nosniff'};
      res.writeHead(200,{...headers,'Content-Length':data.length});
      res.end(req.method==='HEAD'?undefined:data);
    }catch{res.writeHead(404,{'Cache-Control':'no-store'}).end('Not found');}
  };
}

export const serveStatic=createStaticHandler(root);
