import {TaskEditor} from './task-editor'
import dynamic from 'next/dynamic'
import {useQuery} from '@tanstack/react-query'
import {api} from '@/lib/api-client/client'
import {useState} from 'react'
import {CheckCircle2,ChevronLeft,ChevronRight,FileText,Plus,TriangleAlert} from 'lucide-react'
import {useCare} from '@/hooks/use-care'
import {elapsed,shortDate,uid,type Session,type Review} from '@/lib/api-client/models'
import {Modal,Tasks} from './companions'
import {Button} from './ui/button'
import {ConsultationForm} from './consultation'
const Playback=dynamic(()=>import('./playback'),{ssr:false,loading:()=><div className="playback"><p>Loading audio player…</p></div>})

function Medicine({review:r,full=false}:{review:Review;full?:boolean}){
 const {change,busy}=useCare()
 const [adding,setAdding]=useState(false)
 async function save(checklist:Review['checklist']){
  return change('luna/medication-reviews/'+r.id,{checklist},c=>{
   c.sessions.flatMap(s=>s.medicationReviews||[]).find(v=>v.id===r.id)!.checklist=checklist
  },'PATCH','Review updated')
 }
 function editReview(id:string){
  const item=r.checklist.find(t=>t.id===id)!
  return <TaskEditor title={item.label} save={values=>save(values
   ?r.checklist.map(t=>t.id===id?{...t,label:values.title}:t)
   :r.checklist.filter(t=>t.id!==id)
  )}/>
 }
 return <section className="review">
 <Tasks editor={full?editReview:undefined} mode="steps" title="Medicine review" items={r.checklist.map(t=>({...t,title:t.label}))} toggle={t=>{
 const checklist=r.checklist.map(i=>i.id===t.id?{...i,completed:!t.completed}:i)
 change('luna/medication-reviews/'+r.id,{checklist},c=>{c.sessions.flatMap(s=>s.medicationReviews||[]).find(v=>v.id===r.id)!.checklist=checklist},'PATCH','')
 }}/>
 {full&&<div className="stack">
 <Modal title="Add review task" open={adding} onOpenChange={setAdding} trigger={<Button variant="soft" size="sm"><Plus/>Add review task</Button>}>
  <form className="stack" onSubmit={async event=>{
   event.preventDefault()
   const label=String(new FormData(event.currentTarget).get('label')).trim()
   if(label&&await save([...r.checklist,{id:uid(),label,completed:false}]))setAdding(false)
  }}>
   <label>Task<input name="label" required maxLength={200}/></label>
   <Button disabled={busy}>Add task</Button>
  </form>
 </Modal>
 <b>{r.extractedMedicationName} {r.extractedDosage}</b>
 {r.potentialConcerns.map((m,i)=><div className="alert" key={i}><b className="row"><TriangleAlert/>{m.title}</b><p>{m.explanation}</p><small>{m.uncertaintyNote}</small>{m.sourceUrl&&/^https:\/\//.test(m.sourceUrl)&&<a href={m.sourceUrl} target="_blank" rel="noreferrer">{m.sourceLabel||'View label'}</a>}</div>)}
 <p>{r.uncertaintyStatement} {r.safetyDisclaimer}</p>
 {r.openFdaReferences?.map(item=><details key={item.id}><summary>{item.brandName||item.queryTerm} · Label source</summary><p>{item.warningsExcerpt||item.drugInteractionsExcerpt}</p>{item.sourceUrl.startsWith('https://')&&<a href={item.sourceUrl} target="_blank" rel="noreferrer">View source</a>}</details>)}</div>}</section>
}
export function Luna({open,full=false}:{open:()=>void;full?:boolean}){
 const {care:{sessions,demo,activeCarePlan},change,busy}=useCare()
 const [selected,select]=useState('')
 const [create,setCreate]=useState(false)
 const row=sessions.find(item=>item.id===selected)
 const details=useQuery({queryKey:['care','visit',selected],enabled:!!row&&!demo,queryFn:()=>api<Session>('luna/consultations/'+selected),retry:1})
 const s=demo?row:details.data
 if(row&&!demo&&details.isPending)return <p className="surface">Loading visit…</p>
 if(row&&!demo&&details.isError)return <div className="surface stack"><p>Unable to load this visit.</p><Button onClick={()=>details.refetch()}>Retry</Button><Button variant="outline" onClick={()=>select('')}>Consultation history</Button></div>
 const last=sessions[0]
 const newButton=<Button onClick={()=>setCreate(true)}><Plus/>Start New Consultation</Button>
 if(!full)return <><div className="surface grow stack">{last?<><Playback session={last} key={last.id}/>{last.medicationReviews?.[0]?<Medicine review={last.medicationReviews[0]}/>:<p>{last.summary}</p>}</>:<p>No visits yet. Record a consultation or add notes.</p>}</div>
 <Button variant="outline" onClick={open}><FileText/>{last?'Visit history':'Open Luna'}</Button></>
 if(s){
 const isPlan=activeCarePlan?.consultationId===s.id||s.isActiveCarePlanSource
 return <><div className="stack"><Button variant="ghost" size="sm" className="self-start" onClick={()=>select('')}><ChevronLeft/>Consultation history</Button><div className="surface"><Playback full session={s} key={s.id}/></div></div>
 <div className="stack"><div className="surface stack"><div className="row spread flex-wrap"><h3>{demo&&s.id.length>3?'Visit notes':'AI summary'}</h3>{isPlan&&<span className="badge row"><CheckCircle2 size={16}/>Active care plan</span>}</div><p>{s.summary||'No summary available yet.'}</p>
 {s.actionItems && s.actionItems.length>0 && <div className="stack"><b>Follow-up steps</b>{s.actionItems.map(item=><p key={item.id} className="list-item">{item.text}{item.forwardedToNori&&<small>Sent to Nori</small>}</p>)}</div>}
 {!isPlan&&<Button variant="soft" disabled={busy} onClick={()=>change('luna/care-plans/activate',{consultationId:s.id,confirmedByPatient:true,syncTasksToNori:true},c=>{c.sessions.forEach(item=>{item.isActiveCarePlanSource=item.id===s.id;item.status=item.id===s.id?'active':'archived'});c.activeCarePlan={id:uid(),consultationId:s.id,title:s.title,summary:s.summary||''};for(const item of s.actionItems||[]){if(!c.tasks.some(t=>t.title===item.text))c.tasks.push({id:uid(),title:item.text,scheduledLabel:'Today',completed:false,category:item.category==='medication'?'medication':'follow_up'})}},'POST','Care plan sent to Nori')}>Activate care plan &amp; sync to Nori</Button>}
 <details><summary>Source references</summary><p>{s.title} · {shortDate(s.recordedAt)}</p>{s.highlights.map((h,i)=><p key={i}>{h.timestampLabel} · {h.title}</p>)}{demo&&<small>Illustrative demo with simulated visit notes.</small>}</details></div>
 {s.medicationReviews?.length?s.medicationReviews.map(r=><div key={r.id} className="surface"><Medicine review={r} full/></div>):<div className="surface"><h3>Medicine review</h3><p>No medication review is available for this visit.</p></div>}</div></>
 }
 function record(v:Session){
 const active=v.id===last?.id&&(v.isActiveCarePlanSource||v.status==='active')
 return <button key={v.id} className={'surface record '+(active?'current':'')} onClick={()=>{select(v.id);window.scrollTo(0,0)}}>
 <span className="row spread"><b className="badge">{active?'Active consultation':v.status==='archived'||v.status==='active'?'Past visit':v.status}</b>{shortDate(v.recordedAt)} · {elapsed(v.durationSeconds)}</span>
 <span className="row spread"><strong>{v.title}</strong><ChevronRight/></span><span className="line-clamp-3">{v.summary||'Summary pending'}</span></button>
 }
 return <div className="col-span-full stack"><div className="row spread flex-wrap"><h2>Consultation history</h2>{newButton}</div>
 {sessions.map(record)}{!sessions.length&&<div className="surface">Your saved visits will appear here.</div>}
 <Modal title="Start New Consultation" open={create} onOpenChange={setCreate}><ConsultationForm close={()=>setCreate(false)}/></Modal></div>
}
