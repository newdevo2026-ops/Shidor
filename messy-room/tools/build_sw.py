"""Writes sw.js: the list of every file the game needs, so an installed copy works with no internet.
Run from messy-room/ after any change to the game or its pictures (after tools/build_atlas.py)."""
import hashlib,os
files=['index.html','manifest.webmanifest']
for d in ['icons','assets/fonts','assets/atlas','assets/rooms','assets/sound']:
    files+=[f'{d}/{n}' for n in sorted(os.listdir(d)) if not n.startswith('.') and not n.endswith('.txt')]
h=hashlib.sha256();h.update(open(__file__,'rb').read())  # a change to this script is a new version too
for f in files:h.update(f.encode());h.update(open(f,'rb').read())
ver=h.hexdigest()[:12]
lst=',\n  '.join(f"'{f}'" for f in files)
open('sw.js','w').write(f"""// written by tools/build_sw.py: keeps the whole game on the device, so it plays with no internet
const VERSION='{ver}';
const FILES=['./',
  {lst}];
self.addEventListener('install',e=>e.waitUntil((async()=>{{
  const c=await caches.open(VERSION);
  // cache:'reload' skips the browser's own short-term copy, so a new version never stores yesterday's files
  await c.addAll(FILES.map(f=>new Request(f,{{cache:'reload'}})));await self.skipWaiting();
  for(const w of await self.clients.matchAll({{includeUncontrolled:true}}))w.postMessage('offline-ready');
}})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{{
  for(const k of await caches.keys())if(k!==VERSION)await caches.delete(k);
  await self.clients.claim();
}})()));
self.addEventListener('fetch',e=>{{
  if(e.request.method!=='GET')return;
  e.respondWith((async()=>{{
    const c=await caches.open(VERSION);
    const hit=await c.match(e.request,{{ignoreSearch:true}})||(e.request.mode==='navigate'&&await c.match('./'));
    return hit||fetch(e.request);
  }})());
}});
""")
print(len(files),'files, version',ver)
