import {useState} from 'react'
import {useQueryClient} from '@tanstack/react-query'
import {useRecorder,upload} from '@/hooks/use-voice'
import {useCare} from '@/hooks/use-care'
import {api} from '@/lib/api-client/client'
import {uid,type Session} from '@/lib/api-client/models'
import {Recorder} from './voice'
import {Button} from './ui/button'
export function ConsultationForm({close}:{close:()=>void}){
 const {care,change}=useCare()
 const voice=useRecorder()
 const query=useQueryClient()
 const [busy,setBusy]=useState(false)
 const [error,warn]=useState('')
 const [draft,setDraft]=useState<string>()
 return <form className="stack" onSubmit={async e=>{
 e.preventDefault();warn('')
 const data=new FormData(e.currentTarget)
 const title=String(data.get('title')).trim()
 const notes=String(data.get('notes')).trim()
 const clip=voice.clip
 if(!title||(!clip&&notes.length<10))return warn('Add a title and a recording or at least 10 characters of notes.')
 setBusy(true)
 try{
 if(care.demo){
 await change('',{},c=>{
 c.sessions.forEach(s=>{if(s.status==='active'){s.status='archived';s.isActiveCarePlanSource=false}})
 c.sessions.unshift({id:uid(),title,doctorName:null,status:'active',isActiveCarePlanSource:true,recordedAt:new Date().toISOString(),durationSeconds:clip?.seconds||0,playbackUrl:clip?.url||null,highlights:[],summary:notes||'Recording saved for this demo session.',transcriptSegments:notes?[{startSeconds:0,speaker:'Your notes',text:notes}]:[]})})
 }else{
 let id=draft
 if(!id){
 const recording=clip?await upload(clip,'consultation'):undefined
 const s=await api<Session>('luna/consultations',{title,durationSeconds:clip?.seconds||0,audioRecordingId:recording?.id,status:'processing'})
 id=s.id;setDraft(id)
 }
 await api('luna/consultations/'+id+'/process',{transcriptText:notes.length>=10?notes:undefined,activateAsCarePlan:false})
 await query.invalidateQueries({queryKey:['care']})
 }
 close()
 }catch(err){warn(err instanceof Error?err.message:'Could not save the consultation.')}
 finally{setBusy(false)}
 }}>
 <label>Visit title<input name="title" readOnly={!!draft} maxLength={180} required placeholder="Cardiology follow-up"/></label>
 {!draft&&<><p>Ask everyone’s permission before recording.</p><Recorder voice={voice}/></>}
 <label>Transcript or visit notes<textarea name="notes" maxLength={50000} placeholder="What did you discuss?"/></label>
 {care.demo&&<small>Demo recordings and notes stay in this tab until you refresh. Sign in for transcription and AI review.</small>}
 {error&&<p role="alert">{error}</p>}
 <Button disabled={busy||voice.pending||voice.recording}>{busy?'Processing…':draft?'Retry processing':'Save consultation'}</Button></form>
}
