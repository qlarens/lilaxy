import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import {serveStatic} from '../server/static.mjs';
import {tourView} from '../dist/auth-tour.js';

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
  }
});

test('production hosts separate the landing, username paths and video',async t=>{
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
    assert.match((await onHost(host,'/')).body.toString(),/<video[\s\S]+lilaxy-tour.webm/);
    assert.equal((await onHost(host,'/register?lang=uk')).headers.get('location'),'https://app.lilaxy.com/register?lang=uk');
  }
  const app=await onHost('app.lilaxy.com','/@studio');
  assert.equal(app.status,200);
  assert.match(app.headers.get('x-robots-tag'),/noindex/);
  assert.match(app.body.toString(),/<script type="module" src="\/app\.js(?:\?[^"]*)?"/);
  const video=await onHost('lilaxy.com','/media/lilaxy-tour.webm',{Range:'bytes=0-3'});
  assert.equal(video.status,206);
  assert.equal(video.headers.get('content-type'),'video/webm');
  assert.deepEqual([...video.body],[26,69,223,163]);
});
