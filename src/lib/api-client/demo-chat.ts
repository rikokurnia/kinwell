import type {AgentId} from '@/contracts'
import {api} from './client'
import {type Care, dateKey, time, uid} from './models'

type DemoAction = {
  op: 'add'|'edit'|'remove'|'complete'|'reopen'
  kind?: 'task'|'question'
  id?: string
  title?: string
  time?: string
}

function demoTasks(care: Care, id: AgentId) {
  if (id === 'nori') return care.tasks
  if (id === 'milo') return care.visits[0]?.prepTasks
  return care.sessions[0]?.medicationReviews?.[0]?.checklist
}

function applyDemoAction(care: Care, id: AgentId, action: DemoAction) {
  if (id==='milo' && action.op==='add' && action.kind==='question' && action.title) {
    const visit=care.visits[0]
    if (!visit) return false
    const questions=visit.doctorQuestions??=[]
    questions.push({id:uid(),question:action.title,asked:false,sourceAgentId:'milo'})
    return true
  }
  const items = demoTasks(care,id)
  if (!items) return false
  const title = action.title?.trim()
  const clock = action.time
  const scheduledLabel = clock ? time(dateKey(new Date())+'T'+clock) : 'Today'
  if (action.op === 'add' && title) {
    const task = {id:uid(),completed:false}
    if (id==='nori') care.tasks.push({...task,title,scheduledLabel,scheduledTime:clock,category:'follow_up'})
    if (id==='milo') care.visits[0].prepTasks!.push({...task,title})
    if (id==='luna') care.sessions[0].medicationReviews![0].checklist.push({...task,label:title})
    return true
  }
  const index = items.findIndex(item=>item.id===action.id)
  if(index<0) return false
  const item = items[index]
  switch(action.op) {
    case 'remove':
      items.splice(index,1)
      break
    case 'edit':
      if(title){
        if('label' in item) item.label=title
        else item.title=title
      }
      if(clock && id==='nori'){
        care.tasks[index].scheduledLabel=scheduledLabel
        care.tasks[index].scheduledTime=clock
      }
      break
    case 'complete':
    case 'reopen':
      item.completed=action.op==='complete'
      break
    default: return false
  }
  return true
}

export async function demoConversation(care:Care,agentId:AgentId,content:string){
  if(!care.demo) throw new Error('Open Demo first.')
  const visit=care.visits[0]
  const context={
    questions:agentId==='milo'?visit?.doctorQuestions?.slice(-4).map(q=>q.question.slice(0,55)):undefined,
    tasks:demoTasks(care,agentId)?.slice(0,8).map(item=>({
      id:item.id, title:('label' in item?item.label:item.title).slice(0,60),completed:item.completed,
      scheduledTime:'scheduledTime' in item?item.scheduledTime:undefined,
    })),
    ...(agentId==='milo'&&visit?{visit:visit.specialty,doctor:visit.doctorName,date:visit.scheduledAt}:{}),
    ...(agentId==='luna'?{summary:care.sessions[0]?.summary?.slice(0,200)}:{}),
    ...(agentId==='nori'?{sleep:care.charts.sleep.latestFormatted,steps:care.charts.steps.latest,pulse:care.charts.heartRate.latest}:{}),
  }
  const messages=care.threads[agentId].slice(-7).map(m=>({role:m.role,content:m.content.slice(0,4000)}))
  messages.push({role:'user',content})
  while(JSON.stringify(context).length>1200 && context.tasks?.length) context.tasks.pop()
  while(JSON.stringify(context).length>1200 && context.questions?.length) context.questions.pop()
  const result=await api<{content:string;action?:DemoAction;actions?:DemoAction[]}>('agents/demo',{
    agentId,messages,context:JSON.stringify(context),
  })
  const next=structuredClone(care)
  let answer=result.content
  const actions = result.actions ?? (result.action ? [result.action] : [])
  const applied = actions.map(action=>applyDemoAction(next,agentId,action))
  if(applied.some(success=>!success)){
    answer='I could not find that task. Which item on the checklist did you mean?'
  }
  const createdAt=new Date().toISOString()
  next.threads[agentId].push({role:'user',content,createdAt},{
    role:'assistant',content:answer,createdAt,chart:agentId==='nori'&&/sleep/i.test(content),
  })
  return next
}
