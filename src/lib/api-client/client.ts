import type {AgentId,AgentMessage, DashboardOverview,FullProfileBundle,LunaDashboard,MiloDashboard,NoriDashboard} from '@/contracts'
import type { Care } from './models'
import {preferredMode,modeKey} from './mode'

export class ApiError extends Error{
 constructor(public status:number,message:string){super(message)}
}
export async function api<T=unknown>(path:string,body?:unknown,method=body===undefined?'GET':'POST'):Promise<T>{
 const form=body instanceof FormData
 const res=await fetch('/api/'+path,{method,cache:'no-store',headers:form?{}:{'Content-Type':'application/json'},body:form?body:JSON.stringify(body)})
 const result=await res.json().catch(()=>null)
 if (!res.ok || !result || typeof result !== 'object' || !('data' in result)) {
   const message = res.status === 401 && !path.startsWith('family/')
     ? 'Please sign in to Kinavi again.'
     : result?.error?.message || 'Could not reach Kinavi. Please try again.'
   throw new ApiError(res.status, message)
 }
 return result.data
}
async function messages(id:string){
 const data=await api<AgentMessage[]>('agents/'+id+'/messages')
 return data.filter(m=>m.role==='assistant'||m.role==='user').sort((a,b)=>a.createdAt.localeCompare(b.createdAt))
}
export async function synthesizeVoice(text:string,agentId:AgentId,speed=0.95):Promise<string|null>{
 const res=await fetch('/api/voice/synthesize',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:text.slice(0,2000),agentId,speed})})
 if(!res.ok)return null
 const blob=await res.blob()
 return blob.size?URL.createObjectURL(blob):null
}
export async function loadCare():Promise<Care>{
 const mode=preferredMode()
 if(mode==='demo')return (await import('./sample')).sampleCare()
 let overview:DashboardOverview
 try{overview=await api<DashboardOverview>('overview')}catch(e){
 if(e instanceof ApiError && e.status===401 && !mode && location.pathname==='/dashboard'){
   return (await import('./sample')).sampleCare()
 }
 throw e
 }
 localStorage.setItem(modeKey,'real')
 const [profile,milo,luna,nori,m,l,n]=await Promise.all([api<FullProfileBundle>('profile'),api<MiloDashboard>('milo/dashboard'),api<LunaDashboard>('luna/dashboard'),api<NoriDashboard>('nori/dashboard?range=30d'),messages('milo'),messages('luna'),messages('nori')])
 const active=luna.activeConsultation
 return {demo:false,syncUpdatedAt:overview.sync.updatedAt,person:{...profile.profile,preferredName:overview.patient.preferredName},medicines:profile.medications.filter(m=>m.status==='active').map(m=>m.name),allergies:profile.allergies.map(a=>a.allergen),
 visits:milo.upcomingAppointments,pastVisits:milo.pastAppointments,sessions:active?[active,...luna.consultations.filter(s=>s.id!==active.id)]:luna.consultations,activeCarePlan:luna.activeCarePlan,tasks:nori.routineTasks,checks:nori.recentCheckIns,charts:nori.charts,threads:{milo:m,luna:l,nori:n}}
}
