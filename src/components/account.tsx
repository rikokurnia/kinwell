import {useState} from 'react'
import {createAuthClient} from 'better-auth/react'
import {useQuery,useQueryClient} from '@tanstack/react-query'
import {Settings,ShieldCheck,Check,FlaskConical,ChevronDown,Users,Copy,Share2} from 'lucide-react'
import type {FamilyShareLink,FamilyVisibleSection} from '@/contracts'
import {familyInviteUrl} from '@/lib/api-client/family-url'
import {switchMode} from '@/lib/api-client/mode'
import {api} from '@/lib/api-client/client'
import {useCare} from '@/hooks/use-care'
import {Button} from './ui/button'
import {Modal} from './companions'
import Link from 'next/link'
const auth=createAuthClient()
export function Share(){
 const [url,setUrl]=useState('')
 const [error,warn]=useState('')
 const [busy,wait]=useState(false)
 const query=useQuery({queryKey:['shares'],queryFn:()=>api<FamilyShareLink[]>('family/links')})
 const options:Record<FamilyVisibleSection,string>={overview:'Daily progress',routine:'Routine',vitals:'Vitals',appointments:'Appointments',medications:'Medicines',visit_summaries:'Visit summaries'}
 return <form className="stack" onChange={()=>{setUrl('');warn('')}} onSubmit={async e=>{
 e.preventDefault()
 const form=new FormData(e.currentTarget)
 const visibleSections=form.getAll('sections')
 if(!visibleSections.length)return warn('Choose at least one section.')
 wait(true);warn('');setUrl('')
 try{const link=await api<FamilyShareLink>('family/links',{label:form.get('label'),visibleSections,expiresInHours:168})
 void query.refetch()
 const invite=familyInviteUrl(link.shareUrl,process.env.NEXT_PUBLIC_APP_URL||location.origin)
 if(!invite)return warn('Link created, but the address could not be verified. Revoke the link and try again.')
 setUrl(invite)}
 catch{warn('Could not create the link. Try again.')}finally{wait(false)}
 }}>
 <p>Share live, read-only updates with family. Anyone with the link can view your selections for seven days without signing in. Revoke access here anytime.</p>
 <label>Link name<input name="label" disabled={busy} required maxLength={120} placeholder="Family"/></label>
 {Object.entries(options).map(([k,label])=><label key={k} className="row"><input type="checkbox" value={k} name="sections" disabled={busy} defaultChecked={k==='overview'}/>{label}</label>)}
 <Button disabled={busy}>Create read-only link</Button>
 {url&&<><input value={url} readOnly aria-label="Shared link"/><Button type="button" variant="soft" onClick={async()=>{try{await navigator.clipboard.writeText(url);warn('Copied')}catch{warn('Copy is unavailable.')}}}><Copy/>Copy link</Button><Button type="button" onClick={async()=>{
 if(!navigator.share){window.open('https://wa.me/?text='+encodeURIComponent('My Kinavi care summary: '+url),'_blank','noopener,noreferrer');return}
 try{await navigator.share({title:'Kinavi',text:'My Kinavi care summary',url})}catch(e){if(!(e instanceof Error&&e.name==='AbortError'))warn('Sharing unavailable. Copy the link instead.')}
 }}><Share2/>Share with family</Button></>}
 {error&&<p role="status">{error}</p>}
 {query.data?.filter(l=>l.status==='active').map(l=><div key={l.id} className="row spread">{l.label}<Button variant="outline" size="sm" type="button" onClick={async()=>{try{await api('family/links/'+l.id+'/revoke',{});setUrl('');query.refetch()}catch{warn('Unable to revoke this link.')}}}>Revoke</Button></div>)}
 </form>
}
export function Login(){
 const [signup,toggle]=useState(false)
 const [error,warn]=useState('')
 const [busy,wait]=useState(false)
 return <form className="stack" onSubmit={async e=>{
 e.preventDefault();wait(true);warn('')
 const fd=new FormData(e.currentTarget)
 const email=String(fd.get('email')),password=String(fd.get('password'))
 try{
 const result=signup?await auth.signUp.email({email,password,name:String(fd.get('name'))}):await auth.signIn.email({email,password,rememberMe:true})
 if(result.error)return warn(result.error.message||'Sign-in failed.')
 switchMode('real',signup?'/onboarding':'/dashboard')
 }catch{warn('Sign-in is unavailable right now.')}finally{wait(false)}
 }}>
 {signup&&<label>Name<input name="name" autoComplete="name" required/></label>}
 <label>Email<input type="email" name="email" autoComplete="email" required/></label>
 <label>Password<input type="password" minLength={8} name="password" autoComplete={signup?'new-password':'current-password'} required/></label>
 {error&&<p role="alert">{error}</p>}
 <Button disabled={busy}>{signup?'Create account':'Sign in'}</Button><Button type="button" variant="ghost" onClick={()=>toggle(!signup)}>{signup?'I have an account':'Create account'}</Button></form>
}
export function Account(){
 const {care,change}=useCare()
 const query=useQueryClient()
 const [view,set]=useState('')
 const profile=care.person
 const alice=care.demo&&profile.preferredName==='Alice'
 return <Modal title={view||'Your profile'} onOpenChange={v=>{if(!v)set('')}} trigger={<button aria-label="Your profile" className="profile row"><span className={'avatar '+(alice?'alice':'')}>{!alice&&profile.preferredName[0]}</span><span className="desktop-only truncate">{profile.preferredName}’s care</span>{care.demo&&<span className="demo-tag">Demo</span>}<ChevronDown className="desktop-only"/></button>}>
 {view==='Sign in'?<Login/>:view==='Share with family'?<Share/>:<div className="stack">
 <h3>{profile.preferredName}</h3>{care.demo&&<p>Demo mode · Changes last until you refresh. Use sample details only.</p>}
 <Button asChild variant="outline"><Link href="/onboarding">Set up your care</Link></Button>
 <label className="row"><input type="checkbox" checked={profile.healthPreferences.largeTextPreferred} onChange={()=>{const largeTextPreferred=!profile.healthPreferences.largeTextPreferred;change('profile',{healthPreferences:{...profile.healthPreferences,largeTextPreferred}},c=>{c.person.healthPreferences.largeTextPreferred=largeTextPreferred},'PATCH')}}/>Larger text</label>
 {care.demo?<Button onClick={()=>set('Sign in')}>Sign in or create account</Button>:<><Button onClick={()=>set('Share with family')}><Users/>Share with family</Button><Button variant="outline" onClick={async()=>{const result=await auth.signOut();if(!result.error){query.clear();switchMode('real')}}}>Sign out</Button></>}
 <Button variant="soft" asChild><a href="/family"><Users/>Family dashboard</a></Button></div>}
 </Modal>
}

