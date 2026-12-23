'use client'
import {useRef,useState,useEffect} from 'react'
import {useWavesurfer} from '@wavesurfer/react'
import {Play,Pause} from 'lucide-react'
import {elapsed,shortDate,type Session} from '@/lib/api-client/models'
export default function Playback({session:s,full=false}:{session:Session;full?:boolean}){
 const ref=useRef<HTMLDivElement>(null)
 const [error,setError]=useState(false)
 const {wavesurfer,isReady,isPlaying,currentTime}=useWavesurfer({container:ref,url:s.playbackUrl||undefined,height:44,barWidth:4,barRadius:5,barGap:3,barMinHeight:4,waveColor:'#aa7bff',progressColor:'#6922ed',cursorWidth:0,normalize:true,dragToSeek:true})
 useEffect(()=>wavesurfer?.on('error',()=>setError(true)),[wavesurfer])
 const duration=wavesurfer?.getDuration()||s.durationSeconds
 function seek(t:number){if(isReady){wavesurfer?.setTime(t);wavesurfer?.play().catch(()=>setError(true))}}
 return <div className="playback"><h3>{full?s.title:'Last visit · '+shortDate(s.recordedAt)}</h3>
 {full&&<p>{shortDate(s.recordedAt)} · {s.doctorName||'Consultation'} · {elapsed(duration)}</p>}
 <div className="wave" hidden={!s.playbackUrl||error}>
 <button className="play" aria-label={isPlaying?'Pause recording':'Play recording'} disabled={!isReady} onClick={()=>wavesurfer?.playPause().catch(()=>setError(true))}>{isPlaying?<Pause fill="white"/>:<Play fill="white"/>}</button>
 <div ref={ref} className="min-w-0"/><div className="row"><span>{elapsed(currentTime)} / {elapsed(duration)}</span><input type="range" aria-label="Seek recording" min={0} step={.1} max={duration||1} value={currentTime} onChange={e=>wavesurfer?.setTime(+e.target.value)}/></div></div>
 {(!s.playbackUrl||error)&&<p>{error?'Audio could not load.':'No recording attached.'}</p>}
 <h3>Visit highlights</h3><div className="highlights">
 {s.highlights.slice(0,full?undefined:3).map((h,i)=><button key={i} disabled={!isReady} onClick={()=>seek(h.timestampSeconds)} className="row"><b>{h.timestampLabel}</b><span>{h.title}{full&&h.detail&&<small>{h.detail}</small>}</span></button>)}
 {!s.highlights.length&&<p>No highlights yet.</p>}</div>
 {full&&<details className="transcript"><summary>Full transcript</summary>{s.transcriptSegments?.length?s.transcriptSegments.map((t,i)=><div key={i}><button disabled={!isReady} onClick={()=>seek(t.startSeconds)}>{elapsed(t.startSeconds)} · {t.speaker}</button><p>{t.text}</p></div>):<p>The transcript is unavailable.</p>}</details>}</div>
}
