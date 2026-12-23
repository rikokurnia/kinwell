import type {FamilyPatientSummary} from '@/contracts'
import {day} from './models'
export function familySample():FamilyPatientSummary[]{
 return ['Alice','Robert'].map((patientDisplayName,i)=>({
 membershipId:String(i),shareLinkId:String(i),patientDisplayName,timezone:'UTC',visibleSections:['overview','routine','appointments','vitals','visit_summaries','medications'],expiresAt:day(7).toISOString(),lastUpdatedAt:new Date().toISOString(),
 overview:{dailyTasksCompleted:i?3:2,dailyTasksTotal:3,latestCheckInStatus:i?'Feeling well':'Morning check-in complete',nextCheckInLabel:i?'Tomorrow, 8 AM':'7 PM'},
 vitals:{latestBloodPressure:{systolic:i?118:125,diastolic:i?76:80,measuredAt:day().toISOString()},latestHeartRateBpm:i?68:72,latestSleepFormatted:i?'8h 10m':'7h 45m',latestSleepMinutes:i?490:465,latestSteps:i?4160:3240,sevenDayBloodPressure:[],sevenDaySleepMinutes:[],sevenDaySteps:[]},
 routine:['Morning medicines','Log blood pressure','Evening check-in'].map((title,j)=>({id:String(j),title,completed:!!i||j<2,category:'check_in',scheduledLabel:['7 AM','8 AM','7 PM'][j]})),
 appointments:{nextAppointment:{id:String(i),specialty:i?'Vision check':'Cardiology',doctorName:i?'Dr. Lee':'Dr. Emily Carter',location:null,scheduledAt:day(i?5:1,10).toISOString(),checklistCompleted:2,checklistTotal:4}},
 visitSummaries:{latestVisit:{id:'1',title:i?'Annual physical':'Cardiology follow-up',doctorName:null,recordedAt:day(-7).toISOString(),summary:i?'Discussed daily walks and sleep.':'Reviewed blood pressure readings and the medicine list.',highlights:[],reviewChecklistCompleted:2,reviewChecklistTotal:3}},
 medications:[{id:'1',name:i?'Vitamin D':'Lisinopril',frequency:null,dosage:null,status:'active',confirmedByClinician:false}]
 }))
}
