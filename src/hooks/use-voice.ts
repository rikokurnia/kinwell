import {useState,useRef,useEffect} from 'react'
import type {AudioRecording,AudioPurpose,TranscribeAudioResponse} from '@/contracts'
import {api} from '@/lib/api-client/client'

type Recognition={lang:string;start:()=>void;stop:()=>void;onresult:(e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void;onerror:()=>void;onend:()=>void}
export function useDictation(onText:(value:string)=>void){
 const ref=useRef<Recognition|null>(null)
 const [listening,listen]=useState(false)
 const [warning,warn]=useState('')
 useEffect(()=>()=>{ref.current?.stop();ref.current=null},[])
 function toggle(){
 if(listening){ref.current?.stop();return}
 const w=window as Window & {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition}
 const Speech=w.SpeechRecognition||w.webkitSpeechRecognition
 const unavailable=()=>{listen(false);warn('Voice input is unavailable. You can still type here.')}
 if(!Speech)return unavailable()
 try{const rec=new Speech();ref.current=rec;rec.lang='en-US';rec.onresult=e=>{if(ref.current===rec)onText(e.results[0][0].transcript)}
 rec.onerror=unavailable;rec.onend=()=>listen(false);warn('');rec.start();listen(true)}catch{unavailable()}
 }
 return {listening,toggle,warning}
}
export type Clip={blob:Blob;seconds:number;url:string}
export function useRecorder(){
 const [clip,setClip]=useState<Clip>()
 const [recording,record]=useState(false)
 const [seconds,tick]=useState(0)
 const [error,warn]=useState('')
 const [pending,wait]=useState(false)
 const mounted=useRef(false)
 const ref=useRef<MediaRecorder|null>(null)
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;ref.current?.stream.getTracks().forEach(t=>t.stop())}},[])
 useEffect(()=>{if(!recording)return;const id=setInterval(()=>tick(v=>v+1),1000);return ()=>clearInterval(id)},[recording])
 async function toggle(){
 if(recording){ref.current?.stop();return}
 wait(true);warn('')
 let stream:MediaStream|undefined
 try{
 stream=await navigator.mediaDevices.getUserMedia({audio:true})
 if(!mounted.current){stream.getTracks().forEach(t=>t.stop());return}
 const recorder=new MediaRecorder(stream)
 ref.current=recorder
 const parts:Blob[]=[]
 const start=Date.now()
 recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
 recorder.onstop=()=>{
 recorder.stream.getTracks().forEach(t=>t.stop())
 if(!mounted.current)return
 record(false)
 const blob=new Blob(parts,{type:recorder.mimeType})
 if(!blob.size){warn('No sound was captured. Please try again.');return}
 setClip({blob,seconds:Math.max(1,Math.round((Date.now()-start)/1000)),url:URL.createObjectURL(blob)})
 }
 recorder.onerror=()=>{warn('Recording stopped unexpectedly.');recorder.stream.getTracks().forEach(t=>t.stop());record(false)}
 recorder.start();tick(0);record(true)
 }catch{stream?.getTracks().forEach(t=>t.stop());warn('Microphone unavailable. Allow microphone access or enter notes below.')}
 finally{wait(false)}
 }
 return {clip,recording,toggle,error,seconds,pending}
}
export async function upload(clip:Clip,purpose:AudioPurpose){
 const data=new FormData()
 data.set('file',clip.blob,'voice.'+(clip.blob.type.includes('mp4')?'mp4':'webm'))
 data.set('durationSeconds',String(clip.seconds));data.set('purpose',purpose)
 return api<AudioRecording>('voice/upload',data)
}
export async function transcribe(clip:Clip,purpose:AudioPurpose){
 const audio=await upload(clip,purpose)
 return api<TranscribeAudioResponse>('voice/transcribe',{audioRecordingId:audio.id})
}
