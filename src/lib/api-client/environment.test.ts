import {execFileSync} from 'node:child_process'
import {expect,it} from 'vitest'

it('keeps credentials out of the Git index and ignores all local variants', () => {
  const files = ['.env', '.env.local', '.env.production', '.env.development.local', '.env.test']
  const git = (...args:string[]) => execFileSync('git',args,{encoding:'utf8'}).trim()
  expect(git('ls-files','--','.env*')).toBe('.env.example')
  expect(git('check-ignore','--',...files).split(/\r?\n/)).toEqual(files)
})
