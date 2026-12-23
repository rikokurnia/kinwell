import {motion} from 'motion/react'
import {Heart,Moon,Footprints} from 'lucide-react'
import {useId} from 'react'
import {Area,AreaChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import type {HealthChartsResponse} from '@/contracts'
import {count,sleepTime} from '@/lib/api-client/models'
import {useCare} from '@/hooks/use-care'
import {IconArt} from './companions'

export function Gauge({done,total}:{done:number;total:number}){
 const id=useId()
 return <div className="gauge">
 <svg viewBox="0 0 268 112" aria-hidden><defs><linearGradient id={id} x1="0" y1="1" x2="1" y2="0"><stop stopColor="#39abff"/><stop offset=".45" stopColor="#25d9fc"/><stop offset=".86" stopColor="#57f2b6"/></linearGradient></defs>
 <path d="M12 101 C48 -19 220 -19 256 101" stroke="#e3e5e9" strokeWidth={18} strokeLinecap="round" fill="none"/>
 {!!done&&<motion.path d="M12 101 C48 -19 220 -19 256 101" pathLength={100} strokeDasharray="100 101" initial={{strokeDashoffset:100}} animate={{strokeDashoffset:100-100*done/(total||1)}} transition={{duration:.9,ease:'easeOut'}} stroke={'url(#'+id+')'} strokeWidth={18} strokeLinecap="round" fill="none"/>}</svg>
 <div><strong>{done} of {total}</strong><span className="desktop-only">Daily tasks</span><span className="mobile-only">tasks done</span></div></div>
}
export function Bars({values,labels}:{values:number[];labels?:string[]}){
 const min=Math.min(...values)*.65,max=Math.max(...values)
 return <div className="bars">{values.map((v,i)=><div key={i}><motion.i initial={{scaleY:0}} animate={{scaleY:1}} transition={{duration:.4,delay:.07*i}} style={{height:((v-min)/(max-min||1)*100)+'%'}}/>{labels&&<small>{labels[i]}</small>}</div>)}</div>
}
function Pulse({values}:{values:number[]}){
 const min=Math.min(...values),max=Math.max(...values),id=useId()
 const p=values.map((v,i)=>[5+i*106/(values.length-1||1),23-(v-min)/(max-min||1)*18])
 if(!p.length)return null
 return <svg viewBox="0 0 116 46" className="spark"><defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ff5a60" stopOpacity=".42"/><stop offset="1" stopColor="#ff7777" stopOpacity="0"/></linearGradient></defs><polygon points={p.join(' ')+' 111,46 5,46'} fill={'url(#'+id+')'}/><motion.polyline initial={{pathLength:0}} animate={{pathLength:1}} transition={{duration:.8}} points={p.join(' ')} stroke="#ff313c" strokeWidth={3} fill="none"/>{p.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={3} fill="white" stroke="#ff242f" strokeWidth={2}/>)}</svg>
}
export function Metrics({open}:{open:()=>void}){
 const {care:{charts:c,tasks}}=useCare()
 return <section className="metrics panel"><h2 className="mobile-only">Today’s routine</h2><button onClick={open}><Gauge done={count(tasks)} total={tasks.length}/></button>
 <button className="metric pulse" onClick={open}><div><span className="symbol"><Heart/></span>Heart rate<strong>{c.heartRate.latest??'—'} <small>bpm</small></strong></div><Pulse values={c.heartRate.points.slice(-6).map(d=>d.value)}/></button>
 <button className="metric sleep" onClick={open}><div><span className="symbol"><Moon/></span>Sleep<strong>{c.sleep.latestMinutes==null?'—':sleepTime(c.sleep.latestMinutes)}</strong></div><Bars values={c.sleep.points.slice(-6).map(d=>d.minutes)}/></button>
 <button className="metric walks" onClick={open}><div><span className="symbol"><Footprints/></span>Steps<strong>{c.steps.latest?.toLocaleString('en-US')??'—'}</strong></div><Bars values={c.steps.points.slice(-6).map(d=>d.value)}/></button></section>
}
export function Pressure({bp,range,setRange}:{bp:HealthChartsResponse['bloodPressure'];range:number;setRange:(r:number)=>void}){
 const id=useId(),points=bp.points.slice(-range)
 return <div className="surface pressure"><div className="row spread"><h3 className="row"><Heart color="#00be74"/>Blood pressure</h3><b>{bp.latest?bp.latest.systolic+'/'+bp.latest.diastolic:'—'}<small>mmHg</small></b><select aria-label="Blood pressure range" value={range} onChange={e=>setRange(+e.target.value)}>{[7,14,30].map(n=><option key={n} value={n}>{n} days</option>)}</select></div>
 {points.length?<><div className="bpchart"><ResponsiveContainer width="100%" height="100%" minWidth={1}><AreaChart data={points} margin={{left:-28,right:12,top:8,bottom:0}}>
 <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#57a8ff" stopOpacity=".55"/><stop offset="1" stopColor="#b2dfff" stopOpacity=".05"/></linearGradient></defs><CartesianGrid vertical={false} stroke="#cad9f4" strokeDasharray="3 3"/>
 <XAxis dataKey="date" tickFormatter={x=>String(Number(x.slice(-2)))} axisLine={false} tickLine={false} minTickGap={8} height={23}/><YAxis domain={[(n:number)=>Math.floor((n-4)/10)*10,(n:number)=>Math.ceil((n+4)/10)*10]} tickCount={7} interval={0} axisLine={false} tickLine={false}/><Tooltip contentStyle={{borderRadius:14}}/>
 {['systolic','diastolic'].map((k,i)=><Area key={k} type="monotone" dataKey={k} name={i?'Diastolic':'Systolic'} stroke={i?'#00ce78':'#124bff'} strokeWidth={3} dot={range===7?{fill:'white',r:4,strokeWidth:2}:false} fill={i?'transparent':'url(#'+id+')'} fillOpacity={1} animationDuration={650}/>)}</AreaChart></ResponsiveContainer></div><div className="legend row"><i/>Systolic<i/>Diastolic</div></>:<p>No readings yet. Add one at check-in.</p>}</div>
}
export function SleepStrip({charts}:{charts:HealthChartsResponse}){return <div className="surface row sleep strip"><IconArt id="moon" size={40}/><h3>Sleep</h3><b>{charts.sleep.latestFormatted||'—'}</b><Bars values={charts.sleep.points.slice(-7).map(p=>p.minutes)}/></div>}
