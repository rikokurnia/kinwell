"use client"
import {useEffect,useState,useSyncExternalStore} from 'react'
import {Bell,CalendarDays,ChevronDown,ChevronLeft,ChevronRight,LayoutGrid,MessageCircle,MessageSquare,Users} from 'lucide-react'
import {motion} from 'motion/react'
import type {AgentId} from '@/contracts'
import {agents,companions,when} from '@/lib/api-client/models'
import {useCare} from '@/hooks/use-care'
import {Brand,Cat,Heading,Modal} from '@/components/companions'
import {Button} from '@/components/ui/button'
import {Milo} from '@/components/milo'
import {Luna} from '@/components/luna'
import {Nori} from '@/components/nori'
import {Metrics} from '@/components/metrics'
import {Inbox,Messages} from '@/components/messages'
import {Account,CareSettings} from '@/components/account'
import {useRouter} from 'next/navigation'

const cards={milo:Milo,luna:Luna,nori:Nori}
const query='(min-width: 1050px)'
function subscribe(callback:()=>void){
 const media=matchMedia(query);media.addEventListener('change',callback);return ()=>media.removeEventListener('change',callback)
}
export default function Dashboard(){
 const {care}=useCare()
 const router=useRouter()
 const desktop=useSyncExternalStore(subscribe,()=>matchMedia(query).matches,()=>false)
 const [detail,focus]=useState<AgentId>()
 const [tab,setTab]=useState<'overview'|'messages'>('overview')
 const [chat,select]=useState<AgentId>('nori')
 const [panel,show]=useState(true)
 const [thread,enter]=useState(false)
 const [voice,talk]=useState(false)
 const [dayOpen,agenda]=useState(false)
 const date=new Date()
 const greeting=date.getHours()<12?'Good morning':date.getHours()<17?'Good afternoon':'Good evening'
 const next=care.visits[0],task=care.tasks.find(t=>!t.completed)
 const subtitles={milo:next?'Next visit '+when(next.scheduledAt).replace('Tomorrow','tomorrow'):'Plan your next visit',luna:care.sessions.length?care.sessions.length+' saved visit'+(care.sessions.length>1?'s':''):'Start a consultation',nori:task?task.title+' at '+task.scheduledLabel:'View today’s routine'}
 useEffect(()=>{if(!care.person.onboardingCompleted&&!care.demo)router.replace('/onboarding')},[care,router])
 function go(id?:AgentId){focus(id);setTab('overview');agenda(false);if(id)select(id);window.scrollTo(0,0)}
 function message(id:AgentId,voice=false){select(id);talk(voice);enter(true);show(true);setTab('messages');window.scrollTo(0,0)}
 const profile=<Account/>
 const timeline=<Modal open={dayOpen} onOpenChange={agenda} title="Your day"><div className="stack">{care.tasks.map(t=><button key={t.id} className="row spread list-item" onClick={()=>go('nori')}><b>{t.scheduledLabel}</b>{t.title}{t.completed?'✓':'○'}</button>)}{!care.tasks.length&&<p>No tasks today.</p>}<Button variant="soft" onClick={()=>go('milo')}><CalendarDays/>Visit calendar</Button></div></Modal>
 const home=desktop||tab==='overview'
 const viewingChat=desktop?panel:!home&&thread
 return <div className={'dashboard '+(panel?'':'closed')+' '+(detail&&home?'detail '+detail:'')}>
 {desktop&&<header className="topbar panel row"><button aria-label="Kinavi overview" onClick={()=>go()}><Brand/></button><i/>{profile}
 <span className="ml-auto">{date.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})}</span>
 <i/><Button size="icon" variant="ghost" aria-label="Reminders" className="bell" onClick={()=>agenda(true)}><Bell/>{task&&<span/>}</Button><CareSettings/>
 <i/><Button asChild variant="soft" size="sm"><a href="/family"><Users/>Family mode</a></Button>
 {!panel&&<Button size="sm" onClick={()=>message(chat)}><MessageCircle/>Messages</Button>}</header>}
 <div className="workspace">
 {home?<main>
 {!detail?<>{!desktop&&<header className="phone-head row spread"><Brand/><div className="row phone-settings"><Button size="icon" variant="ghost" aria-label="Reminders" onClick={()=>agenda(true)}><Bell/></Button><CareSettings/>{profile}</div></header>}
 <div className="title row"><h1>{greeting}, {care.person.preferredName}!</h1>
 {desktop?<Button variant="soft" size="sm" onClick={()=>agenda(true)}><CalendarDays/>Today<ChevronDown/></Button>:<Button size="icon" variant="ghost" aria-label="Visit calendar" onClick={()=>go('milo')}><CalendarDays/></Button>}</div>
 <Metrics open={()=>go('nori')}/>
 <h2 className="team-title">Your care team</h2>
 <div className="team">{agents.map((id,i)=>{
 const Card=cards[id]
 return desktop?<motion.section initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{delay:.15+i*.085,duration:.45}} key={id} className={'agent panel '+id}>
 <Heading id={id} open={()=>go(id)}/><Card open={()=>go(id)}/></motion.section>:<button className={"team-row row panel "+id} key={id} onClick={()=>go(id)}><Cat id={id} size={80}/><div><h3>{companions[id].name}</h3>{subtitles[id]}</div><ChevronRight className="ml-auto"/></button>
 })}</div></>:<motion.div key={detail} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} className="focus-wrap">
 <div className="row spread back"><button className="row" onClick={()=>go()}><ChevronLeft/>Overview</button><Button size="icon" variant="ghost" aria-label={'Chat with '+companions[detail].name} onClick={()=>message(detail)}><MessageSquare/></Button></div>
 <Heading id={detail}/><div className="focus-grid">{detail==='milo'?<Milo full open={()=>agenda(true)}/>:detail==='luna'?<Luna full open={()=>go()}/>:<Nori full open={()=>go()}/>}</div></motion.div>}
 </main>:!thread&&<Inbox profile={profile} open={message}/>}
 {viewingChat&&<Messages key={chat} id={chat} choose={message} voice={voice} close={()=>{show(false);enter(false)}}/>}
 </div>
 {!desktop&&<nav className="tabs panel"><button aria-pressed={!home} onClick={()=>{setTab('messages');enter(false);window.scrollTo(0,0)}}><MessageSquare/>Messages</button><button aria-pressed={home} onClick={()=>go()}><LayoutGrid/>Overview</button></nav>}
 {timeline}</div>
}
