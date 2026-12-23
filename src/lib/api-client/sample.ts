import type { Care,Session,Visit } from './models'
import {dateKey,day,elapsed} from './models'
import type {AgentId, HealthChartsResponse} from '@/contracts'

export function sampleCharts():HealthChartsResponse{
 const days=Array.from({length:30},(_,i)=>({date:dateKey(day(i-29)),label:String(day(i-29).getDate())}))
 const series=(v:number[])=>days.map((d,i)=>({...d,value:v[(i+5)%7]}))
 const pressures=series([124,126,121,122,125,123,125]).map(({value,...d},i)=>({...d,systolic:value,diastolic:[78,81,80,82,79,80,80][(i+5)%7]}))
 return {range:'30d',bloodPressure:{latest:{systolic:125,diastolic:80,measuredAt:day(0,8).toISOString()},points:pressures},
 heartRate:{latest:72,unit:'bpm',points:series([68,71,68,72,70,71,72])},sleep:{latestMinutes:465,latestFormatted:'7h 45m',points:series([365,405,435,376,438,422,465]).map(({value,...d})=>({...d,minutes:value}))},steps:{latest:3240,points:series([1950,2280,2580,2860,3230,3650,3240])}}
}
export function sampleVisit(id:string,specialty:string,doctorName:string,scheduledAt:string,location:string,ready=false):Visit{
 return {id,specialty,doctorName,location,scheduledAt,prepTasks:['Pack insurance card','Save BP readings','Bring medication list','Confirm transport'].map((title,i)=>({id:String(i),title,completed:ready&&i<2})),doctorQuestions:ready?[{id:'1',question:'Ask about morning dizziness',asked:false,sourceAgentId:'nori',rationale:'From Nori morning check-in notes.'}]:[]}
}
function sampleSession(id:string,title:string,offset:number,doctorName:string):Session{
 const active=id==='1'
 const lines=["Thanks for bringing your blood pressure journal. How have you been feeling this week?", "A little dizzy some mornings. I wrote down my readings and the time of each one.", "Let's review your medication list together. Do you have the latest label with you?", "I have a photo of it. I'll check the dose with my pharmacist this afternoon.", "We'll look at your journal again at our next appointment. Please bring the label as well.", "I'll put a reminder in my calendar. Thank you."]
 const starts=[0,6.08,12.3,18.49,24.48,31]
 return {id,title,doctorName,recordedAt:day(offset).toISOString(),status:active?'active':'archived',durationSeconds:36,playbackUrl:'/assets/sample.wav',isActiveCarePlanSource:active,
 summary:active?'You discussed morning dizziness and your blood pressure journal. Check the dose with your pharmacist and bring the label to your follow-up.':'You brought your readings and discussed a medication label. Bring both to your next appointment.',
 actionItems:active?[{id:'a1',text:'Take morning medicines at 7 AM',category:'medication',dataSource:'doctor_confirmed',confirmationStatus:'confirmed_by_patient',forwardedToNori:true},{id:'a2',text:'Log blood pressure every morning at 8 AM',category:'measurement',dataSource:'doctor_confirmed',confirmationStatus:'confirmed_by_patient',forwardedToNori:true}]:[{id:'a3',text:'Bring blood pressure journal to next visit',category:'follow_up',dataSource:'doctor_confirmed',confirmationStatus:'confirmed_by_patient',forwardedToNori:false}],
 highlights:['Blood pressure','Medication review','Follow-up plan'].map((title,i)=>({timestampSeconds:starts[i*2],timestampLabel:elapsed(starts[i*2]),title,category:'general'})),
 transcriptSegments:lines.map((text,i)=>({speaker:i%2?'Alice':doctorName,text,startSeconds:starts[i]})),
 medicationReviews:[{id,extractedMedicationName:'Blood pressure medicine',extractedDosage:null,safetyDisclaimer:'Review any changes with your clinician.',uncertaintyStatement:'The recording does not confirm a dose.',potentialConcerns:[{title:'Dose needs confirmation',severity:'caution',explanation:'Compare the label with your prescription at the pharmacy.',uncertaintyNote:'No dose was recorded.',sourceUrl:null,sourceLabel:null}],checklist:['Names matched','Labels reviewed','Confirm dose with pharmacist'].map((label,i)=>({id:String(i),label,completed:!active||i<2}))}]}
}
export function sampleCare():Care{
 return {demo:true,person:{preferredName:'Alice',existingConditions:['High blood pressure'],onboardingCompleted:true,healthPreferences:{preferredCheckInTime:'08:00',eveningCheckInTime:'19:00',voiceSpeed:0.95,reminderChannel:'both',preferredLanguage:'en',largeTextPreferred:false}},medicines:['Lisinopril'],allergies:['Penicillin'],
 visits:[sampleVisit('1','Cardiology','Dr. Emily Carter',day(1,10).toISOString(),'Room 204',true),sampleVisit('2','Primary care','Dr. James Lee',day(12,14).toISOString(),'West Clinic')],pastVisits:[],
 activeCarePlan:{id:'plan-1',consultationId:'1',title:'Cardiology Blood Pressure Routine',summary:'Morning medicines at 7 AM, blood pressure at 8 AM, evening check-in at 7 PM.'},
 tasks:[{id:'1',title:'Morning medicines',scheduledLabel:'7 AM',completed:true,category:'medication'},{id:'2',title:'Log blood pressure',scheduledLabel:'8 AM',completed:true,category:'measurement'},{id:'3',title:'Evening check-in',scheduledLabel:'7 PM',completed:false,category:'check_in'}],
 checks:[{id:'1',createdAt:day(0,8).toISOString(),mood:'good',summary:'Slept well and took a short walk.',notes:null}],charts:sampleCharts(),
 sessions:[sampleSession('1','Cardiology follow-up',-6,'Dr. Emily Carter'),sampleSession('2','Medication check',-19,'Dr. James Lee'),sampleSession('3','Blood pressure review',-42,'Dr. Emily Carter')],
 threads:{milo:[{role:'assistant',content:'Ready for tomorrow’s visit?'}],luna:[{role:'assistant',content:'Your visit summary is ready.'}],nori:[{role:'assistant',content:'Hi Alice! You finished your morning check-in.'},{role:'user',content:'How did I sleep?'},{role:'assistant',content:'You logged 7 hours and 45 minutes last night.',chart:true},{role:'assistant',content:'Your next check-in is at 7 PM.'}]}}
}
export function sampleReply(c:Care,id:AgentId,msg:string){
 if(id==='milo'){const v=c.visits[0];return v?'Your next visit is '+v.specialty+' with '+v.doctorName+'. '+(v.prepTasks?.find(t=>!t.completed)?.title??'Your checklist is complete')+'.':'You can add an appointment in my planner.'}
 if(id==='luna')return c.sessions[0]?.summary||'I can help you review your visit notes.'
 if(/sleep|rest/i.test(msg))return 'Your last sleep entry was '+c.charts.sleep.latestFormatted+'.'
 return 'Thanks for sharing, '+c.person.preferredName+'. '+(c.tasks.find(t=>!t.completed)?.title??'All tasks complete')+' is what I see on your routine.'
}
