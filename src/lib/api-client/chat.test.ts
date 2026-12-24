import {describe, expect, it} from 'vitest'
import {mergeChatTurn, type ChatTurn} from './chat'
import {sampleCare} from './sample'

const turn: ChatTurn = {
  userMessage: {agentId:'milo', id:'1', role:'user', content:'Hello', createdAt:'2026-01-02T12:00:00Z'},
  assistantMessage: {agentId:'milo', id:'2', role:'assistant', content:'Hi!', createdAt:'2026-01-02T12:00:01Z'},
}

describe('chat synchronization', () => {
  it('keeps one copy of a message already received by polling', () => {
    const care = {...sampleCare(), demo:false}
    care.threads.milo = [turn.userMessage]
    const next = mergeChatTurn(care, 'milo', turn)
    expect(mergeChatTurn(next, 'milo', turn).threads.milo).toEqual([turn.userMessage,turn.assistantMessage])
    expect(next.threads.luna).toBe(care.threads.luna)
    expect(care.threads.milo).toHaveLength(1)
  })

  it('keeps live replies out of demo and unrelated threads', () => {
    const demo = sampleCare()
    expect(mergeChatTurn(demo, 'milo', turn)).toBe(demo)
    const live = {...demo, demo:false}
    expect(mergeChatTurn(live, 'nori', turn)).toBe(live)
  })
})
