'use client'
import {useState} from 'react'
import {motion} from 'motion/react'
import {ArrowRight,ChevronLeft} from 'lucide-react'
import {useRouter} from 'next/navigation'
import {useCare} from '@/hooks/use-care'
import {Brand,Cat} from '@/components/companions'
import {Button} from '@/components/ui/button'
import {Dictate} from '@/components/voice'
import './welcome.css'

export default function Welcome(){
 const {care,change,busy}=useCare()
 const router=useRouter()
 const [step,move]=useState(0)
 const [name,setName]=useState(care.demo?'':care.person.preferredName)
 const [conditions,setConditions]=useState(care.demo?'':care.person.existingConditions.join(', '))
 const [allergies,setAllergies]=useState(care.demo?'':care.allergies.join(', '))
 const [meds,setMeds]=useState('')
 const [prefs,setPrefs]=useState(care.person.healthPreferences)
 const split=(text:string)=>text.split(/[,\n]/).map(s=>s.trim()).filter(Boolean)
 return <div className="onboard centered">
 <Brand/>
 <form className="stack" onSubmit={async e=>{
 e.preventDefault()
 if(step<2){move(step+1);return}
 const preferredName=name.trim()
 const medicines=split(meds)
 const allergyList=split(allergies)
 const body={preferredName,fullName:preferredName,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,existingConditions:split(conditions),allergies:allergyList.map(allergen=>({allergen})),medications:medicines.map(name=>({name})),healthPreferences:prefs}
 const saved=await change('profile/onboarding',body,c=>{
 c.person={preferredName,existingConditions:body.existingConditions,healthPreferences:prefs,onboardingCompleted:true};c.medicines=medicines;c.allergies=allergyList
 c.threads.nori=[{role:'assistant',content:'How did you sleep, '+preferredName+'?'}]
 },'POST','Welcome, '+preferredName+'!')
 if(saved)router.push('/dashboard')
 }}>
 <motion.div key={step} initial={{opacity:0,y:12}} animate={{opacity:1,y:0}} className="stack">
 {step===0?<><Cat id="trio" size={410}/><h1>Meet your care companions</h1><p>Milo, Luna and Nori are here for you.</p>
 <label>What should we call you?<span className="row"><input autoComplete="given-name" required  maxLength={60} value={name} onChange={e=>setName(e.target.value)} placeholder="Your name"/><Dictate onText={setName}/></span></label></>:step===1?<><Cat id="luna" size={144}/><h1>Tell Luna about your health</h1><p>Milo helps plan appointments. Luna keeps track of visit notes and medicines.</p>
 <label>Health conditions<textarea value={conditions} onChange={e=>setConditions(e.target.value)} placeholder="Optional, separated by commas"/></label>
 <label>Allergies<input value={allergies} onChange={e=>setAllergies(e.target.value)} placeholder="Optional, separated by commas"/></label>
 {care.medicines.length>0&&!care.demo&&<p>On file · {care.medicines.join(', ')}</p>}
 <label>Medicines to add<textarea value={meds} onChange={e=>setMeds(e.target.value)} placeholder="Optional, one per line"/></label></>:<>
 <Cat id="nori" size={144}/><h1>Your daily routine</h1><p>Nori will help with your daily check-ins.</p>
 <label>Morning check-in<input type="time" required value={prefs.preferredCheckInTime} onChange={e=>setPrefs({...prefs,preferredCheckInTime:e.target.value})}/></label>
 <label>Evening check-in<input type="time" required value={prefs.eveningCheckInTime} onChange={e=>setPrefs({...prefs,eveningCheckInTime:e.target.value})}/></label>
 <label className="row"><input type="checkbox" checked={prefs.largeTextPreferred} onChange={e=>setPrefs({...prefs,largeTextPreferred:e.target.checked})}/>Use larger text</label></>}
 </motion.div>
 {care.demo&&<small>Demo mode · Use sample details only</small>}
 <div className="dots row" aria-label={'Step '+(step+1)+' of 3'}>{[0,1,2].map(i=><i className={i===step?'on':''} key={i}/>)}</div>
 <div className="row">{step>0&&<Button variant="outline" size="icon" type="button" aria-label="Back" onClick={()=>move(step-1)}><ChevronLeft/></Button>}<Button className="grow" disabled={busy||!name.trim()}>{step===2?'Open dashboard':'Continue'}<ArrowRight/></Button></div>
 </form></div>
}
