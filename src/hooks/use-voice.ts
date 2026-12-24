import {useState, useRef, useEffect} from 'react'
import type {AudioRecording, AudioPurpose, CreateDailyCheckInInput} from '@/contracts'
import {api} from '@/lib/api-client/client'
import {useCare} from './use-care'

export type Clip = {blob:Blob; seconds:number; url:string}
export type VoiceDraft = Pick<CreateDailyCheckInInput,'mood'|'measurements'> & {
  text:string
  segments?:{startSeconds:number;endSeconds:number;text:string;speaker:string}[]
  summary?:string
  actionItems?:string[]
}

function audioForm(clip:Clip,purpose:AudioPurpose){
  const data=new FormData()
  data.set('file',clip.blob,'voice.'+(clip.blob.type.includes('mp4')?'mp4':'webm'))
  data.set('durationSeconds',String(clip.seconds))
  data.set('purpose',purpose)
  return data
}

export function upload(clip:Clip,purpose:AudioPurpose){
  return api<AudioRecording>('voice/upload',audioForm(clip,purpose))
}

export function useRecorder(purpose:AudioPurpose,onDraft:(draft:VoiceDraft)=>void){
  const {care}=useCare()
  const [clip,setClip]=useState<Clip>()
  const [recording,record]=useState(false)
  const [seconds,tick]=useState(0)
  const [error,warn]=useState('')
  const [pending,wait]=useState(false)
  const [interpreting,interpret]=useState(false)
  const mounted=useRef(false)
  const recorder=useRef<MediaRecorder|null>(null)
  const callback=useRef(onDraft)
  const limit=care.demo?60:600
  useEffect(()=>{callback.current=onDraft},[onDraft])
  useEffect(()=>{
    mounted.current=true
    return ()=>{
      mounted.current=false
      recorder.current?.stream.getTracks().forEach(t=>t.stop())
    }
  },[])
  useEffect(()=>()=>{if(clip)URL.revokeObjectURL(clip.url)},[clip])
  useEffect(()=>{
    if(!recording)return
    const timer=setInterval(()=>tick(v=>v+1),1000)
    return ()=>clearInterval(timer)
  },[recording])

  async function analyze(audio:Clip){
    warn('')
    interpret(true)
    try{
      const draft=await api<VoiceDraft>(care.demo?'voice/demo':'voice/interpret',audioForm(audio,purpose))
      if(mounted.current)callback.current(draft)
    }catch(e){
      if(mounted.current)warn(e instanceof Error?e.message:'Please try recording again.')
    }finally{
      if(mounted.current)interpret(false)
    }
  }

  async function toggle(){
    if(pending||interpreting)return
    if(recording){
      if(recorder.current?.state==='recording')recorder.current.stop()
      return
    }
    wait(true)
    warn('')
    let stream:MediaStream|undefined
    try{
      stream=await navigator.mediaDevices.getUserMedia({audio:true})
      if(!mounted.current){stream.getTracks().forEach(t=>t.stop());return}
      const device=new MediaRecorder(stream,{audioBitsPerSecond:32000})
      recorder.current=device
      const parts:Blob[]=[]
      const start=Date.now()
      let failed=false
      const timer=setTimeout(()=>{
        if(device.state==='recording')device.stop()
      },limit*1000)
      device.ondataavailable=e=>{if(e.data.size)parts.push(e.data)}
      device.onerror=()=>{
        failed=true
        clearTimeout(timer)
        device.stream.getTracks().forEach(t=>t.stop())
        warn('Recording stopped unexpectedly. Please try again.')
        record(false)
      }
      device.onstop=()=>{
        clearTimeout(timer)
        device.stream.getTracks().forEach(t=>t.stop())
        if(!mounted.current||failed)return
        record(false)
        const blob=new Blob(parts,{type:device.mimeType||parts[0]?.type||'audio/webm'})
        if(!blob.size){warn('No sound was captured. Please try again.');return}
        const audio={blob,seconds:Math.min(limit,Math.max(1,Math.round((Date.now()-start)/1000))),url:URL.createObjectURL(blob)}
        setClip(audio)
        void analyze(audio)
      }
      device.start()
      tick(0)
      record(true)
    }catch{
      stream?.getTracks().forEach(t=>t.stop())
      warn('Microphone unavailable. Allow microphone access or type instead.')
    }finally{wait(false)}
  }
  return {clip,recording,toggle,error,seconds,limit,pending:pending||interpreting,interpreting,
    retry:()=>clip&&analyze(clip),discard:()=>{warn('');setClip(undefined)}}
}

export function useDictation(onText:(value:string)=>void){
  const mic=useRecorder('agent_voice',draft=>onText(draft.text))
  return {listening:mic.recording,toggle:mic.toggle,warning:mic.error,pending:mic.pending,seconds:mic.seconds}
}
