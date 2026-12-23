'use client'
import {useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {CheckCircle2,Circle,LockKeyhole} from 'lucide-react'
import type {FamilyDashboardResponse,FamilyPatientSummary} from '@/contracts'
import {api,ApiError} from '@/lib/api-client/client'
import {familySample} from '@/lib/api-client/family-sample'
import {shortDate,time,when} from '@/lib/api-client/models'
import {Brand,IconArt} from '@/components/companions'
import {Button} from '@/components/ui/button'

function Summary({patient:p}:{patient:FamilyPatientSummary}){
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
 </div></section>
}
export default function Family(){
 const [chosen,choose]=useState('')
 const query=useQuery({queryKey:['family'],queryFn:async()=>{
 try{const data=await api<FamilyDashboardResponse>('family/dashboard');return {...data,demo:false}}
 catch(e){if(e instanceof ApiError&&[401,404].includes(e.status)&&!sessionStorage.getItem('kinwell-family'))return {patients:familySample(),demo:true,pollingIntervalMs:0};throw e}
 },retry:false,refetchInterval:q=>q.state.data?.pollingIntervalMs||false})
 const patients=query.data?.patients||[]
 const person=patients.find(p=>p.membershipId===chosen)||patients[0]
 return <><header className="row spread"><Brand/><span className="badge row"><LockKeyhole size={18}/>Read only</span></header>
 <h1>Family dashboard</h1>
 {query.isLoading?<p>Loading shared care…</p>:query.isError?<div className="surface stack"><p>Shared care is unavailable. The link may have expired.</p><Button onClick={()=>query.refetch()}>Try again</Button></div>:<>
 {query.data?.demo&&<p>Sample family · Open a shared link to connect a family member.</p>}
 <div className="row flex-wrap">{patients.map(p=><Button key={p.membershipId} aria-pressed={p===person} variant={p===person?'default':'outline'} onClick={()=>choose(p.membershipId)}>{p.patientDisplayName}</Button>)}</div>
 {person?<Summary patient={person}/>:<p>No connected family members. Open an active invite to view shared care.</p>}</>}</>
}
