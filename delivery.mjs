import {applyPatch,parsePatch,reversePatch} from 'diff'
import {closeSync,fstatSync,openSync,lstatSync,readFileSync,realpathSync,ftruncateSync,writeSync,fsyncSync} from 'node:fs'
import {resolve,relative,isAbsolute,sep} from 'node:path'
import {randomUUID} from 'node:crypto'

// Never infer ownership from git diff. Only reverse a completed, in-place file event
// with a unified patch matching the exact lines and bytes observed upon delivery.
function checked(root,path){
 const full=resolve(root,path),rel=relative(root,full)
 if(!rel||isAbsolute(rel)||rel.split(sep).some(p=>p==='..'||p.startsWith('.')||p.includes(':')||p==='node_modules')||
  !/\.(?:[cm]?[jt]sx?|css|html?|vue|svelte|rs|go|java|kt|c|cc|cpp|h|hpp|cs|py|rb|php|md|sql|swift|sh|ya?ml|toml|json)$/i.test(rel))throw Error('仅支持项目内的源码文件')
 if(lstatSync(full).isSymbolicLink()||realpathSync(full)!==full)throw Error('不支持链接或重定向路径')
 return full
}
function read(fd){
 const stat=fstatSync(fd)
 if(!stat.isFile()||stat.nlink!==1||stat.size>1048576)throw Error('仅支持 1 MB 内的独立文本文件')
 const bytes=readFileSync(fd)
 if(bytes.includes(0)||!Buffer.from(bytes.toString()).equals(bytes))throw Error('文件不是 UTF-8 文本')
 return bytes
}
function reverse(bytes,diff){
 const patches=parsePatch(diff),p=patches[0]
 if(patches.length!==1||!p?.hunks.length)throw Error('缺少独立的统一差异')
 const after=bytes.toString(),lines=after.split(/\r?\n/)
 for(const h of p.hunks){
  const expected=h.lines.filter(l=>l.startsWith('+')||l.startsWith(' ')).map(l=>l.slice(1).replace(/\r$/,''))
  if(!expected.length||!expected.every((line,i)=>lines[h.newStart-1+i]===line))throw Error('补丁位置不确定')
 }
 const before=applyPatch(after,reversePatch(p))
 if(typeof before!=='string'||before===after||applyPatch(before,p)!==after)throw Error('补丁无法无损逆转')
 return Buffer.from(before)
}
export function revisions(){
 const files=new Map()
 let used=0
 function discard(row){
  if(row.bytes){used-=row.bytes.length;delete row.bytes}
 }
 function record(t,change){
  if(process.env.SYA_PREVIEWS==='off'||typeof change.path!=='string'||typeof change.diff!=='string')return
  const same=[...files.values()].find(r=>r.id===t.id&&r.round===t.round&&r.path===change.path)
  if(same){discard(same);same.note='同轮多次修改此文件，请手动审阅';same.diff=(same.diff+'\n'+change.diff).slice(-32000);return}
  const key=randomUUID()
  const r={key,id:t.id,round:t.round,project:t.project.key,path:change.path.slice(0,600),diff:change.diff.slice(0,32000)}
  files.set(key,r)
  try{
   if(change.kind?.type!=='update'||change.kind.move_path||change.kind.movePath||r.path!==change.path||r.diff!==change.diff)
    throw Error('新增、删除、移动或不完整的差异仅供审阅')
   const fd=openSync(checked(t.project.cwd,r.path),'r')
   try{
    const bytes=read(fd)
    reverse(bytes,r.diff)
    r.bytes=bytes;used+=bytes.length
   }finally{closeSync(fd)}
  }catch(e){r.note=e.code?'文件不可读取':e.message}
  while(files.size>200||used>16777216){
   const first=files.values().next().value
   discard(first);files.delete(first.key)
  }
 }
 function list(id,round){
  return [...files.values()].filter(r=>r.id===id&&r.round===round).map(({bytes,...r})=>({...r,canUndo:!!bytes}))
 }
 function undo({id,round,key,project},root){
  const r=files.get(key)
  if(!r?.bytes||r.id!==id||r.round!==round||r.project!==project)throw Error('变更已过期或不属于本轮')
  const fd=openSync(checked(root,r.path),'r+')
  try{
   const current=read(fd)
   if(!current.equals(r.bytes))throw Error('交付后文件已被修改，已拒绝回滚')
   const before=reverse(current,r.diff)
   function replace(buf){
    let at=0
    while(at<buf.length){
     const n=writeSync(fd,buf,at,buf.length-at,at)
     if(!n)throw Error('写入失败')
     at+=n
    }
    ftruncateSync(fd,buf.length);fsyncSync(fd)
   }
   try{replace(before)}catch(e){replace(current);throw e}
   discard(r);r.note='已回滚';r.undone=true
  }finally{closeSync(fd)}
 }
 return {record,list,undo}
}
