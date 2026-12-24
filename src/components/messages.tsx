import {useState,useRef,useEffect} from 'react'
import {ChevronLeft,Mic,Send,X,Volume2} from 'lucide-react'
import {motion} from 'motion/react'
import type {AgentId} from '@/contracts'
import {agents,companions,time,type Chat} from '@/lib/api-client/models'
import {synthesizeVoice} from '@/lib/api-client/client'
import {sampleReply} from '@/lib/api-client/sample'
import {useCare} from '@/hooks/use-care'
import {useDictation} from '@/hooks/use-voice'
import {Login} from './account'
import {Brand,Cat,Effect,Modal} from './companions'
import {Bars} from './metrics'
import {Button} from './ui/button'

function replyText(content:string){
 return content.split(/(\*\*[^*\n]+\*\*)/g).map((text,i)=>
  i%2 ? <strong key={i}>{text.slice(2,-2)}</strong> : text
 )
}

export function Inbox({open,profile}:{open:(id:AgentId,voice?:boolean)=>void;profile:React.ReactNode}){
 const {care}=useCare()
 const h=new Date().getHours()
 return <div className="inbox"><header className="row spread"><Brand/>{profile}</header>
 <h1>Good {h<12?'morning':h<17?'afternoon':'evening'},<br/>{care.person.preferredName}!</h1>
 <h3>Your AI companions</h3>
 {agents.map((id,i)=>{
 const c=companions[id],msg=care.threads[id].at(-1)
 return <button className="thread row" key={id} onClick={()=>open(id)}><Cat id={id} size={108}/><div className="min-w-0 grow"><span className="row spread"><strong>{c.name}</strong>{msg?.createdAt?time(msg.createdAt):care.demo?['9:30','9:15','8:00'][i]:''}</span><b className="badge">{c.badge}</b><p className="truncate">{msg?.content||'Start a conversation'}</p></div></button>
 })}
 <Button variant="soft" onClick={()=>open('nori',true)}><Mic/>Talk to Kinavi</Button></div>
}
type Props={id:AgentId;choose:(id:AgentId)=>void;close:()=>void;voice?:boolean}
export function Messages({id,choose,close,voice}:Props){
 const {care,change,busy,notify}=useCare()
 const [draft,set]=useState('')
 const [spoken,speak]=useState(false)
 const [pending,send]=useState('')
 const [thinking,think]=useState(false)
 const end=useRef<HTMLDivElement>(null)
 const input=useRef<HTMLInputElement>(null)
 const rec=useDictation(text=>{set(text);speak(true);input.current?.focus()})
 const auto=useRef(false)
 useEffect(()=>{if(voice&&!auto.current){auto.current=true;rec.toggle()}},[voice,rec])
 const thread=care.threads[id],name=companions[id].name
 useEffect(()=>{const pane=end.current;if(pane)pane.scrollTop=pane.scrollHeight},[thread,pending,thinking,rec.listening])
 const sleep=care.charts.sleep.points.slice(-7)
 const player=useRef<HTMLAudioElement|null>(null)
 const audioUrl=useRef<string|null>(null)
 function stopSpeech(){
  player.current?.pause();player.current=null
  if(audioUrl.current){URL.revokeObjectURL(audioUrl.current);audioUrl.current=null}
  window.speechSynthesis?.cancel()
 }
 async function read(text:string){
  text=text.replaceAll("**","")
  stopSpeech()
  if(!care.demo){
   const url=await synthesizeVoice(text,id,care.person.healthPreferences.voiceSpeed).catch(()=>null)
   if(url){audioUrl.current=url;const audio=new Audio(url);player.current=audio;audio.play().catch(()=>notify('Audio playback blocked.'));return}
  }
  if(!window.speechSynthesis)return notify('Read aloud is unavailable on this device.')
  const speech=new SpeechSynthesisUtterance(text);speech.lang='en-US';speech.rate=care.person.healthPreferences.voiceSpeed;window.speechSynthesis.speak(speech)
 }
 useEffect(()=>stopSpeech,[])
 function bubble(m:Chat,i:number){
 const mine=m.role==='user'
 return <motion.div key={i} initial={{opacity:0,y:5}} animate={{opacity:1,y:0}} className={'message '+(mine?'mine':'')}><div className="row">{!mine&&<Cat id={id} size={46} animated={false}/>}<div className="bubble min-w-0 [overflow-wrap:anywhere]">{mine?m.content:replyText(m.content)}</div></div>
 {m.chart&&sleep.length>0&&<div className="sleep chat-chart"><b className="row">Sleep this week</b><Bars values={sleep.map(s=>s.minutes)} labels={sleep.map(s=>new Date(s.date+'T12:00').toLocaleDateString('en-US',{weekday:'narrow'}))}/></div>}</motion.div>
 }
 return <aside className="chat panel"><header className="row spread"><h2>Messages</h2><Button variant="ghost" size="icon" aria-label="Close messages" onClick={close}><X className="desktop-only"/><ChevronLeft className="mobile-only"/></Button></header>
 <div className="switcher">{agents.map(a=><button key={a} onClick={()=>choose(a)} aria-pressed={id===a}>{id===a&&<motion.span className="selection" layoutId="agent" transition={{type:'spring',bounce:.18,duration:.4}}/>}<Cat id={a} size={80} state={a===id?(rec.listening?'listening':thinking?'thinking':'idle'):'idle'}/><span>{companions[a].name}</span></button>)}</div>
 <div className="chat-name row spread"><span><strong>{name}</strong> {care.demo?'· Demo':'· AI companion'}</span>{care.demo&&<Modal title="Sign in to Kinavi" trigger={<Button variant="soft" size="sm">Sign in for AI</Button>}><p>Demo chats use sample replies. Sign in for live answers and saved conversations.</p><Login/></Modal>}<Button variant="ghost" size="icon" aria-label="Read last reply aloud" onClick={()=>read(thread.findLast(m=>m.role==='assistant')?.content||'No replies yet')}><Volume2 size={20}/></Button></div>
 <div className="messages" ref={end} role="log"><span className="badge">{thread.at(-1)?.createdAt?new Date(thread.at(-1)!.createdAt!).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'Today'}</span>
 {thread.length?thread.map(bubble):<p>Say hello to {name}.</p>}{pending&&bubble({role:'user',content:pending},-1)}
 {(thinking||rec.listening)&&<div className="row"><Cat id={id} size={62} state={thinking?'thinking':'listening'}/><Effect name={thinking?'thinking':'listening'}/>{thinking?'Thinking…':'Listening…'}</div>}</div>
 {rec.warning&&<small role="alert">{rec.warning}</small>}
 <form className="composer row" onSubmit={async e=>{
 e.preventDefault()
 const content=draft.trim()
 if(!content||busy||thinking)return
 send(content);set('');think(true)
 if(care.demo)await new Promise(resolve=>setTimeout(resolve,700))
 const saved=await change('agents/'+id+'/messages',{content,inputMode:spoken?'voice':'text',stream:false},c=>{c.threads[id].push({role:'user',content},{role:'assistant',content:sampleReply(c,id,content),chart:id==='nori'&&/sleep/.test(content.toLowerCase())})},'POST','')
 if(!saved)set(content)
 else speak(false)
 send('');think(false)
 }}>
 <div className="row"><input ref={input} maxLength={4000} aria-label={'Message '+name} value={draft} onChange={e=>set(e.target.value)} placeholder={'Message '+name+'…'}/><Button type="button" size="icon" variant="ghost" onClick={rec.toggle} aria-label={rec.listening?'Stop listening':'Speak a message'}><Mic className={rec.listening?'text-red-600':''}/></Button></div>
 <Button size="icon" aria-label="Send message" disabled={busy||thinking}><Send size={22}/></Button></form>
 </aside>
}
