import {motion} from 'motion/react'
import {Check,ChevronRight} from 'lucide-react'
import {companions,count} from '@/lib/api-client/models'
import type {AgentId} from '@/contracts'
import {useCare} from '@/hooks/use-care'
import {Dialog,DialogContent,DialogTrigger} from './ui/dialog'

export function Cat({id,size=112,state='idle',animated=true}:{id:AgentId|'trio';size?:number;state?:string;animated?:boolean}){
 const still='/assets/avatars/'+id+'.webp'
 if(!animated)return <span className={'cat '+state} style={{width:size}}><img alt="" width={size} height={size} decoding="async" loading="lazy" src={still}/></span>
 return <picture data-companion={id} className={'cat '+state} style={{width:size}}>
 <source media="(prefers-reduced-motion:reduce)" srcSet={still}/>
 <img alt="" width={size} height={size} decoding="async" src={'/assets/'+id+(id==='trio'?'':'-small')+'.webp'}/>
 </picture>
}
export function IconArt({id,size=48}:{id:string;size?:number}){return <img className="art" width={size} height={size} decoding="async" loading="lazy" style={{width:size}} src={'/assets/icons/'+id+'.webp'} alt=""/>}
export function Effect({name}:{name:'listening'|'thinking'|'saved'}){return <picture><source media="(prefers-reduced-motion: reduce)" srcSet={'/assets/fx/'+name+'.png'}/><img src={'/assets/fx/'+name+'.webp'} width={56} decoding="async" alt=""/></picture>}
export function Brand(){return <img className="kinavi-logo" alt="Kinavi" src="/assets/kinavi.webp" width="110" height="48"/>}
export function Heading({id,open}:{id:AgentId;open?:()=>void}){
 const c=companions[id]
 const content=<><Cat id={id} size={154}/><div><h2>{c.name}</h2><p>{c.role}</p></div></>
 return open?<button className="companion-heading row" onClick={open}>{content}<ChevronRight className="ml-auto"/></button>:<div className="companion-heading row">{content}</div>
}
type Item={id:string;title:string;completed:boolean;scheduledLabel?:string}
export function Tasks({title,items,toggle,editor,mode='linear'}:{title:string;items:Item[];toggle:(t:Item)=>void;editor?:(id:string)=>React.ReactNode;mode?:'linear'|'ring'|'steps'}){
 const {busy}=useCare()
 const done=count(items)
 const pct=(100*done/(items.length||1))+'%'
 return <div className={'tasks mode-'+mode}><div className="row spread"><h3>{title}</h3>
 {mode==='steps'?<IconArt id="capsule" size={66}/>:<div className="row progress"><span style={mode==='ring'?{background:'conic-gradient(#ff922a calc('+pct+' * var(--completion)),#f1ede9 0)'}:{}}>{mode==='linear'&&<motion.i initial={{width:0}} animate={{width:pct}} transition={{duration:1,delay:.32}}/>}</span>{done}/{items.length}</div>}</div>
 {mode==='steps'&&<div className="row progress">{items.map(t=><span key={t.id} className={t.completed?'filled':''}/>)}{done}/{items.length}</div>}
 <div className="checks">{items.map(t=>{const checkbox=<label key={t.id} className="row"><input type="checkbox" checked={t.completed} disabled={busy} onChange={()=>toggle(t)}/><span className="box">{t.completed&&<Check/>}</span><span className="grow">{t.title}</span>{t.scheduledLabel&&<span>{t.scheduledLabel}</span>}</label>
 return editor?<div className="task-row" key={t.id}>{checkbox}{editor(t.id)}</div>:checkbox
 })}</div>
 {!items.length&&<p>No tasks yet.</p>}</div>
}
export function Modal({title,trigger,children,open,onOpenChange}:{title:string;trigger?:React.ReactNode;children:React.ReactNode;open?:boolean;onOpenChange?:(open:boolean)=>void}){
 return <Dialog open={open} onOpenChange={onOpenChange}>{trigger&&<DialogTrigger asChild>{trigger}</DialogTrigger>}<DialogContent title={title}>{children}</DialogContent></Dialog>
}
