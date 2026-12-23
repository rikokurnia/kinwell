import {Mic,Square} from 'lucide-react'
import {useDictation,useRecorder} from '@/hooks/use-voice'
import {elapsed} from '@/lib/api-client/models'
import {Effect} from './companions'
import {Button} from './ui/button'
export function Dictate({onText}:{onText:(text:string)=>void}){
 const voice=useDictation(onText)
 return <><Button type="button" size="icon" variant="ghost" aria-label={voice.listening?'Stop listening':'Speak'} onClick={voice.toggle}>{voice.listening?<Effect name="listening"/>:<Mic/>}</Button>{voice.warning&&<small role="alert">{voice.warning}</small>}</>
}
export function Recorder({voice}:{voice:ReturnType<typeof useRecorder>}){
 return <><Button type="button" variant="soft" disabled={voice.pending} onClick={voice.toggle}>{voice.recording?<><Square fill="currentColor"/>Stop · {elapsed(voice.seconds)}<Effect name="listening"/></>:<><Mic/>{voice.clip?'Record again':'Start recording'}</>}</Button>
 {voice.error&&<p role="alert">{voice.error}</p>}{voice.clip&&!voice.recording&&<audio controls className="w-full" src={voice.clip.url}/>}</>
}
