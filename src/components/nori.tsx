import {TaskEditor} from './task-editor'
import dynamic from 'next/dynamic'
import {useQuery} from '@tanstack/react-query'
import {api} from '@/lib/api-client/client'
import type {DailyCheckIn} from '@/contracts'
import {useState} from 'react'
import {ArrowRight,History,Mic,Plus} from 'lucide-react'
import {useCare} from '@/hooks/use-care'
import {useRecorder,upload} from '@/hooks/use-voice'
import {dateKey,day,shortDate,sleepTime,time,uid} from '@/lib/api-client/models'
import type {CreateDailyCheckInInput} from '@/contracts'
import {Modal,Tasks} from './companions'
import {Button} from './ui/button'
import {SleepStrip} from './metrics'
import {Recorder} from './voice'
const Pressure=dynamic(()=>import('./pressure-chart'),{ssr:false,loading:()=><div className="surface pressure"><p>Loading blood pressure chart…</p></div>})

function CheckIn({close}:{close:()=>void}){
 const {care,change}=useCare()
 const [notes,setNotes]=useState('')
 const [readings,setReadings]=useState<Record<string,string>>({})
 const [mood,chooseMood]=useState('')
 const [uploaded,setUploaded]=useState<{url:string;id:string}>()
 const voice=useRecorder('nori_checkin',draft=>{
   setNotes(draft.text)
   chooseMood(draft.mood||'')
   const measurements=draft.measurements||{}
   const {systolic,diastolic,heartRate,sleepMinutes,steps}=measurements
   setReadings({
     systolic:String(systolic??''),diastolic:String(diastolic??''),pulse:String(heartRate??''),
     steps:String(steps??''),sleep:sleepMinutes==null?'':String(Number((sleepMinutes/60).toFixed(3)))
   })
 })
 const [busy,wait]=useState(false)
 const [error,warn]=useState('')
 return <form className="stack" onSubmit={async e=>{
 e.preventDefault()
 const fd=new FormData(e.currentTarget)
 const num=(k:string)=>fd.get(k)?Number(fd.get(k)):undefined
 const systolic=num('systolic'),diastolic=num('diastolic'),heartRate=num('pulse'),steps=num('steps'),hours=num('sleep')
 if(!!systolic!==!!diastolic)return warn('Please enter both blood pressure numbers.')
 const sleepMinutes=hours===undefined?undefined:Math.round(hours*60)
 if(!mood&&!notes.trim()&&[systolic,heartRate,steps,hours].every(v=>v===undefined))return warn('Choose a mood, enter notes or add a reading.')
 if(notes.length>2000)return warn('Please shorten the transcript to 2,000 characters or fewer.')
 wait(true);warn('')
 try{
 const clip=voice.clip
 let audioRecordingId:string|undefined
 if(clip&&!care.demo){
  audioRecordingId=uploaded?.url===clip.url?uploaded.id:(await upload(clip,'nori_checkin')).id
  setUploaded({url:clip.url,id:audioRecordingId})
 }
 const body:CreateDailyCheckInInput={mood:(mood||null) as CreateDailyCheckInInput['mood'],slot:'ad_hoc',inputMode:voice.clip?'voice':'text',audioRecordingId,notes:notes.trim(),symptoms:[],measurements:{systolic,diastolic,heartRate,steps,sleepMinutes}}
 const saved=await change('nori/check-ins',body,c=>{
 const now=new Date().toISOString()
 c.checks.unshift({id:uid(),createdAt:now,mood:body.mood??null,notes,summary:notes||(voice.clip?'Voice check-in':'')})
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
 <fieldset disabled={busy} className="stack"><Recorder voice={voice}/></fieldset>
 <fieldset disabled={voice.pending||busy} className="stack"><label>How do you feel?<select name="mood" value={mood} onChange={e=>chooseMood(e.target.value)}><option value="">Choose a mood</option>{['great','good','okay','tired','unwell'].map(m=><option key={m} value={m}>{m[0].toUpperCase()+m.slice(1)}</option>)}</select></label>
 {voice.clip&&<small>Review the suggested readings and correct any mistakes.</small>}
 <label>Notes<textarea name="notes" value={notes} onChange={e=>setNotes(e.target.value)} maxLength={2000}/></label>
 <h3>Readings, if available</h3>
 <div className="grid grid-cols-2 gap-3">{([['systolic','Systolic',50,260],['diastolic','Diastolic',30,160],['pulse','Pulse (bpm)',30,220],['sleep','Sleep (hours)',0,24],['steps','Steps',0,100000]] as const).map(([k,label,min,max])=><label key={k}>{label}<input type="number" min={min} max={max} name={k} value={readings[k]??''} onChange={e=>setReadings({...readings,[k]:e.target.value})} step={k==='sleep'?'any':1}/></label>)}</div></fieldset>
 {error&&<p role="alert">{error}</p>}<Button disabled={busy||voice.recording||voice.pending}>{busy?'Saving…':'Save check-in'}</Button></form>
}
function CheckInHistory(){
 const {care}=useCare()
 const [open,show]=useState(false)
 const query=useQuery({
   queryKey:['care','check-ins'],enabled:open&&!care.demo,
   queryFn:()=>api<DailyCheckIn[]>('nori/check-ins')
 })
 const checks=care.demo?care.checks:query.data
 return <Modal title="Check-in history" open={open} onOpenChange={show}
  trigger={<Button variant="soft"><History/>Check-in history</Button>}>
  <div className="history-list">
   {query.isError?<Button onClick={()=>query.refetch()}>Try again</Button>:
    !checks?<p role="status">Loading check-ins…</p>:
    !checks.length?<p>No check-ins yet.</p>:checks.map(check=>
     <article className="history-row" key={check.id}>
      <small>{shortDate(check.createdAt)} at {time(check.createdAt)}</small>
      <strong>{check.mood||'Daily check-in'}</strong>
      <p>{check.notes||check.summary}</p>
      {check.audioRecordingId&&<audio className="w-full mt-2" controls preload="none"
        src={'/api/voice/recordings/'+check.audioRecordingId+'/playback'}/>}
     </article>)}
  </div>
 </Modal>
}
export function Nori({full=false,open}:{full?:boolean;open:()=>void}){
 const {care,change,busy}=useCare()
 const [range,setRange]=useState(7)
 const [check,show]=useState(false)
 const [reminder,setReminder]=useState<'medication'|'follow_up'>()
 const {tasks,charts}=care
 function editRoutine(id:string){
  const task=tasks.find(t=>t.id===id)!
  return <TaskEditor title={task.title} scheduledTime={task.scheduledTime} save={values=>{
   const scheduledTime=values?.scheduledTime
   const update=values&&{
    title:values.title,
    scheduledTime,
    scheduledLabel:scheduledTime?time(dateKey(day())+'T'+scheduledTime):task.scheduledLabel
   }
   return change('nori/tasks/'+id,update||undefined,c=>{
    const index=c.tasks.findIndex(t=>t.id===id)
    if(index<0)return
    if(update)Object.assign(c.tasks[index],update)
    else c.tasks.splice(index,1)
   },values?'PATCH':'DELETE',values?'Routine updated':'Task removed')
  }}/>
 }
 return <>
 <div className="stack"><Pressure bp={charts.bloodPressure} range={range} setRange={setRange}/>
 {full&&<><SleepStrip charts={charts}/><details className="surface history"><summary>Blood pressure history</summary>{charts.bloodPressure.points.slice(-range).reverse().map(p=><div className="row spread list-item" key={p.date}>{shortDate(p.date+'T12:00')}<b>{p.systolic}/{p.diastolic} mmHg</b></div>)}</details></>}</div>
 <div className="stack grow"><div className="surface grow"><Tasks editor={full?editRoutine:undefined} title="Today’s routine" items={tasks} toggle={t=>change('nori/tasks/'+t.id,{completed:!t.completed},c=>{c.tasks.find(v=>v.id===t.id)!.completed=!t.completed},'PATCH','')}/>
 {full&&<div className="row flex-wrap">
 <Button variant="ghost" size="sm" onClick={()=>setReminder('follow_up')}><Plus/>Add task</Button>
 <Button variant="soft" size="sm" onClick={()=>setReminder('medication')}><Plus/>Medication reminder</Button></div>}</div>
 {full?<><Button onClick={()=>show(true)}><Mic/>Start voice check-in</Button>
 <CheckInHistory/><div className="surface"><h3>Recent check-ins</h3>{care.checks.length?care.checks.slice(0,3).map(c=><div className="list-item" key={c.id}><b>{shortDate(c.createdAt)} · {time(c.createdAt)}{c.mood?' · '+c.mood:''}</b><p>{c.summary||c.notes}</p></div>):<p>No check-ins yet.</p>}</div></>:<Button onClick={open}>View check-ins<ArrowRight/></Button>}</div>
 <Modal title="Daily check-in" open={check} onOpenChange={show}><CheckIn close={()=>show(false)}/></Modal>
 <Modal title={reminder==='medication'?'Medication reminder':'Add task'} open={!!reminder} onOpenChange={v=>{if(!v)setReminder(undefined)}}><form className="stack" onSubmit={async e=>{
 e.preventDefault();const f=new FormData(e.currentTarget),title=String(f.get('title')).trim(),scheduledTime=String(f.get('time')),scheduledLabel=time(dateKey(day())+'T'+scheduledTime)
 if(title&&await change('nori/tasks',{category:reminder!,title,scheduledTime,scheduledLabel},c=>{c.tasks.push({id:uid(),title,scheduledTime,scheduledLabel,category:reminder!,completed:false})}))setReminder(undefined)
 }}><label>{reminder==='medication'?'Medicine':'Task'}<input name="title" required maxLength={200} defaultValue={reminder==='medication'?care.medicines[0]:''}/></label><label>Time today<input type="time" name="time" required defaultValue="19:00"/></label><Button disabled={busy}>Add to routine</Button></form></Modal></>
}
