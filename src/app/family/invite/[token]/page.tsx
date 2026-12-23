import Invite from './invite'
export default async function InvitePage({params}:{params:Promise<{token:string}>}){
 return <Invite token={(await params).token}/>
}
