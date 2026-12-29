import http from 'node:http'
import {resolve,relative,extname} from 'node:path'
import {realpathSync,statSync,createReadStream} from 'node:fs'
import {readFile,open} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'

const types={
 '.html':'text/html;charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
 '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif',
 '.ico':'image/x-icon','.svg':'image/svg+xml','.avif':'image/avif','.json':'application/json',
 '.glb':'model/gltf-binary','.gltf':'model/gltf+json','.bin':'application/octet-stream','.wasm':'application/wasm',
 '.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.otf':'font/otf','.wav':'audio/wav',
 '.ogg':'audio/ogg','.mp3':'audio/mpeg','.m4a':'audio/mp4','.mp4':'video/mp4','.webm':'video/webm'
}

// An opaque sandbox cannot use disk-backed DOM storage. Let games keep
// settings for this playthrough without exposing the office's data.
const bridge=`<script>
if(parent!==window){
 for(const key of ['localStorage','sessionStorage']){
  try{void window[key]}catch{
   const data=new Map()
   Object.defineProperty(window,key,{value:{
    get length(){return data.size},key:i=>Array.from(data.keys())[i]??null,
    getItem:k=>data.get(String(k))??null,setItem:(k,v)=>data.set(String(k),String(v)),
    removeItem:k=>data.delete(String(k)),clear:()=>data.clear()
   }})
  }
 }
 addEventListener('keydown',e=>{if(e.key==='Escape')parent.postMessage('exit-play','*')},true)
 addEventListener('error',e=>{
  if(e.target?.tagName==='SCRIPT'||e.message)parent.postMessage('play-error','*')
 },true)
}
</script>`

// A project gets its own loopback origin only once a static export exists.
// Never serve the workspace itself, follow links, or run a project's scripts on the host.
export function playWall(root,office){
 const mounts=['play','dist','build'].map(base=>({base,prefix:'/'+randomUUID()+'/'}))
 let cached
 async function title(entry){
  if(cached?.path===entry.path&&cached.stamp===entry.stamp)return cached.title
  const file=await open(entry.path,'r')
  try{
   const {buffer,bytesRead}=await file.read(Buffer.alloc(4096),0,4096,0)
   const title=buffer.toString('utf8',0,bytesRead).match(/<title[^>]*>([^<]{1,150})<\/title>/i)?.[1].trim().slice(0,48)
   cached={...entry,title}
   return title
  }finally{await file.close()}
 }
 function asset(base,name){
  if(!name||name.split('/').some(s=>!s||s.startsWith('.')||/[\\:]/.test(s)))return
  const type=types[extname(name).toLowerCase()]
  if(!type)return
  try{
   const path=resolve(root,base,name)
   if(relative(path,realpathSync(path)))return
   const stat=statSync(path)
   if(stat.isFile())return {path,type,stamp:stat.mtimeMs}
  }catch{}
 }
 function latest(){
  return mounts.map(({base,prefix})=>({base,prefix,entry:asset(base,'index.html')}))
   .filter(item=>item.entry).sort((a,b)=>b.entry.stamp-a.entry.stamp)[0]
 }
 let host,starting
 const srv=http.createServer((req,r)=>{
  const fail=()=>{r.writeHead(404);r.end()}
  if(req.headers.host!==host||!['GET','HEAD'].includes(req.method))return fail()
  const origin='http://'+host
  const selected=mounts.find(m=>req.url.startsWith(m.prefix))
  if(!selected)return fail()
  const {base,prefix}=selected
  let file
  try{file=asset(base,decodeURIComponent(req.url.split('?')[0].slice(prefix.length))||'index.html')}catch{}
  if(!file)return fail()
  r.writeHead(200,{'Content-Type':file.type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',
   'Access-Control-Allow-Origin':'null','Content-Security-Policy':"sandbox allow-scripts allow-pointer-lock; default-src 'none'; script-src "+origin+" 'unsafe-inline' 'wasm-unsafe-eval'; style-src "+origin+" 'unsafe-inline'; img-src "+origin+" data: blob:; connect-src "+origin+"; font-src "+origin+" data:; media-src "+origin+" data: blob:; frame-ancestors "+office})
  if(req.method==='HEAD')return r.end()
  // Keep absolute web paths from Vite and similar bundlers inside this
  // capability. Opaque sandboxed frames cannot send a same-origin referrer.
  if(file.type.startsWith('text/')){
   return readFile(file.path,'utf8').then(source=>{
    const local=source.replace(/(\b(?:src|href|poster)\s*=\s*["']|\burl\(\s*["']?|["'\x60](?=\/(?:assets|static)\/))\/(?!\/)/gi,'$1'+prefix)
    r.end(file.type.startsWith('text/html')?local.replace(/<script\b/i,m=>bridge+m):local)
   }).catch(()=>r.destroy())
  }
  createReadStream(file.path).on('error',()=>r.destroy()).pipe(r)
 })
 return async (cover=false)=>{
  const current=latest()
  if(!current)return cover?undefined:{}
  const {base,entry,prefix}=current
  if(cover)return asset(base,'cover.png')
  if(!starting)starting=new Promise((resolve,reject)=>{
   const failed=err=>{starting=null;reject(err)}
   srv.once('error',failed)
   srv.listen(0,'127.0.0.1',()=>{
    srv.off('error',failed)
    host='127.0.0.1:'+srv.address().port
    srv.unref()
    resolve()
   })
  })
  await starting
  return {url:'http://'+host+prefix,title:await title(entry).catch(()=>undefined),entry:base+'/index.html',stamp:entry.stamp,cover:asset(base,'cover.png')?.stamp}
 }
}
