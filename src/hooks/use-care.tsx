"use client"
import { createContext,useContext,useState,useEffect,useRef } from "react"
import {useQuery,useQueryClient} from "@tanstack/react-query"
import {Login} from '@/components/account'
import {modeKey,switchMode} from '@/lib/api-client/mode'
import {ApiError,api,loadCare} from "@/lib/api-client/client"
import {mergeChatTurn, type ChatTurn} from '@/lib/api-client/chat'
import {agents} from '@/lib/api-client/models'
import type {SyncStatus} from "@/contracts"
import type {Care} from "@/lib/api-client/models"
import {Button} from '@/components/ui/button'
import {Effect,Cat} from "@/components/companions"
type Edit=(care:Care)=>void
type Change=(path:string,body:unknown,edit:Edit,method?:string,notice?:string)=>Promise<boolean>
const CareContext=createContext<{care:Care;change:Change;notify:(msg:string)=>void;busy:boolean}|null>(null)
export function useCare(){const value=useContext(CareContext);if(!value)throw Error('Missing care provider');return value}
export function CareProvider({children}:{children:React.ReactNode}){
 const client=useQueryClient()
 useEffect(()=>{
   function changed(event:StorageEvent){
     if(event.key===modeKey)location.reload()
   }
   function restored(event:PageTransitionEvent){
     if(event.persisted)location.reload()
   }
   window.addEventListener('storage',changed)
   window.addEventListener('pageshow',restored)
   return ()=>{
     window.removeEventListener('storage',changed)
     window.removeEventListener('pageshow',restored)
   }
 },[])
 const query=useQuery({queryKey:['care'],queryFn:loadCare,retry:false,staleTime:Infinity})
 const sync=useQuery({queryKey:['care-sync'],queryFn:()=>api<SyncStatus>('overview/sync'),enabled:!!query.data&&!query.data.demo,refetchInterval:q=>q.state.data?.pollingIntervalMs??15000,refetchIntervalInBackground:false,retry:false})
 const lastSync=useRef<string|undefined>(undefined)
 useEffect(()=>{
  const next=sync.data?.updatedAt
  if(!next||!query.data||query.data.demo)return
  if(!lastSync.current){lastSync.current=query.data.syncUpdatedAt||next;return}
  if(next!==lastSync.current){lastSync.current=next;client.invalidateQueries({queryKey:['care']})}
 },[sync.data?.updatedAt,query.data,client])
 const [busy,setBusy]=useState(false)
 const lock=useRef(false)
 const [notice,notify]=useState('')
 useEffect(()=>{if(notice){const timer=setTimeout(()=>notify(''),notice==='Saved'?1400:3200);return ()=>clearTimeout(timer)}},[notice])
 const care=query.data
 if(query.isLoading)return <div className="centered" role="status"><Cat id="trio" size={160}/><h2>Getting your day ready…</h2></div>
 const failure=query.error||sync.error
 if(failure instanceof ApiError&&failure.status===401){
  return <div className="centered"><section className="panel stack access">
   <Cat id="trio" size={210}/>
   <h1>Sign in to Kinavi</h1>
   <p>Real mode saves your care and conversations to your account.</p>
   <Login/>
   <Button variant="soft" onClick={()=>switchMode('demo')}>Explore Demo</Button>
  </section></div>
 }
 if(!care||query.isError)return <div className="centered"><h2>We couldn’t load your care</h2><p>{query.error?.message}</p><Button onClick={()=>query.refetch()}>Try again</Button><Button variant="outline" onClick={()=>switchMode('demo')}>Explore Demo</Button></div>
 const change:Change=async(path,body,edit,method='POST',message='Saved')=>{
 if(lock.current)return false
 lock.current=true;setBusy(true)
 try{
 const agent=agents.find(id=>path==='agents/'+id+'/messages')
 if(care.demo && agent){
   const {demoConversation}=await import('@/lib/api-client/demo-chat')
   const next=await demoConversation(care,agent,(body as {content:string}).content)
   client.setQueryData(['care'],next)
 }
 else if(care.demo){client.setQueryData<Care>(['care'],old=>{const next=structuredClone(old!);edit(next);return next})}
 else {
  if(agent){
   const turn=await api<ChatTurn>(path,body,method)
   if(!turn.assistantMessage?.content?.trim())throw new Error('No reply came through. Please try again.')
   await client.cancelQueries({queryKey:['care']})
   client.setQueryData<Care>(['care'],old=>old&&mergeChatTurn(old,agent,turn))
   if(turn.toolResults?.length)void client.invalidateQueries({queryKey:['care']})
  }else{
   await api(path,body,method)
   await client.invalidateQueries({queryKey:['care']})
  }
 }
 if(message)notify(message)
 return true
 }catch(e){if(e instanceof ApiError&&e.status===401)location.reload();notify(e instanceof Error?e.message:'Unable to save. Please try again.');return false}
 finally{setBusy(false);lock.current=false}
 }
 return <CareContext.Provider value={{care,change,notify,busy}}><div className={care.person.healthPreferences.largeTextPreferred?'large':''}>{children}</div>{notice&&<div className="toast" role="status">{notice==='Saved'&&<Effect name="saved"/>}{notice}</div>}</CareContext.Provider>
}
