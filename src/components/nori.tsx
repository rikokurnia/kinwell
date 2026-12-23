import dynamic from 'next/dynamic'
import {useState} from 'react'
import {ArrowRight,Mic,Plus} from 'lucide-react'
import {useCare} from '@/hooks/use-care'
import {useRecorder,transcribe} from '@/hooks/use-voice'
import {dateKey,day,shortDate,sleepTime,time,uid} from '@/lib/api-client/models'
import type {CreateDailyCheckInInput} from '@/contracts'
import {Modal,Tasks} from './companions'
import {Button} from './ui/button'
import {SleepStrip} from './metrics'
import {Recorder} from './voice'
const Pressure=dynamic(()=>import('./pressure-chart'),{ssr:false,loading:()=><div className="surface pressure"><p>Loading blood pressure chart…</p></div>})

function CheckIn({close}:{close:()=>void}){
 const {care,change}=useCare()
 const voice=useRecorder()
 const [busy,wait]=useState(false)
 const [error,warn]=useState('')
 return <form className="stack" onSubmit={async e=>{
 e.preventDefault()
 const fd=new FormData(e.currentTarget)
 const num=(k:string)=>fd.get(k)?Number(fd.get(k)):undefined
 const systolic=num('systolic'),diastolic=num('diastolic'),heartRate=num('pulse'),steps=num('steps'),hours=num('sleep')
 if(!!systolic!==!!diastolic)return warn('Please enter both blood pressure numbers.')
 const sleepMinutes=hours===undefined?undefined:Math.round(hours*60)
 const mood=fd.get('mood') as CreateDailyCheckInInput['mood']
 const notes=String(fd.get('notes')).trim()
 wait(true);warn('')
 try{
 const audio=voice.clip&&!care.demo?await transcribe(voice.clip,'nori_checkin'):null
 const body:CreateDailyCheckInInput={mood,slot:'ad_hoc',inputMode:voice.clip?'voice':'text',audioRecordingId:audio?.audioRecordingId,notes:[audio?.text,notes].filter(Boolean).join(' ').slice(0,2000),symptoms:[],measurements:{systolic,diastolic,heartRate,steps,sleepMinutes}}
 const saved=await change('nori/check-ins',body,c=>{
 const now=new Date().toISOString()
 c.checks.unshift({id:uid(),createdAt:now,mood:mood??null,notes,summary:notes||(voice.clip?'Voice check-in':'')})
 const {bloodPressure:bp,heartRate:hr,steps:st,sleep}=c.charts
 if(systolic&&diastolic){bp.latest={systolic,diastolic,measuredAt:now};Object.assign(bp.points.at(-1)!,{systolic,diastolic})}
 if(heartRate)hr.latest=hr.points.at(-1)!.value=heartRate
 if(steps!==undefined)st.latest=st.points.at(-1)!.value=steps
 if(sleepMinutes!==undefined){sleep.latestMinutes=sleep.points.at(-1)!.minutes=sleepMinutes;sleep.latestFormatted=sleepTime(sleepMinutes)}
 const t=c.tasks.find(t=>!t.completed&&t.category==='check_in');if(t)t.completed=true
 },'POST','Check-in saved')
 if(saved)close()
 }catch(e){warn(e instanceof Error?e.message:'Unable to save.')}finally{wait(false)}
 }}>
 <label>How do you feel?<select name="mood" defaultValue="good">{['great','good','okay','tired','unwell'].map(m=><option key={m} value={m}>{m[0].toUpperCase()+m.slice(1)}</option>)}</select></label>
 <Recorder voice={voice}/>{care.demo&&voice.clip&&<small>Demo mode saves the check-in only. Sign in for voice transcription.</small>}
 <label>Notes<textarea name="notes" maxLength={2000}/></label>
 <h3>Readings, if available</h3>
 <div className="grid grid-cols-2 gap-3">{([['systolic','Systolic',50,260],['diastolic','Diastolic',30,160],['pulse','Pulse (bpm)',30,220],['sleep','Sleep (hours)',0,24],['steps','Steps',0,100000]] as const).map(([k,label,min,max])=><label key={k}>{label}<input type="number" min={min} max={max} name={k} step={k==='sleep'?0.25:1}/></label>)}</div>
 {error&&<p role="alert">{error}</p>}<Button disabled={busy||voice.recording||voice.pending}>{busy?'Saving…':'Save check-in'}</Button></form>
}
export function Nori({full=false,open}:{full?:boolean;open:()=>void}){
 const {care,change,busy}=useCare()
 const [range,setRange]=useState(7)
 const [check,show]=useState(false)
 const [reminder,setReminder]=useState(false)
 const {tasks,charts}=care
 return <>
 <div className="stack"><Pressure bp={charts.bloodPressure} range={range} setRange={setRange}/>
 {full&&<><SleepStrip charts={charts}/><details className="surface history"><summary>Blood pressure history</summary>{charts.bloodPressure.points.slice(-range).reverse().map(p=><div className="row spread list-item" key={p.date}>{shortDate(p.date+'T12:00')}<b>{p.systolic}/{p.diastolic} mmHg</b></div>)}</details></>}</div>
 <div className="stack grow"><div className="surface grow"><Tasks title="Today’s routine" items={tasks} toggle={t=>change('nori/tasks/'+t.id,{completed:!t.completed},c=>{c.tasks.find(v=>v.id===t.id)!.completed=!t.completed},'PATCH','')}/>
 {full&&<Button variant="ghost" size="sm" onClick={()=>setReminder(true)}><Plus/>Medication reminder</Button>}</div>
 {full?<><Button onClick={()=>show(true)}><Mic/>Start voice check-in</Button>
 <div className="surface"><h3>Recent check-ins</h3>{care.checks.length?care.checks.map(c=><div className="list-item" key={c.id}><b>{shortDate(c.createdAt)} · {time(c.createdAt)} · {c.mood}</b><p>{c.summary||c.notes}</p></div>):<p>No check-ins yet.</p>}</div></>:<Button onClick={open}>View check-ins<ArrowRight/></Button>}</div>
 <Modal title="Daily check-in" open={check} onOpenChange={show}><CheckIn close={()=>show(false)}/></Modal>
 <Modal title="Medication reminder" open={reminder} onOpenChange={setReminder}><form className="stack" onSubmit={async e=>{
 e.preventDefault();const f=new FormData(e.currentTarget),title=String(f.get('title')).trim(),scheduledTime=String(f.get('time')),scheduledLabel=time(dateKey(day())+'T'+scheduledTime)
 if(title&&await change('nori/tasks',{category:'medication',title,scheduledTime,scheduledLabel},c=>{c.tasks.push({id:uid(),title,scheduledLabel,category:'medication',completed:false})}))setReminder(false)
 }}><label>Medicine<input name="title" required maxLength={200} defaultValue={care.medicines[0]}/></label><label>Time today<input type="time" name="time" required defaultValue="19:00"/></label><Button disabled={busy}>Add to routine</Button></form></Modal></>
}
