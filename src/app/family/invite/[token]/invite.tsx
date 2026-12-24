'use client'
import {useQuery,useMutation} from '@tanstack/react-query'
import {api} from '@/lib/api-client/client'
import type {FamilyInvitePreview} from '@/contracts'
import {Brand,IconArt} from '@/components/companions'
import {Button} from '@/components/ui/button'
export default function Invite({token}:{token:string}){
 const {data,isLoading,isError,isFetching,refetch}=useQuery({queryKey:['invite',token],queryFn:()=>api<FamilyInvitePreview>('family/invites/'+encodeURIComponent(token)),retry:false})
 const redeem=useMutation({mutationFn:()=>api('family/redeem',{token}),onSuccess:()=>{sessionStorage.setItem('kinwell-family','yes');location.replace('/family')}})
 return <div className="centered"><Brand/><IconArt id="shield" size={90}/>
 {isLoading?'Checking invitation…':isError?<><p role="alert">We could not check this invitation. Please try again.</p><Button disabled={isFetching} onClick={()=>refetch()}>Try again</Button></>:data?.valid?<><h1>{data.patientDisplayName} shared care with you</h1><p>Read-only access to {data.visibleSections.map(s=>s.replaceAll('_',' ')).join(', ')}.</p>
 <Button disabled={redeem.isPending} onClick={()=>redeem.mutate()}>View shared care</Button>{redeem.isError&&<p role="alert">Unable to connect. Try again.</p>}</>:<h2>This invitation is invalid or has expired.</h2>}</div>
}
