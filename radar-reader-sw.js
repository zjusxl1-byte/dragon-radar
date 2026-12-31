/* Cache one byte-verified, public reader shell. Only the two entry navigations
   are intercepted. Dates, profiles, data, external requests and APIs pass through. */
'use strict';
const ROOT=new URL(self.registration.scope), PAGE=new URL('index.html',ROOT).href;
const SHA='68b640861e31a48cb55b0b2eca28475f2f9f224dbb63810dc6d54ceeaf1fd622';
const SHELL=new URL('assets/radar-shell.html?rev='+SHA,ROOT).href;
const PREFIX='dragon-radar:mobile:shell:', STORE=PREFIX+SHA;
const TEMP='dragon-radar:prefetch:', PREFETCH=TEMP+SHA;
const TTL=86400000, WAIT=160;

async function digest(bytes){
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}
function html(r){
  return r && r.status===200 && !r.redirected && /^text\/html(?:\s*;|$)/i.test(r.headers.get('content-type')||'');
}
async function exact(r){
  // A synthetic response from the verified entry prefetch need not carry a MIME type.
  if(!r || r.status!==200 || r.redirected)return null;
  const bytes=await r.arrayBuffer();
  return await digest(bytes)===SHA ? bytes : null;
}
function page(bytes,saved){
  return new Response(bytes,{headers:{
    'content-type':'text/html; charset=utf-8','x-content-type-options':'nosniff',
    'x-radar-saved':String(saved),'cache-control':'no-store'
  }});
}
async function store(bytes){
  const saved=Date.now();
  await (await caches.open(STORE)).put(PAGE,page(bytes,saved));
  return page(bytes,saved);
}
async function takePrefetch(){
  if(!await caches.has(PREFETCH))return null;
  try{
    return await exact(await (await caches.open(PREFETCH)).match(SHELL));
  }finally{
    await caches.delete(PREFETCH);
  }
}
async function download(url,cache){
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),8000);
  try{
    const r=await fetch(url,{mode:'same-origin',credentials:'omit',redirect:'error',cache,signal:ctl.signal});
    return html(r) ? await exact(r) : null;
  }catch{return null;}
  finally{clearTimeout(timer);}
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
  // A direct full-page host can satisfy this from the HTTP cache. Never install
  // a bootstrap or an older HTTP cache hit as the new reader.
  const bytes=await takePrefetch().catch(()=>null)
    || await download(ROOT.href,'only-if-cached') || await download(PAGE,'only-if-cached')
    || await download(SHELL,'no-cache') || await download(ROOT.href,'reload');
  if(!bytes)throw Error('unverified reader shell');
  await store(bytes);
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const name of await caches.keys()){
    if((name.startsWith(PREFIX)&&name!==STORE)||name.startsWith(TEMP))await caches.delete(name);
  }
  await self.clients.claim();
})()));

async function cached(){
  const r=await caches.match(PAGE,{cacheName:STORE});
  if(r){
    const saved=Number(r.headers.get('x-radar-saved')),age=Date.now()-saved;
    if(age>=0 && age<TTL){
      const bytes=await exact(r);
      if(bytes)return page(bytes,saved);
    }
    await caches.delete(STORE);
  }
  // After a browser eviction or expiry, the last bootstrap may already have
  // fetched a valid shell even if the worker script itself did not change.
  const bytes=await takePrefetch();
  return bytes ? store(bytes) : null;
}

async function probe(req,ctl,local){
  const r=await fetch(req,{signal:ctl.signal,cache:'no-cache',redirect:'error'});
  if(!html(r))return null;
  const bytes=await r.clone().arrayBuffer(); // Bound stalls *after* the headers too.
  const start=new TextDecoder().decode(bytes.slice(0,8192));
  const entry=start.match(/<meta\s+name=["']radar-shell["']\s+content=["']([a-f0-9]{64})["']\s*\/?\s*>/i);
  if(entry)return entry[1]===SHA ? local : r;
  if(await digest(bytes)===SHA)return local;
  // A newer directly served full page may run online. Its own new worker
  // must verify it before any bytes can enter persistent storage.
  return /\bradarMobileRelease\s*=/.test(start) && start.includes('radar-reader-sw.js') ? r : null;
}
async function navigate(req){
  const local=await cached().catch(()=>null);
  if(!local){
    const r=await fetch(req);
    if(html(r)){
      const bytes=await exact(r.clone()).catch(()=>null);
      if(bytes)await store(bytes).catch(()=>{});
    }
    return r;
  }
  const ctl=new AbortController();
  let timer;
  try{
    const remote=probe(req,ctl,local).catch(()=>null);
    const deadline=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),WAIT);});
    const ready=await Promise.race([remote,deadline]);
    if(ready)return ready;
    ctl.abort();
    return local;
  }finally{clearTimeout(timer);}
}
self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||req.mode!=='navigate')return;
  const url=new URL(req.url);
  url.hash='';
  if(url.href!==ROOT.href && url.href!==PAGE)return;
  if(req.cache==='reload'||req.cache==='no-store')return;
  e.respondWith(navigate(req));
});
