// written by tools/build_sw.py: keeps the whole game on the device, so it plays with no internet
const VERSION='e338d1b49b5c';
const FILES=['./',
  'index.html',
  'manifest.webmanifest',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'assets/fonts/fredoka-hebrew.woff2',
  'assets/fonts/fredoka-latin.woff2',
  'assets/atlas/animals.webp',
  'assets/atlas/books.webp',
  'assets/atlas/castle.webp',
  'assets/atlas/city.webp',
  'assets/atlas/clothes.webp',
  'assets/atlas/decor.webp',
  'assets/atlas/dino.webp',
  'assets/atlas/dragon.webp',
  'assets/atlas/gadgets.webp',
  'assets/atlas/kitchen.webp',
  'assets/atlas/market.webp',
  'assets/atlas/music.webp',
  'assets/atlas/snacks.webp',
  'assets/atlas/space.webp',
  'assets/atlas/toys.webp',
  'assets/atlas/wizard.webp',
  'assets/rooms/alchemy.webp',
  'assets/rooms/bakery.webp',
  'assets/rooms/bath.webp',
  'assets/rooms/bedroom.webp',
  'assets/rooms/cave.webp',
  'assets/rooms/courtyard.webp',
  'assets/rooms/enchanted.webp',
  'assets/rooms/farm.webp',
  'assets/rooms/forest.webp',
  'assets/rooms/galaxy.webp',
  'assets/rooms/grocery.webp',
  'assets/rooms/hall.webp',
  'assets/rooms/jungle.webp',
  'assets/rooms/kids.webp',
  'assets/rooms/kitchen.webp',
  'assets/rooms/library.webp',
  'assets/rooms/living.webp',
  'assets/rooms/market.webp',
  'assets/rooms/moon.webp',
  'assets/rooms/museum.webp',
  'assets/rooms/observatory.webp',
  'assets/rooms/office.webp',
  'assets/rooms/park.webp',
  'assets/rooms/roost.webp',
  'assets/rooms/safari.webp',
  'assets/rooms/sea.webp',
  'assets/rooms/shop.webp',
  'assets/rooms/stage.webp',
  'assets/rooms/station.webp',
  'assets/rooms/street.webp',
  'assets/rooms/studio.webp',
  'assets/rooms/trainstation.webp',
  'assets/rooms/valley.webp',
  'assets/rooms/volcano.webp',
  'assets/sound/animals.mp3',
  'assets/sound/castle.mp3',
  'assets/sound/city.mp3',
  'assets/sound/dino.mp3',
  'assets/sound/dragon.mp3',
  'assets/sound/home.mp3',
  'assets/sound/market.mp3',
  'assets/sound/music.mp3',
  'assets/sound/space.mp3',
  'assets/sound/wizard.mp3'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const c=await caches.open(VERSION);
  // cache:'reload' skips the browser's own short-term copy, so a new version never stores yesterday's files
  await c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})));await self.skipWaiting();
  for(const w of await self.clients.matchAll({includeUncontrolled:true}))w.postMessage('offline-ready');
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k!==VERSION)await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith((async()=>{
    const c=await caches.open(VERSION);
    const hit=await c.match(e.request,{ignoreSearch:true})||(e.request.mode==='navigate'&&await c.match('./'));
    return hit||fetch(e.request);
  })());
});
