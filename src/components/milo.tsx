import {TaskEditor} from './task-editor'
import {useQueryClient} from '@tanstack/react-query'
import type {Care} from '@/lib/api-client/models'
import { useState } from "react"
import {History,CalendarPlus,MapPin,MessageCircle,Plus,Sparkles,ChevronLeft,ChevronRight} from "lucide-react"
import {useCare} from "@/hooks/use-care"
import {day,dateKey,uid,when, type Visit} from "@/lib/api-client/models"
import {sampleVisit} from "@/lib/api-client/sample"
import {IconArt,Modal,Tasks} from "./companions"
import {Button} from "./ui/button"

function Calendar({visit,pick,full,add}:{visit?:Visit;pick:(id:string)=>void;full:boolean;add:(d:string)=>void}){
 const {care}=useCare()
 const initial=visit?new Date(visit.scheduledAt):day()
 const [month,setMonth]=useState(initial)
 const base=new Date(month.getFullYear(),month.getMonth(),1)
 const [selected,select]=useState(dateKey(initial))
 const start=full?base:initial
 const days=Array.from({length:full?Math.ceil(((base.getDay()+6)%7+new Date(month.getFullYear(),month.getMonth()+1,0).getDate())/7)*7:7},(_,i)=>day(i-(start.getDay()+6)%7,12,start))
 const move=(dir:number)=>setMonth(new Date(base.getFullYear(),base.getMonth()+dir,1))
 return <div className="surface calendar">{full&&<div className="row spread"><Button variant="ghost" size="icon" aria-label="Previous month" onClick={()=>move(-1)}><ChevronLeft/></Button><b>{base.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</b><Button variant="ghost" size="icon" aria-label="Next month" onClick={()=>move(1)}><ChevronRight/></Button></div>}
 <div className="week">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><small key={d}>{d}</small>)}
 {days.map(d=>{const key=dateKey(d),v=care.visits.find(a=>dateKey(new Date(a.scheduledAt))===key)
 return <button key={key} aria-label={d.toDateString()+(v?' '+v.specialty:'')} aria-pressed={key===selected} className={(v?'has-visit ':'')+(full&&d.getMonth()!==month.getMonth()?'outside':'')} disabled={!v&&key<dateKey(day())} onClick={()=>{if(v){select(key);pick(v.id)}else add(key)}}>{d.getDate()}</button>})}</div></div>
}
export function Milo({full=false,open}:{full?:boolean;open:()=>void}){
 const {care,change,busy}=useCare()
 const client=useQueryClient()
 const [history,setHistory]=useState(false)
 const [id,pick]=useState('')
 const [month,expand]=useState(false)
 const [form,setForm]=useState('')
 const [date,setDate]=useState('')
 const visit=care.visits.find(v=>v.id===id)||care.visits[0]
 const path='milo/appointments/'+visit?.id
 const add=(d:string)=>{setDate(d);setForm('Schedule a visit')}
 const tasks=visit?.prepTasks||[]
 const ask=()=>setForm('Add a question')
 const questions=visit?.doctorQuestions||[]
 function editPrep(taskId:string){
  const task=tasks.find(t=>t.id===taskId)!
  return <TaskEditor title={task.title} save={values=>
   change(path+'/tasks/'+taskId,values||undefined,c=>{
    const checklist=c.visits.find(v=>v.id===visit.id)!.prepTasks!
    const index=checklist.findIndex(t=>t.id===taskId)
    if(index<0)return
    if(values)checklist[index].title=values.title
    else checklist.splice(index,1)
   },values?'PATCH':'DELETE',values?'Task updated':'Task removed')
  }/>
 }
 return <>
 <div className="stack">
 {visit?<button className="surface visit row" onClick={open}><IconArt id="calendar" size={102}/><div><h3>{visit.specialty}</h3><b>{when(visit.scheduledAt)}</b><p className="row"><MapPin/>{visit.doctorName}</p>{full&&visit.location&&<p>{visit.location}</p>}</div></button>:<p className="surface">No upcoming visits.</p>}
 <Calendar key={visit?.id} visit={visit} pick={pick} full={full&&month} add={add}/>
 {full&&<Button size="sm" variant="soft" onClick={()=>expand(!month)}>{month?'Show week':'View full calendar'}</Button>}
 {full&&<><Button onClick={()=>add(dateKey(day(1)))}><CalendarPlus/>Schedule a visit</Button>
 <Modal open={history} onOpenChange={setHistory} title="Visit history" trigger={<Button variant="soft"><History/>Visit history</Button>}>
  <div className="history-list stack">
   <h3>Upcoming visits</h3>
   {!care.visits.length&&<p>No upcoming visits.</p>}
   {care.visits.map(v=><button key={v.id} className="row spread list-item" onClick={()=>{pick(v.id);setHistory(false)}} aria-pressed={v===visit}>
    <span>{v.specialty}<small>{v.doctorName}</small></span>{when(v.scheduledAt)}
   </button>)}
   <h3>Past visits</h3>
   {!care.pastVisits.length&&<p>Completed and cancelled visits will appear here.</p>}
   {care.pastVisits.map(v=><details className="history-row" key={v.id}>
    <summary>{v.specialty} · {when(v.scheduledAt)}</summary>
    <p>{v.doctorName} · {v.status||'Past visit'}</p>
    {v.prepTasks?.map(t=><p key={t.id}>{t.completed?'Done':'Open'} · {t.title}</p>)}
    {v.doctorQuestions?.map(q=><p key={q.id}>{q.question}</p>)}
   </details>)}
  </div>
 </Modal></>}
 </div>
 {visit?<div className="stack grow">
 <div className="surface grow"><Tasks editor={full?editPrep:undefined} title="Visit checklist" items={tasks} mode="ring" toggle={t=>change(path+'/tasks/'+t.id,{completed:!t.completed},c=>{c.visits.find(v=>v.id===visit.id)!.prepTasks!.find(i=>i.id===t.id)!.completed=!t.completed},'PATCH','')}/>
 {full&&<div className="row flex-wrap mt-2"><Button variant="ghost" size="sm" onClick={()=>setForm('Add a task')}><Plus/>Add a task</Button><Button variant="soft" size="sm" disabled={busy} onClick={()=>change(path+'/generate-prep',{},c=>{const target=c.visits.find(v=>v.id===visit.id)!;(target.doctorQuestions??=[]).push({id:uid(),question:'Review recent blood pressure trends',asked:false,sourceAgentId:'nori',rationale:'Suggested from recent check-ins.'})},'POST','Prep updated with Milo')}><Sparkles/>Refresh prep</Button></div>}</div>
 {full?<div className="surface"><h3>Questions for your doctor</h3>{questions.length===0&&<p>No questions yet.</p>}{questions.map(q=><label key={q.id} className="row list-item"><input type="checkbox" aria-label={'Asked '+q.question} checked={q.asked} disabled={busy} onChange={()=>change(path+'/questions/'+q.id,{asked:!q.asked},c=>{c.visits.find(v=>v.id===visit.id)!.doctorQuestions!.find(i=>i.id===q.id)!.asked=!q.asked},'PATCH')}/><span className="grow">{q.question}{q.sourceAgentId==='nori'&&<small>From Nori{q.rationale?' · '+q.rationale:''}</small>}</span></label>)}</div>:<button className="question row" onClick={open}><MessageCircle/><span className="truncate">{questions.at(-1)?.question||'Plan what to ask your doctor'}</span></button>}
 <Button variant={full?'default':'outline'} onClick={ask}><Plus/>Add a question</Button></div>:!full&&<Button onClick={()=>add(dateKey(day(1)))}>Schedule a visit</Button>}
 <Modal title={form} open={!!form} onOpenChange={v=>{if(!v)setForm('')}}><form className="stack" onSubmit={async e=>{
 e.preventDefault()
 const fd=new FormData(e.currentTarget)
 const get=(k:string)=>String(fd.get(k)||'').trim()
 const value=get('value')
 let saved=false
 if(form==='Schedule a visit'){
 const scheduledAt=new Date(get('date')+'T'+get('time')).toISOString()
 const body={title:get('visit'),specialty:get('visit'),doctorName:get('doctor'),location:get('location'),scheduledAt}
 const key=uid()
 saved=await change('milo/appointments',body,c=>{c.visits.push(sampleVisit(key,body.specialty,body.doctorName,scheduledAt,body.location));c.visits.sort((a,b)=>a.scheduledAt.localeCompare(b.scheduledAt))})
 if(saved){
  const savedVisit=client.getQueryData<Care>(['care'])?.visits.find(v=>
    v.scheduledAt===scheduledAt&&v.doctorName===body.doctorName&&v.specialty===body.specialty
  )
  pick(savedVisit?.id||key)
 }
 }else if(visit&&value){
 const question=form==='Add a question'
 saved=await change(path+(question?'/questions':'/tasks'),question?{question:value}:{title:value},c=>{
 const target=c.visits.find(v=>v.id===visit.id)!
 if(question)(target.doctorQuestions??=[]).push({id:uid(),question:value,asked:false})
 else (target.prepTasks??=[]).push({id:uid(),title:value,completed:false})
 })
 }
 if(saved)setForm('')
 }}>
 {form==='Schedule a visit'?<><label>Visit type<input required name="visit" maxLength={120} placeholder="Cardiology"/></label><label>Doctor<input required maxLength={120} name="doctor"/></label><label>Location<input name="location" maxLength={160}/></label><label>Date<input type="date" name="date" required defaultValue={date} min={dateKey(day())}/></label><label>Time<input type="time" name="time" required defaultValue="10:00"/></label></>:<label>{form==='Add a task'?'Task':'What would you like to ask?'}<textarea name="value" required maxLength={form==='Add a task'?200:500}/></label>}
 <Button disabled={busy}>Save</Button></form></Modal></>
}
