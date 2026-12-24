import type {AgentId, Appointment, CarePlan, Consultation, DailyCheckIn, HealthChartsResponse, MedicationReview, RoutineTask, AgentMessage, PatientProfile, DoctorQuestion, PrepTask,TranscriptSegment} from '@/contracts'

export const companions = {
 milo:{name:'Milo',role:'Visit planner',badge:'Appointments'},
 luna:{name:'Luna',role:'Visit notes & medicines',badge:'Visit notes & medicines'},
 nori:{name:'Nori',role:'Daily check-in',badge:'Daily check-ins'}
} as const
export const agents=Object.keys(companions) as AgentId[]
export type Task=Pick<RoutineTask,'id'|'title'|'completed'|'scheduledLabel'|'category'>&{scheduledTime?:string}
export type Visit=Pick<Appointment,'id'|'specialty'|'scheduledAt'|'doctorName'|'location'> & {
 status?:Appointment['status']
 prepTasks?:Pick<PrepTask,'id'|'title'|'completed'>[]
 doctorQuestions?:(Pick<DoctorQuestion,'id'|'question'|'asked'>&{rationale?:string|null;sourceAgentId?:AgentId|null})[]
}
export type Review=Pick<MedicationReview,'id'|'extractedMedicationName'|'extractedDosage'|'safetyDisclaimer'|'potentialConcerns'|'checklist'|'openFdaReferences'|'uncertaintyStatement'>
export type Session=Pick<Consultation,'id'|'title'|'doctorName'|'recordedAt'|'status'|'durationSeconds'|'playbackUrl'|'summary'|'highlights'|'isActiveCarePlanSource'> & {
 actionItems?:Consultation['actionItems']
 medicationReviews?:Review[]
 transcriptSegments?:Pick<TranscriptSegment,'speaker'|'text'|'startSeconds'>[]
}
export type Chat=Pick<AgentMessage,'role'|'content'>&{id?:string;createdAt?:string;chart?:boolean}
export type Care={
 demo:boolean
 syncUpdatedAt?:string
 person:Pick<PatientProfile,'preferredName'|'existingConditions'|'onboardingCompleted'|'healthPreferences'>
 medicines:string[]
 allergies:string[]
 visits:Visit[]
 pastVisits:Visit[]
 sessions:Session[]
 activeCarePlan:Pick<CarePlan,'id'|'consultationId'|'title'|'summary'>|null
 tasks:Task[]
 checks:(Pick<DailyCheckIn,'id'|'createdAt'|'mood'|'summary'|'notes'>&{audioRecordingId?:string|null})[]
 charts:HealthChartsResponse
 threads:Record<AgentId,Chat[]>
}
export const dateKey=(date:Date)=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
export function day(offset=0,hour=12,base=new Date()){const d=new Date(base);d.setDate(d.getDate()+offset);d.setHours(hour,0,0,0);return d}
export const shortDate=(s:string|Date)=>new Date(s).toLocaleDateString('en-US',{month:'short',day:'numeric'})
export const time=(s:string|Date)=>new Date(s).toLocaleTimeString('en-US',{hour:'numeric',minute:new Date(s).getMinutes()?'2-digit':undefined})
export function when(s:string){
 const key=dateKey(new Date(s))
 return (key===dateKey(day(1))?'Tomorrow':key===dateKey(day())?'Today':shortDate(s))+', '+time(s)
}
export const elapsed=(t:number)=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':')
export const count=(tasks:{completed:boolean}[])=>tasks.filter(t=>t.completed).length
export const sleepTime=(n:number)=>Math.floor(n/60)+'h '+n%60+'m'
export const uid=()=>crypto.randomUUID()
