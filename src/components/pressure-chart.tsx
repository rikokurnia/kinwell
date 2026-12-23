'use client'
import {Heart} from 'lucide-react'
import {useId} from 'react'
import {Area,AreaChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts'
import type {HealthChartsResponse} from '@/contracts'

export default function Pressure({bp,range,setRange}:{bp:HealthChartsResponse['bloodPressure'];range:number;setRange:(r:number)=>void}){
 const id=useId(),points=bp.points.slice(-range)
 return <div className="surface pressure"><div className="row spread"><h3 className="row"><Heart color="#00be74"/>Blood pressure</h3><b>{bp.latest?bp.latest.systolic+'/'+bp.latest.diastolic:'—'}<small>mmHg</small></b><select aria-label="Blood pressure range" value={range} onChange={e=>setRange(+e.target.value)}>{[7,14,30].map(n=><option key={n} value={n}>{n} days</option>)}</select></div>
 {points.length?<><div className="bpchart"><ResponsiveContainer width="100%" height="100%" minWidth={1}><AreaChart data={points} margin={{left:-28,right:12,top:8,bottom:0}}>
 <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#57a8ff" stopOpacity=".55"/><stop offset="1" stopColor="#b2dfff" stopOpacity=".05"/></linearGradient></defs><CartesianGrid vertical={false} stroke="#cad9f4" strokeDasharray="3 3"/>
 <XAxis dataKey="date" tickFormatter={x=>String(Number(x.slice(-2)))} axisLine={false} tickLine={false} minTickGap={8} height={23}/><YAxis domain={[(n:number)=>Math.floor((n-4)/10)*10,(n:number)=>Math.ceil((n+4)/10)*10]} tickCount={7} interval={0} axisLine={false} tickLine={false}/><Tooltip contentStyle={{borderRadius:14}}/>
 {['systolic','diastolic'].map((k,i)=><Area key={k} type="monotone" dataKey={k} name={i?'Diastolic':'Systolic'} stroke={i?'#00ce78':'#124bff'} strokeWidth={3} dot={range===7?{fill:'white',r:4,strokeWidth:2}:false} fill={i?'transparent':'url(#'+id+')'} fillOpacity={1} animationDuration={450}/>)}</AreaChart></ResponsiveContainer></div><div className="legend row"><i/>Systolic<i/>Diastolic</div></>:<p>No readings yet. Add one at check-in.</p>}</div>
}
