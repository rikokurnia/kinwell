import {Mic,Square} from 'lucide-react'
import {useDictation,useRecorder} from '@/hooks/use-voice'
import {elapsed} from '@/lib/api-client/models'
import {Effect} from './companions'
import {Button} from './ui/button'

export function Dictate({onText}:{onText:(text:string)=>void}){
 const voice=useDictation(onText)
 return <><Button type="button" size="icon" variant="ghost" disabled={voice.pending}
  aria-label={voice.listening?'Stop listening':'Speak'} onClick={voice.toggle}>
  {voice.listening?<Square/>:voice.pending?<Effect name="thinking"/>:<Mic/>}
 </Button>{voice.warning&&<small role="alert">{voice.warning}</small>}</>
}

export function Recorder({voice}:{voice:ReturnType<typeof useRecorder>}){
 return <div className="stack">
  <Button type="button" variant="soft" disabled={voice.pending} onClick={voice.toggle}>
   {voice.recording?<><Square fill="currentColor"/>Stop · {elapsed(voice.seconds)}<Effect name="listening"/></>:
    <><Mic/>{voice.interpreting?'Listening back…':voice.clip?'Record again':'Start recording'}</>}
  </Button>
  <small role="status">{voice.interpreting?'Preparing an English transcript for review.':
   voice.clip&&!voice.recording&&!voice.error?'Check the transcript before saving.':
   'English · Up to '+voice.limit/60+' min. Gemini processes the audio when you stop.'}</small>
  {voice.error&&<p role="alert">{voice.error}</p>}
  {voice.clip&&!voice.recording&&<>
   <audio controls className="w-full" src={voice.clip.url}/>
   <div className="row">
    {voice.error&&<Button type="button" variant="soft" disabled={voice.pending} onClick={voice.retry}>Retry</Button>}
    <Button type="button" variant="ghost" disabled={voice.pending} onClick={voice.discard}>Remove audio</Button>
   </div>
  </>}
 </div>
}
