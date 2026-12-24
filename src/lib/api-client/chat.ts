import type {AgentId, AgentMessage} from '@/contracts'
import type {Care} from './models'

export type ChatReply = Pick<AgentMessage, 'agentId' | 'id' | 'role' | 'content' | 'createdAt'>
export type ChatTurn = { userMessage: ChatReply; assistantMessage: ChatReply; toolResults?: unknown[] }

// A background sync may already have received either message while the AI was responding.
export function mergeChatTurn(care: Care, agent: AgentId, turn: ChatTurn): Care {
  const {userMessage, assistantMessage} = turn
  if (care.demo || userMessage.agentId !== agent || assistantMessage.agentId !== agent) return care
  const previous = care.threads[agent].filter(m => m.id !== userMessage.id && m.id !== assistantMessage.id)
  const messages = [...previous, userMessage, assistantMessage]
  messages.sort((a,b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
  return {...care, threads: {...care.threads, [agent]: messages}}
}
