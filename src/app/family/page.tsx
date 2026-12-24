'use client'
import {useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {CheckCircle2,Circle,LockKeyhole,LogOut,Send} from 'lucide-react'
import type {FamilyDashboardResponse,FamilyPatientSummary} from '@/contracts'
import {api,ApiError} from '@/lib/api-client/client'
import {preferredMode} from '@/lib/api-client/mode'
import {shortDate,time,when} from '@/lib/api-client/models'
import {Brand,IconArt} from '@/components/companions'
import {Button} from '@/components/ui/button'

function SummaryQA({patient:p,demo}:{patient:FamilyPatientSummary;demo:boolean}){
 const [question,setQuestion]=useState('')
 const [answer,setAnswer]=useState('')
 const [sources,setSources]=useState<string[]>([])
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 async function ask(e:React.FormEvent){
  e.preventDefault()
  const q=question.trim()
  if(!q||busy)return
  setBusy(true);setError('')
  try{
   if(demo){
    const parts:string[]=[]
    if(p.overview)parts.push(`${p.overview.dailyTasksCompleted} of ${p.overview.dailyTasksTotal} daily tasks done.`)
    if(p.vitals?.latestBloodPressure)parts.push(`Latest blood pressure: ${p.vitals.latestBloodPressure.systolic}/${p.vitals.latestBloodPressure.diastolic} mmHg.`)
    if(p.appointments?.nextAppointment)parts.push(`Next visit: ${p.appointments.nextAppointment.specialty} (${when(p.appointments.nextAppointment.scheduledAt)}).`)
    setAnswer(parts.join(' ')||'Only approved shared summary items are visible here.')
    setSources(p.visibleSections)
   }else{
    const res=await api<{answer:string;sources?:string[]}>('family/summary-qa',{membershipId:p.membershipId,question:q})
    setAnswer(res.answer);setSources(res.sources||[])
   }
  }catch(err){setError(err instanceof Error?err.message:'Could not answer right now.')}
  finally{setBusy(false)}
 }
 return <div className="panel family-qa stack"><h3>Ask about {p.patientDisplayName}’s shared summary</h3>
 <p>Answers are strictly limited to approved read-only care summaries. Private chats and audio are never shared.</p>
 <form className="row" onSubmit={ask}><input value={question} onChange={e=>setQuestion(e.target.value)} maxLength={500} placeholder={`Ask about ${p.patientDisplayName}’s routine, vitals or next visit…`} aria-label="Ask about shared summary"/><Button disabled={busy||!question.trim()} size="icon" aria-label="Ask"><Send size={20}/></Button></form>
 {error&&<p role="alert">{error}</p>}
 {answer&&<div className="surface stack"><p>{answer}</p>{sources.length>0&&<small>Based on shared sections: {sources.map(s=>s.replaceAll('_',' ')).join(', ')}</small>}</div>}
 </div>
}
function Summary({patient:p,demo}:{patient:FamilyPatientSummary;demo:boolean}){
 const visit=p.appointments?.nextAppointment,last=p.visitSummaries?.latestVisit,v=p.vitals,bp=v?.latestBloodPressure
 const shared=p.visibleSections
 return <section className="stack"><h2>{p.patientDisplayName}’s care</h2><p>Updated {shortDate(p.lastUpdatedAt)} at {time(p.lastUpdatedAt)}</p>
 <div className="summaries">
 {shared.includes('overview')&&p.overview&&<div className="panel nori"><h3>Daily progress</h3><strong>{p.overview.dailyTasksCompleted} of {p.overview.dailyTasksTotal} tasks done</strong><p>{p.overview.latestCheckInStatus}</p>{p.overview.nextCheckInLabel&&<p>Next check-in · {p.overview.nextCheckInLabel}</p>}</div>}
 {shared.includes('routine')&&p.routine&&<div className="panel"><h3>Today’s routine</h3>{p.routine.map(t=><p className="row" key={t.id}>{t.completed?<CheckCircle2 color="#009660" aria-label="Complete"/>:<Circle aria-label="Pending"/>}{t.title}<b className="ml-auto">{t.scheduledLabel}</b></p>)}{!p.routine.length&&'No tasks today.'}</div>}
 {shared.includes('vitals')&&v&&<div className="panel"><h3 className="row"><IconArt id="heart-rate" size={38}/>Latest readings</h3><p>Blood pressure · {bp?bp.systolic+'/'+bp.diastolic+' mmHg':'—'}</p><p>Heart rate · {v.latestHeartRateBpm??'—'} bpm</p><p>Sleep · {v.latestSleepFormatted||'—'}</p><p>Steps · {v.latestSteps??'—'}</p></div>}
 {shared.includes('appointments')&&<div className="panel milo"><h3 className="row"><IconArt id="calendar" size={40}/>Next appointment</h3>{visit?<><strong>{visit.specialty}</strong><p>{when(visit.scheduledAt)}</p><p>{visit.doctorName}</p></>:'No upcoming visit.'}</div>}
 {shared.includes('visit_summaries')&&<div className="panel luna"><h3>Last visit</h3>{last?<><strong>{last.title}</strong><p>{shortDate(last.recordedAt)}</p><p>{last.summary}</p></>:'No visit summary.'}</div>}
 {shared.includes('medications')&&<div className="panel"><h3 className="row"><IconArt id="capsule" size={40}/>Medicines</h3>{p.medications?.length?p.medications.map(m=><p key={m.id}>{m.name} {m.dosage} {m.frequency} · {m.status}</p>):'No shared medicines.'}</div>}
 </div>
 <SummaryQA key={p.membershipId} patient={p} demo={demo}/>
 </section>
}
export default function Family(){
 const [chosen,choose]=useState('')
 const [leaving,setLeaving]=useState(false)
 const [leaveError,setLeaveError]=useState(false)
 async function leave(){
  setLeaving(true)
  setLeaveError(false)
  try{
   await api('family/session/logout',{})
   sessionStorage.removeItem('kinwell-family')
   location.reload()
  }catch{setLeaveError(true);setLeaving(false)}
 }
 const query=useQuery({queryKey:['family'],queryFn:async()=>{
 try{const data=await api<FamilyDashboardResponse>('family/dashboard');return {...data,demo:false,guest:true}}
 catch(e){if(e instanceof ApiError&&e.status===401&&!sessionStorage.getItem('kinwell-family')){
   const demo=preferredMode()==='demo'
   return {patients:demo?(await import('@/lib/api-client/family-sample')).familySample():[],demo,pollingIntervalMs:0,guest:false}
 };throw e}
 },retry:false,refetchInterval:q=>q.state.data?.pollingIntervalMs||false})
 const patients=query.data?.patients||[]
 const person=patients.find(p=>p.membershipId===chosen)||patients[0]
 return <><header className="row spread"><Brand/><div className="row"><span className="badge row"><LockKeyhole size={18}/>Read only</span>{query.data?.guest&&<Button variant="outline" size="sm" disabled={leaving} onClick={leave}><LogOut size={16}/>Leave</Button>}</div></header>
 <h1>Family dashboard</h1>
 {leaveError&&<p role="alert">You are still connected. Check your connection and choose Leave again.</p>}
 {query.isLoading?<p>Loading shared care…</p>:query.isError?<div className="surface stack"><p>Shared care is unavailable. The link may have expired.</p><Button onClick={()=>query.refetch()}>Try again</Button></div>:<>
 {query.data?.demo&&<p>Sample family · Open a shared link to connect a family member.</p>}
 <div className="row flex-wrap">{patients.map(p=><Button key={p.membershipId} aria-pressed={p===person} variant={p===person?'default':'outline'} onClick={()=>choose(p.membershipId)}>{p.patientDisplayName}</Button>)}</div>
 {person?<Summary patient={person} demo={!!query.data?.demo}/>:<p>No connected family members. Open an active invite to view shared care.</p>}</>}</>
}
