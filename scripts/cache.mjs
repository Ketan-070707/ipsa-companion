import fs from 'node:fs'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
for (const n of [180, 192, 512])
  await sharp('public/mark.svg', { density: 1024 })
    .resize(n, n)
    .png()
    .toFile('dist/' + (n === 180 ? 'apple' : 'app-' + n) + '.png')
const files = fs
  .readdirSync('dist', { recursive: true })
  .map((s) => s.replaceAll('\\', '/'))
  .filter((s) => fs.statSync('dist/' + s).isFile() && s !== 'sw.js')
const hash = createHash('sha256')
files.forEach((f) => hash.update(f).update(fs.readFileSync('dist/' + f)))
const cache = 'companion-' + hash.digest('hex').slice(0, 20)
fs.writeFileSync(
  'dist/sw.js',
  `
const files=${JSON.stringify(files.map((f) => '/' + f))},name=${JSON.stringify(cache)}
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files.map(f=>new Request(f,{cache:'reload'}))))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('companion-')&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url), path=u.pathname==='/'?'/index.html':u.pathname
 if(e.request.method==='GET'&&u.origin===self.location.origin&&files.includes(path)&&!u.search)
 e.respondWith(caches.open(name).then(c=>c.match(path)).then(hit=>hit||fetch(e.request)))
})
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.openWindow('/#notifications'))})
`,
)
