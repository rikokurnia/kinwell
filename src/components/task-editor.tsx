import {useState} from 'react'
import {Pencil, Trash2} from 'lucide-react'
import {useCare} from '@/hooks/use-care'
import {Modal} from './companions'
import {Button} from './ui/button'

export type TaskChanges = {title:string; scheduledTime?:string}
type Props = {
  title:string
  scheduledTime?:string
  save:(changes:TaskChanges|null)=>Promise<boolean>
}

export function TaskEditor({title,scheduledTime,save}:Props){
  const {busy}=useCare()
  const [open,setOpen]=useState(false)
  const [confirm,setConfirm]=useState(false)
  async function submit(changes:TaskChanges|null){
    if(await save(changes))setOpen(false)
  }
  return <Modal title={confirm?'Remove task?':'Edit task'} open={open}
    onOpenChange={value=>{setConfirm(false);setOpen(value)}}
    trigger={<Button type="button" variant="ghost" size="icon" aria-label={'Edit '+title}>
      <Pencil size={17}/>
    </Button>}>
    {confirm?<div className="stack">
      <p>Remove “{title}” from this checklist?</p>
      <Button disabled={busy} className="danger" onClick={()=>submit(null)}>Remove task</Button>
      <Button variant="soft" onClick={()=>setConfirm(false)}>Keep task</Button>
    </div>:<form className="stack" onSubmit={event=>{
      event.preventDefault()
      const form=new FormData(event.currentTarget)
      const next=String(form.get('title')).trim()
      if(next)void submit({title:next,scheduledTime:form.get('time')?.toString()})
    }}>
      <label>Task<input required pattern=".*\S.*" name="title" defaultValue={title} maxLength={200}/></label>
      {scheduledTime!==undefined&&<label>Time<input type="time" name="time" required defaultValue={scheduledTime.slice(0,5)}/></label>}
      <Button disabled={busy}>Save changes</Button>
      <Button type="button" variant="ghost" className="remove-task" onClick={()=>setConfirm(true)}>
        <Trash2 size={18}/>Remove
      </Button>
    </form>}
  </Modal>
}