export function CareSettings(){
 const {care,busy,change}=useCare()
 const preferences=care.person.healthPreferences
 return <Modal title="Settings" trigger={
  <Button size="icon" variant="ghost" aria-label="Settings"><Settings/></Button>
 }>
  <div className="stack">
   <h3>Care mode</h3>
   <div className="mode-options" role="group" aria-label="Care mode">
    <button disabled={busy} aria-pressed={!care.demo} onClick={()=>care.demo&&switchMode('real')}>
     <ShieldCheck/><span><strong>Real</strong><small>Your account, saved visits and private history</small></span>
     {!care.demo&&<Check/>}
    </button>
    <button disabled={busy} aria-pressed={care.demo} onClick={()=>!care.demo&&switchMode('demo')}>
     <FlaskConical/><span><strong>Demo</strong><small>Explore with sample data. Changes reset on refresh.</small></span>
     {care.demo&&<Check/>}
    </button>
   </div>
   <label className="row list-item"><input type="checkbox" disabled={busy}
     checked={preferences.largeTextPreferred} onChange={()=>{
      const largeTextPreferred=!preferences.largeTextPreferred
      change('profile',{healthPreferences:{...preferences,largeTextPreferred}},
       c=>{c.person.healthPreferences.largeTextPreferred=largeTextPreferred},'PATCH')
     }}/>Larger text</label>
   <small>Switching modes keeps your account signed in. Use your profile to sign out on a shared device.</small>
  </div>
 </Modal>
}
