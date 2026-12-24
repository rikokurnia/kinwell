import {useState} from 'react'
import {useQueryClient} from '@tanstack/react-query'
import {useRecorder,upload,type VoiceDraft} from '@/hooks/use-voice'
import {useCare} from '@/hooks/use-care'
import {api} from '@/lib/api-client/client'
import {uid,type Session} from '@/lib/api-client/models'
import {Recorder} from './voice'
import {Button} from './ui/button'
export function ConsultationForm({close}:{close:()=>void}){
 const {care,change}=useCare()
 const [notes,setNotes]=useState('')
 const [analysis,setAnalysis]=useState<VoiceDraft>()
 const voice=useRecorder('consultation',result=>{
   setAnalysis(result)
   setNotes(result.text)
 })
 const [uploaded,setUploaded]=useState<{url:string;id:string}>()
 const query=useQueryClient()
 const [busy,setBusy]=useState(false)
 const [error,warn]=useState('')
 const [draft,setDraft]=useState<string>()
 return <form className="stack" onSubmit={async e=>{
 e.preventDefault();warn('')
 const data=new FormData(e.currentTarget)
 const title=String(data.get('title')).trim()
 const transcript=notes.trim()
 const clip=voice.clip
 if(!title||!transcript)return warn('Add a title and review the transcript or type your notes.')
 setBusy(true)
 try{
 if(care.demo){
 await change('',{},c=>{
 c.sessions.forEach(s=>{if(s.status==='active'){s.status='archived';s.isActiveCarePlanSource=false}})
 c.sessions.unshift({id:uid(),title,doctorName:null,status:'active',isActiveCarePlanSource:true,recordedAt:new Date().toISOString(),durationSeconds:clip?.seconds||0,playbackUrl:clip?URL.createObjectURL(clip.blob):null,highlights:[],summary:(analysis?.text===notes&&analysis.summary)||notes,transcriptSegments:notes?[{startSeconds:0,speaker:'Your notes',text:notes}]:[]})})
 }else{
 let id=draft
 if(!id){
 const recordingId=clip?(uploaded?.url===clip.url?uploaded.id:(await upload(clip,'consultation')).id):undefined
 if(clip&&recordingId)setUploaded({url:clip.url,id:recordingId})
 const s=await api<Session>('luna/consultations',{title,durationSeconds:clip?.seconds||0,audioRecordingId:recordingId,status:'processing'})
 id=s.id;setDraft(id)
 }
 const segments=clip&&analysis?.text===notes?analysis.segments:undefined
 await api('luna/consultations/'+id+'/process',{
   transcriptSegments:segments?.length?segments:[{
     text:transcript,speaker:clip?'Recording':'Visit notes',startSeconds:0,endSeconds:clip?.seconds||0
   }],
   activateAsCarePlan:false
 })
 await query.invalidateQueries({queryKey:['care']})
 }
 close()
 }catch(err){warn(err instanceof Error?err.message:'Could not save the consultation.')}
 finally{setBusy(false)}
 }}>
 <label>Visit title<input name="title" readOnly={!!draft} maxLength={180} required placeholder="Cardiology follow-up"/></label>
 {!draft&&<><p>Ask everyone’s permission before recording.</p><fieldset disabled={busy}><Recorder voice={voice}/></fieldset></>}
 <label>Transcript or visit notes<textarea name="notes" value={notes} disabled={voice.pending||busy} rows={5} onChange={e=>setNotes(e.target.value)} maxLength={50000} placeholder="What did you discuss?"/></label>
 {analysis?.summary&&voice.clip&&analysis.text===notes&&<div className="surface stack"><b>Luna’s draft summary</b>
  <p>{analysis.summary}</p>
  {analysis.actionItems?.map((item,i)=><p key={i}>• {item}</p>)}
 </div>}
 {care.demo&&<small>Use sample details only. Demo visits reset on refresh.</small>}
 {error&&<p role="alert">{error}</p>}
 <Button disabled={busy||voice.pending||voice.recording}>{busy?'Processing…':draft?'Retry processing':'Save consultation'}</Button></form>
}
