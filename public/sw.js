self.addEventListener('install',event=>{self.skipWaiting()})
self.addEventListener('activate',event=>{event.waitUntil(self.clients.claim())})
self.addEventListener('push',event=>{
 let data={title:'ask kokusu 💜',body:'Ortak dünyanızda yeni bir bildirim var.',url:'/'}
 try {data={...data,...event.data?.json()}} catch {}
 event.waitUntil(self.registration.showNotification(data.title,{body:data.body,icon:'/icon-192.png',badge:'/icon-192.png',tag:data.tag||'ask-kokusu',data:{url:'/'}}))
})
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
  for(const client of list){if(new URL(client.url).origin===self.location.origin)return client.focus()}
  return self.clients.openWindow('/')
 }))
})
// Network-only for private data and current assets. An offline visit never reveals a previous session.
self.addEventListener('fetch',event=>{
 if(event.request.mode==='navigate')event.respondWith(fetch(event.request).catch(()=>new Response('<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font:18px system-ui;background:#f7f0ff;color:#7546a6;padding:32px"><h1>ask kokusu 💜</h1><p>Ortak dünyanız için internet bağlantısı gerekiyor.</p><button onclick="location.reload()">Yeniden dene</button></body></html>',{headers:{'Content-Type':'text/html;charset=utf-8'}})))
})
