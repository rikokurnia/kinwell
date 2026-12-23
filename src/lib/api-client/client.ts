import type {AgentMessage, DashboardOverview,FullProfileBundle,LunaDashboard,MiloDashboard,NoriDashboard} from '@/contracts'
import type { Care } from './models'
import {sampleCare} from './sample'

export class ApiError extends Error{
 constructor(public status:number,message:string){super(message)}
}
export async function api<T=unknown>(path:string,body?:unknown,method=body===undefined?'GET':'POST'):Promise<T>{
 const form=body instanceof FormData
 const res=await fetch('/api/'+path,{method,cache:'no-store',headers:form?{}:{'Content-Type':'application/json'},body:form?body:JSON.stringify(body)})
 const result=await res.json().catch(()=>null)
 if(!res.ok||!result||!('data' in result))throw new ApiError(res.status,result?.error?.message||'Could not reach Kinwell. Please try again.')
 return result.data
}
async function messages(id:string){
 const data=await api<AgentMessage[]>('agents/'+id+'/messages')
 return data.filter(m=>m.role==='assistant'||m.role==='user').sort((a,b)=>a.createdAt.localeCompare(b.createdAt))
}
export async function loadCare():Promise<Care>{
 let overview:DashboardOverview
 try{overview=await api<DashboardOverview>('overview')}catch(e){
 if(e instanceof ApiError&&[401,404].includes(e.status)&&!sessionStorage.getItem('kinwell-signed-in'))return sampleCare()
 throw e
 }
 const [profile,milo,luna,nori,m,l,n]=await Promise.all([api<FullProfileBundle>('profile'),api<MiloDashboard>('milo/dashboard'),api<LunaDashboard>('luna/dashboard'),api<NoriDashboard>('nori/dashboard?range=30d'),messages('milo'),messages('luna'),messages('nori')])
 const active=luna.activeConsultation
 return {demo:false,person:{...profile.profile,preferredName:overview.patient.preferredName},medicines:profile.medications.filter(m=>m.status==='active').map(m=>m.name),
 visits:milo.upcomingAppointments,sessions:active?[active,...luna.consultations.filter(s=>s.id!==active.id)]:luna.consultations,tasks:nori.routineTasks,checks:nori.recentCheckIns,charts:nori.charts,threads:{milo:m,luna:l,nori:n}}
}
