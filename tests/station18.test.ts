import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import app from '../src/app.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectDir = path.resolve(__dirname, '..')

const requestEcho = (message: string, name: string) =>
  app.request(`/echo?${new URLSearchParams({ message, name })}`)

describe('Station 18 - /echo のクエリパラメータを zod でバリデーションしよう', () => {
  it('GET /echo should return 200 when message and name are valid', async () => {
    const res = await requestEcho('hello', 'techtrain')
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ Message: 'hello techtrain!!!' })
  })

  it.each([1, 100])('GET /echo should accept %i character(s)', async (length) => {
    const message = 'a'.repeat(length)
    const name = 'b'.repeat(length)

    const res = await requestEcho(message, name)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ Message: `${message} ${name}!!!` })
  })

  it.each([
    { label: 'message is empty', message: '', name: 'techtrain' },
    { label: 'name is empty', message: 'hello', name: '' },
    { label: 'message has 101 characters', message: 'a'.repeat(101), name: 'techtrain' },
    { label: 'name has 101 characters', message: 'hello', name: 'b'.repeat(101) },
  ])('GET /echo should return 400 when $label', async ({ message, name }) => {
    const res = await requestEcho(message, name)
    expect(res.status).toBe(400)
  })

  it("should use validator('query', ...) and c.req.valid('query')", () => {
    const source = readFileSync(path.join(projectDir, 'src/features/hello/route.ts'), 'utf8')
    expect(source).toMatch(/validator\(\s*['"]query['"]/)
    expect(source).toMatch(/\.req\.valid\(\s*['"]query['"]\s*\)/)
  })
})
