import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import {serveStatic} from '../server/static.mjs';
import {tourView} from '../dist/auth-tour.js';
import {createHash} from 'node:crypto';
import {createHomeRedirect} from '../server/sessions.mjs';

test('sitemap URLs and robots are public, have correct media types and canonical pages',async t=>{
  const server=createServer((req,res)=>serveStatic(req,res,new URL(req.url,'http://localhost').pathname));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const robots=await fetch(base+'/robots.txt');assert.equal(robots.status,200);assert.match(robots.headers.get('content-type'),/^text\/plain/);
  assert.match(await robots.text(),/Disallow: \/api\/[\s\S]+Sitemap: https:\/\/lilaxy.com\/sitemap.xml/);
  const sitemap=await fetch(base+'/sitemap.xml');assert.equal(sitemap.status,200);assert.match(sitemap.headers.get('content-type'),/^application\/xml/);
  const xml=await sitemap.text();assert.match(xml,/xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9"/);
  const urls=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(match=>match[1]);assert.deepEqual(urls,['https://lilaxy.com/']);
  for(const url of urls){
    const pathname=new URL(url).pathname,response=await fetch(base+pathname,{headers:{Host:'lilaxy.com'}});assert.equal(response.status,200);
    assert.match(response.headers.get('content-type'),/^text\/html/);assert.ok((await response.text()).includes('rel="canonical" href="'+url+'"'));
    const head=await fetch(base+pathname,{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
  }
  assert.equal((await fetch(base+'/does-not-exist')).status,404);
  assert.equal((await fetch(base+'/robots.txt',{method:'POST'})).status,405);
});

test('registration tour exposes all product areas in each interface language',()=>{
  for(const lang of ['ru','uk','en']){
    const html=tourView(lang);assert.equal((html.match(/data-tour-tab=/g)||[]).length,3);
    assert.ok(html.includes('aria-live="polite"'));assert.ok(html.includes('aria-pressed="true"'));assert.ok(html.includes('RU · UA · EN'));
    const walkthrough=tourView(lang,{compact:true});
    assert.equal((walkthrough.match(/data-tour-tab=/g)||[]).length,3);
    assert.match(walkthrough,/data-tour-hint aria-live="polite"/);
    assert.match(walkthrough,/data-tour-next/);
  }
});

test('production hosts separate the interactive landing and username paths',async t=>{
  const server=createServer((req,res)=>serveStatic(req,res,new URL(req.url,'http://localhost').pathname));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const onHost=(host,path,headers={})=>new Promise((resolve,reject)=>{
    request(base+path,{headers:{Host:host,...headers}},response=>{
      const chunks=[];
      response.on('data',chunk=>chunks.push(chunk));
      response.on('end',()=>resolve({status:response.statusCode,headers:new Headers(response.headers),body:Buffer.concat(chunks)}));
    }).on('error',reject).end();
  });
  for(const host of ['lilaxy.com','www.lilaxy.com']){
    const landing=(await onHost(host,'/')).body.toString();
    assert.match(landing,/<section id="demo"[\s\S]+data-preview-surface/);
    assert.doesNotMatch(landing,/<video\b/);
    assert.equal((await onHost(host,'/register?lang=uk')).headers.get('location'),'https://app.lilaxy.com/register?lang=uk');
  }
  const app=await onHost('app.lilaxy.com','/@studio');
  assert.equal(app.status,200);
  assert.match(app.headers.get('x-robots-tag'),/noindex/);
  assert.match(app.body.toString(),/<script type="module" src="\/app\.js(?:\?[^"]*)?"/);
  for(const html of [app.body.toString(),(await onHost('lilaxy.com','/')).body.toString()]){
    assert.equal(html.match(/<link rel="icon"/g)?.length,1);
    assert.match(html,/<link rel="icon" type="image\/svg\+xml" sizes="any" href="\/logo\.svg"/);
    assert.ok(html.includes('<link rel="apple-touch-icon" href="/apple-touch-icon.png"'));
  }
  for(const [name,type] of [['logo.svg','image/svg+xml'],['apple-touch-icon.png','image/png']]){
    const icon=await onHost('lilaxy.com','/'+name);
    assert.equal(icon.status,200);assert.equal(icon.headers.get('content-type'),type);
  }
  assert.equal((await onHost('lilaxy.com','/media/lilaxy-tour.webm')).status,404);
});

test('signed-in visitors go straight to their account while guests see the home page',async t=>{
  const id='bf56c552-d8ef-4bec-b5ea-188232feef26',token='a'.repeat(64),expired='b'.repeat(64);
  let user={id,username:'my_workspace'},lookups=0,unavailable=false;
  const db={async session(hash){
    lookups++;
    if(unavailable)throw Error('Offline');
    return hash===createHash('sha256').update(token).digest('hex')?user:null;
  }};
  const redirect=createHomeRedirect({db,secure:true,cookieDomain:'lilaxy.com'});
  const server=createServer(async(req,res)=>{
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(await redirect(req,res,pathname))return;
    await serveStatic(req,res,pathname);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const get=(host,cookie='',path='/',method='GET')=>new Promise((resolve,reject)=>{
    request(base+path,{method,headers:{Host:host,Cookie:cookie}},response=>{
      const chunks=[];
      response.on('data',chunk=>chunks.push(chunk));
      response.on('end',()=>resolve({status:response.statusCode,headers:response.headers,body:Buffer.concat(chunks).toString()}));
    }).on('error',reject).end();
  });
  const primary='__Secure-lilaxy_session='+token;
  const account='__Secure-lilaxy_session_'+id+'='+token;
  for(const host of ['lilaxy.com','www.lilaxy.com']){
    const guest=await get(host);
    assert.equal(guest.status,200);
    assert.match(guest.body,/id="landing-title"/);
    assert.equal(guest.headers['cache-control'],'no-store');
    assert.equal(guest.headers.vary,'Cookie');
    for(const cookie of [primary,account,'__Secure-lilaxy_session='+expired+'; '+account]){
      const signedIn=await get(host,cookie,'/?lang=uk');
      assert.equal(signedIn.status,302);
      assert.equal(signedIn.headers.location,'https://app.lilaxy.com/@my_workspace?lang=uk');
      assert.equal(signedIn.headers['cache-control'],'no-store');
    }
    assert.equal((await get(host,'__Secure-lilaxy_session='+expired)).status,200);
    const head=await get(host,primary,'/','HEAD');
    assert.equal(head.status,302);
    assert.equal(head.body,'');
  }
  user={id,username:null};
  assert.equal((await get('lilaxy.com',primary)).headers.location,'https://app.lilaxy.com/@user-'+id);
  const before=lookups;
  assert.equal((await get('app.lilaxy.com',primary)).status,200);
  assert.equal((await get('lilaxy.com',primary,'/logo.svg')).status,200);
  assert.equal((await get('localhost',primary)).status,200);
  assert.equal((await get('lilaxy.com.evil.test',primary)).status,200);
  assert.equal((await get('lilaxy.com','__Secure-lilaxy_session=fake')).status,200);
  assert.equal(lookups,before);
  unavailable=true;
  assert.equal((await get('lilaxy.com',primary)).status,200);
});
