import {mkdir,readdir,readFile,writeFile,rename,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
const folder=kind=>join(homedir(),'.slave-your-agents',kind)
export async function advertise(kind,item){
 const dir=folder(kind)
 await mkdir(dir,{recursive:true,mode:0o700})
 const path=join(dir,process.pid+'.json')
 await writeFile(path+'.tmp',JSON.stringify(item),{mode:0o600,flag:'wx'})
 await rename(path+'.tmp',path)
 return ()=>rm(path,{force:true})
}
export async function localLinks(kind){
 const dir=folder(kind),rows=[]
 for(const entry of await readdir(dir,{withFileTypes:true}).catch(()=>[])){
  if(!entry.isFile()||!/^\d+\.json$/.test(entry.name))continue
  try{
   try{process.kill(Number(entry.name.split('.')[0]),0)}catch(e){
    if(e.code==='ESRCH')await rm(join(dir,entry.name),{force:true})
    continue
   }
   const item=JSON.parse(await readFile(join(dir,entry.name),'utf8'))
   if(/^[a-f0-9]{64}$/.test(item.token))rows.push(item)
  }catch{}
 }
 return rows
}
