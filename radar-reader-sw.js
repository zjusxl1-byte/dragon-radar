/* The sole cacheable object is the exact public application HTML from this build.
   Nothing from /data, queries, company records, or the API is intercepted. */
'use strict';
const ROOT=new URL(self.registration.scope), PAGE=new URL('index.html',ROOT).href;
const SHA='d525718836ad58bdb946220f44aa2ae68e66c5327d6f307601ccd3f849d6c84a';
const PREFIX='dragon-radar:mobile:shell:';
const STORE=PREFIX+SHA;
const TTL=86400000;
async function exact(r){
 if(!r||r.status!==200||!r.headers.get('content-type')?.includes('text/html'))return null;
 const bytes=await r.arrayBuffer();
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 if(Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')!==SHA)return null;
 return bytes;
}
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const r=await fetch(ROOT.href,{mode:'same-origin',redirect:'error',cache:'force-cache',credentials:'omit'});
 const bytes=await exact(r);
 if(!bytes)throw Error('unverified build');
 const headers=new Headers(r.headers);
 for(const k of ['content-length','content-encoding','transfer-encoding','vary','set-cookie'])headers.delete(k);
 headers.set('x-radar-saved',String(Date.now()));
 const cache=await caches.open(STORE);
 await cache.put(PAGE,new Response(bytes,{headers}));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==STORE)await caches.delete(key);
 await self.clients.claim();
})()));
async function cached(){
 const cache=await caches.open(STORE);
 const r=await cache.match(PAGE);
 if(!r)return null;
 const age=Date.now()-Number(r.headers.get('x-radar-saved'));
 if(!(age>=0&&age<TTL))return null;
 const b=await exact(r);
 if(!b)return null;
 return new Response(b,{headers:r.headers});
}
self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET'||req.mode!=='navigate'||(req.url!==ROOT.href&&req.url!==PAGE))return;
 if(req.cache==='reload'||req.cache==='no-store')return;
 e.respondWith((async()=>{
   const c=await cached().catch(()=>null);
   if(!c){
     const r=await fetch(req);
     if(r.ok&&!r.redirected){
       const copy=r.clone();
       const bytes=await exact(copy).catch(()=>null);
       if(bytes){
         const headers=new Headers(r.headers);
         for(const h of ['content-length','content-encoding','transfer-encoding','vary','set-cookie'])headers.delete(h);
         headers.set('x-radar-saved',String(Date.now()));
         await caches.open(STORE).then(c=>c.put(PAGE,new Response(bytes,{headers}))).catch(()=>{});
       }
     }
     return r;
   }
   // Every navigation checks for a newer head. A stalled body can't block the reader.
   const ctl=new AbortController();
   let timer;
   try{
     const remote=fetch(req,{signal:ctl.signal,cache:'no-cache'}).then(async r=>{
       if(!r.ok||r.redirected||!r.headers.get('content-type')?.includes('text/html'))return r;
       await r.clone().arrayBuffer();
       return r;
     });
     const cutoff=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),450)});
     const ready=await Promise.race([remote,cutoff]);
     if(ready&&ready.status<500)return ready;
     ctl.abort();
   }catch{}
   finally{clearTimeout(timer)}
   return c;
 })());
});
