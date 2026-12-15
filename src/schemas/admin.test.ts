import { describe, expect, it } from 'vitest'
import { PASSWORD_RULES, createUserSchema } from './admin'

const parse = (username: string, password: string) => createUserSchema.safeParse({ username, password })
const firstIssue = (username: string, password: string) => {
  const result = parse(username, password)
  return result.success ? undefined : result.error.issues[0]?.message
}

describe('createUserSchema', () => {
  it('accepts a valid username and password and trims the username', () => {
    const result = parse('  john.doe  ', 'secret123')
    expect(result.success).toBe(true)
    expect(result.success && result.data.username).toBe('john.doe')
  })

  it.each([
    ['', 'Username must be at least 3 characters'],
    ['ab', 'Username must be at least 3 characters'],
    ['a'.repeat(33), 'Username must be at most 32 characters'],
    ['john doe', 'Use letters, numbers, dot, underscore or hyphen only'],
    ['jo<hn>', 'Use letters, numbers, dot, underscore or hyphen only'],
  ])('rejects the username %j', (username, message) => expect(firstIssue(username, 'secret123')).toBe(message))

  it.each([
    ['short1', 'Password must be at least 8 characters'],
    ['nodigitshere', 'Password must include a number'],
    ['a1'.repeat(33), 'Password must be at most 64 characters'],
  ])('rejects the password %j', (password, message) => expect(firstIssue('john', password)).toBe(message))

  it('does not require an uppercase letter (it is only recommended)', () => {
    expect(parse('john', 'lowercase1').success).toBe(true)
  })
})

describe('PASSWORD_RULES', () => {
  const met = (password: string) => PASSWORD_RULES.filter((r) => r.test(password)).map((r) => r.id)

  it('reports each rule independently', () => {
    expect(met('')).toEqual([])
    expect(met('abcdefgh')).toEqual(['length'])
    expect(met('abc123')).toEqual(['number'])
    expect(met('Abcdefg1')).toEqual(['length', 'number', 'upper'])
  })

  it('marks only length and number as required, in step with the schema', () => {
    expect(PASSWORD_RULES.filter((r) => r.required).map((r) => r.id)).toEqual(['length', 'number'])
    // A password that meets every required rule is accepted by the schema, and vice versa.
    for (const password of ['abcdefgh', 'abc123', 'Abcdefg1', 'abcdefg1', '']) {
      const requiredMet = PASSWORD_RULES.filter((r) => r.required).every((r) => r.test(password))
      expect(parse('john', password).success, password).toBe(requiredMet)
    }
  })
})
