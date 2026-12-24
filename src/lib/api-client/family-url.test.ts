import {expect, it} from 'vitest'
import {familyInviteUrl} from './family-url'

const base = 'https://kinavi.vercel.app'
const path = '/family/invite/synthetic_Kinavi-token_123'

it('accepts direct links on the configured domain', () => {
  expect(familyInviteUrl(base + path, base + '/')).toBe(base + path)
})

it.each([undefined, '', 'invalid', base + '/dashboard', base + '/family/invite/',
  'https://other.example' + path, 'https://name@kinavi.vercel.app' + path,
  'http://kinavi.vercel.app' + path, base + path + '?extra=1', base + path + '#fragment',
])('withholds an unverified invitation %s', value => {
  expect(familyInviteUrl(value, base)).toBe('')
})
