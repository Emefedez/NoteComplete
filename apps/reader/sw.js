const CACHE='noteful-reader-v12';
const base=()=>self.registration.scope;
const keyOf=(name,hash)=>new URL(`${name}?v=${hash}`,base()).href;
let manifest=null;
const readManifest=async()=>{
 const cache=await caches.open(CACHE);
 try{
  const r=await fetch(new URL('precache.json',base()),{cache:'no-cache'});
  if(!r.ok)throw Error(r.status);
  await cache.put(new URL('precache.json',base()),r.clone());
  return await r.json();
 }catch{const kept=await cache.match(new URL('precache.json',base()));return kept?kept.json():null;}
};
const current=()=>(manifest||=readManifest().catch(()=>null));
async function keep(cache,name,hash){
 const r=await fetch(new URL(name,base()),{cache:'no-cache'});
 if(r.ok)await cache.put(keyOf(name,hash),r.clone());
 return r;
}
async function prune(m){
 const cache=await caches.open(CACHE);
 for(const request of await cache.keys()){
  const url=new URL(request.url),name=url.href.slice(base().length).split('?')[0];
  if(name!=='precache.json'&&m.files[name]!==url.searchParams.get('v'))await cache.delete(request);
 }
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const m=await (manifest=readManifest());
 if(!m?.files)throw Error('No precache.json');
 const cache=await caches.open(CACHE);
 for(let i=0;i<m.shell.length;i+=6)await Promise.all(m.shell.slice(i,i+6).map(async name=>{
  if(!await cache.match(keyOf(name,m.files[name]))&&!(await keep(cache,name,m.files[name])).ok)throw Error(`Could not cache ${name}`);
 }));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('noteful-reader-')&&key!==CACHE)await caches.delete(key);
 const m=await current();
 if(m?.files)await prune(m);
})()));
const pageOf=name=>(!name||name.endsWith('/')||name==='join'||name==='tablet'?'index.html':name);
const serve=r=>new Response(r.body,{status:r.status,statusText:r.statusText,headers:r.headers});
const SHARED='notecomplete-shared';
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='POST'||request.url!==new URL('share-target',base()).href)return;
 event.respondWith((async()=>{
  try{
   const files=(await request.formData()).getAll('file').filter(f=>typeof f!=='string');
   await caches.delete(SHARED);
   const cache=await caches.open(SHARED);
   for(const [i,file] of files.entries())await cache.put(new URL(`shared/${i}`,base()),new Response(file,{headers:{'x-name':encodeURIComponent(file.name||'Shared file')}}));
  }catch{ }
  return Response.redirect(new URL('./?shared=1',base()).href,303);
 })());
});
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==location.origin||!url.href.startsWith(base())||url.pathname.includes('/samples/')||request.headers.has('range'))return;
 let name;
 try{name=decodeURIComponent(url.pathname.slice(new URL(base()).pathname.length));}catch{return;}
 if(name==='precache.json'||name.startsWith('pen-shortcut/'))return;
 if(request.mode==='navigate'){
  manifest=readManifest().catch(()=>null);
  return event.respondWith(fetch(request).then(r=>{
   const copy=r.clone();
   event.waitUntil(current().then(async m=>{
    const hash=m?.files?.[pageOf(name)];
    if(r.ok&&hash)await (await caches.open(CACHE)).put(keyOf(pageOf(name),hash),copy);
    if(m?.files)await prune(m);
   }));
   return r;
  }).catch(async()=>{
   const m=await current(),hash=m?.files?.[pageOf(name)];
   const kept=(hash&&await caches.match(keyOf(pageOf(name),hash)))||await caches.match(new URL(pageOf(name),base()).href,{ignoreSearch:true});
   return kept?serve(kept):new Response('Offline page unavailable',{status:503});
  }));
 }
 event.respondWith((async()=>{
  const m=await current(),hash=m?.files?.[name];
  const cache=await caches.open(CACHE);
  if(hash){
   const hit=await cache.match(keyOf(name,hash));
   if(hit)return serve(hit);
   try{return await keep(cache,name,hash);}catch{ }
  }else{
   try{return await fetch(request);}catch{ }
  }
  const kept=await cache.match(new URL(name,base()).href,{ignoreSearch:true});
  return kept?serve(kept):new Response('Offline asset unavailable',{status:503});
 })());
});
