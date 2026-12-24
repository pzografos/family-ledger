import { rmSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import type { InjectOptions } from 'fastify'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { buildApp } from '../src/server/app.ts'
import { openLedger } from '../src/server/db.ts'
import type { Ledger } from '../src/server/db.ts'
import type { Category } from '../src/shared/types.ts'

const food = { date: '2026-11-30', amountCents: 1010, category: 'Food', subcategory: '', paidBy: 'Ann', paymentMethod: 'card' as const, note: '' }

let ledger: Ledger
let app: ReturnType<typeof buildApp>
let cookie: string

beforeEach(async () => {
  ledger = openLedger(':memory:')
  ledger.addCategory('Food')
  ledger.addCategory('Home')
  ledger.addUser('Ann', 'secret')
  ledger.addUser('Bob', 'hunter2')
  app = buildApp(ledger)
  cookie = await logIn('Ann', 'secret')
})
afterEach(async () => {
  await app.close()
  ledger.close()
})

const logIn = async (name: string, password: string) => {
  const response = await app.inject({ method: 'POST', url: '/api/session', payload: { name, password } })
  return String(response.headers['set-cookie']).split(';')[0]!
}
/** Sends a request as the logged-in user. */
const inject = (options: InjectOptions) => app.inject({ ...options, headers: { cookie, ...options.headers } })
const post = (payload: object) => inject({ method: 'POST', url: '/api/expenses', payload })
const send = async (method: 'POST' | 'PUT' | 'DELETE', url: string, name?: string) =>
  (await inject({ method, url, ...(name !== undefined && { payload: { name } }) })).statusCode
const category = (name: string) => ledger.categories().find((c) => c.name === name) as Category
const get = async (url: string) => (await inject({ url })).json()

test('adds, edits and deletes an expense', async () => {
  const created = await post(food)
  expect(created.statusCode).toBe(201)
  const url = `/api/expenses/${created.json().id}`

  const edited = { ...food, amountCents: 2000, paymentMethod: 'cash', note: 'market' }
  expect((await inject({ method: 'PUT', url, payload: edited })).statusCode).toBe(200)
  expect(await get('/api/expenses')).toEqual([{ id: 1, ...edited }])

  expect((await inject({ method: 'DELETE', url })).statusCode).toBe(204)
  expect((await inject({ method: 'DELETE', url })).statusCode).toBe(404)
  expect(await get('/api/expenses')).toEqual([])
})

test('summarises by category, person and month', async () => {
  ledger.add(food)
  ledger.add({ ...food, date: '2026-12-01', amountCents: 20, paidBy: 'Bob' })
  ledger.add({ ...food, date: '2026-12-31', amountCents: 5000, category: 'Home' })

  expect(await get('/api/summary?groupBy=category')).toEqual([
    { key: 'Home', totalCents: 5000, count: 1 },
    { key: 'Food', totalCents: 1030, count: 2 },
  ])
  expect(await get('/api/summary?groupBy=person')).toEqual([
    { key: 'Ann', totalCents: 6010, count: 2 },
    { key: 'Bob', totalCents: 20, count: 1 },
  ])
  expect(await get('/api/summary?groupBy=month')).toEqual([
    { key: '2026-11', totalCents: 1010, count: 1 },
    { key: '2026-12', totalCents: 5020, count: 2 },
  ])
})

test('date range includes both ends', async () => {
  for (const date of ['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01']) ledger.add({ ...food, date })
  const range = 'from=2026-12-01&to=2026-12-31'
  expect((await get(`/api/expenses?${range}`)).map((e: { date: string }) => e.date)).toEqual(['2026-12-31', '2026-12-01'])
  expect(await get(`/api/summary?groupBy=category&${range}`)).toEqual([{ key: 'Food', totalCents: 2020, count: 2 }])
})

test.each([
  { amountCents: 0 },
  { amountCents: 10.5 },
  { date: '2026-02-30' },
  { category: 'Nope' },
  { subcategory: 'Nope' },
  { paidBy: 'Nope' },
  { paymentMethod: 'cheque' },
  { paymentMethod: undefined },
])('rejects %j', async (change) => {
  expect((await post({ ...food, ...change })).statusCode).toBe(400)
  expect(await get('/api/expenses')).toEqual([])
})

test('an expense can keep a category that no longer exists', async () => {
  const { id } = ledger.add({ ...food, category: 'Old' })
  const put = (category: string) =>
    inject({ method: 'PUT', url: `/api/expenses/${id}`, payload: { ...food, category } })
  expect((await put('Old')).statusCode).toBe(200)
  expect((await put('Nope')).statusCode).toBe(400)
})

test('rejects an unknown grouping and foreign host names', async () => {
  expect((await inject({ url: '/api/summary?groupBy=note' })).statusCode).toBe(400)
  expect((await inject({ url: '/api/expenses', headers: { host: 'evil.example' } })).statusCode).toBe(403)
})

test('requires a subcategory only when the category has any', async () => {
  const { id } = (await post(food)).json()
  expect(await send('POST', `/api/categories/${category('Food').id}/subcategories`, 'Fruit')).toBe(204)

  expect((await post(food)).statusCode).toBe(400)
  expect((await post({ ...food, category: 'Home', subcategory: 'Fruit' })).statusCode).toBe(400)
  expect((await post({ ...food, subcategory: 'Fruit' })).statusCode).toBe(201)
  // Logged before the subcategory existed, so it can still be edited without one.
  const payload = { ...food, note: 'edited' }
  expect((await inject({ method: 'PUT', url: `/api/expenses/${id}`, payload })).statusCode).toBe(200)

  expect(await get('/api/summary?groupBy=subcategory')).toEqual([
    { key: 'Food', totalCents: 1010, count: 1 },
    { key: 'Food / Fruit', totalCents: 1010, count: 1 },
  ])
})

test('renaming updates matching expenses, deleting leaves them', async () => {
  for (const name of ['Food', 'Home']) {
    ledger.addSubcategory(category(name).id, 'Misc')
    ledger.add({ ...food, category: name, subcategory: 'Misc' })
  }
  const names = () => ledger.list({}).map((e) => `${e.category}/${e.subcategory}`)
  const { id, subcategories } = category('Food')

  expect(await send('PUT', `/api/subcategories/${subcategories[0]!.id}`, 'Fruit')).toBe(204)
  expect(names()).toEqual(['Home/Misc', 'Food/Fruit'])
  expect(await send('PUT', `/api/categories/${id}`, 'Meals')).toBe(204)
  expect(names()).toEqual(['Home/Misc', 'Meals/Fruit'])

  expect(await send('DELETE', `/api/categories/${id}`)).toBe(204)
  expect(names()).toEqual(['Home/Misc', 'Meals/Fruit'])
  expect(await send('DELETE', `/api/subcategories/${subcategories[0]!.id}`)).toBe(404)
})

test('rejects duplicate, blank and missing categories', async () => {
  ledger.add(food)
  const { id } = category('Food')
  expect(await send('POST', '/api/categories', 'food')).toBe(409)
  expect(await send('PUT', `/api/categories/${id}`, 'Home')).toBe(409)
  expect(ledger.list({})[0]!.category).toBe('Food')
  expect(await send('POST', '/api/categories', ' ')).toBe(400)
  expect(await send('POST', '/api/categories/999/subcategories', 'Fruit')).toBe(404)
  expect(await send('PUT', `/api/categories/${id}`, 'FOOD')).toBe(204)
})

test('keeps categories across restarts and refuses an older database', () => {
  const folder = mkdtempSync(join(tmpdir(), 'ledger-'))
  try {
    const path = join(folder, 'new.db')
    const first = openLedger(path)
    for (const { id } of first.categories()) first.removeCategory(id)
    first.close()
    const second = openLedger(path)
    expect(second.categories()).toEqual([])
    second.close()

    // A ledger from before there were users gets the table when it is opened.
    const noUsers = new Database(path)
    noUsers.exec('DROP TABLE users')
    noUsers.close()
    const third = openLedger(path)
    expect(third.users()).toEqual([])
    third.close()

    const oldPath = join(folder, 'old.db')
    const old = new Database(oldPath)
    old.exec('CREATE TABLE expenses (id INTEGER PRIMARY KEY, category TEXT)')
    old.close()
    expect(() => openLedger(oldPath)).toThrow('older version')
  } finally {
    rmSync(folder, { recursive: true })
  }
})

test('requires a login', async () => {
  for (const url of ['/api/expenses', '/api/users', '/%61pi/expenses']) {
    expect((await app.inject(url)).statusCode).toBe(401)
  }
  const payload = { name: 'Eve', password: 'x' }
  expect((await app.inject({ method: 'POST', url: '/api/users', payload })).statusCode).toBe(401)
  expect((await app.inject('/api/session')).json()).toEqual({ user: null, needsSetup: false })
  expect(await get('/api/session')).toEqual({ user: { id: 1, name: 'Ann' }, needsSetup: false })

  for (const wrong of [{ name: 'Ann', password: 'hunter2' }, { name: 'Eve', password: 'secret' }]) {
    expect((await app.inject({ method: 'POST', url: '/api/session', payload: wrong })).statusCode).toBe(401)
  }
  expect(await send('DELETE', '/api/session')).toBe(204)
  expect((await inject({ url: '/api/expenses' })).statusCode).toBe(401)
})

test('the first user can be created without a login', async () => {
  for (const { id } of ledger.users()) ledger.removeUser(id)
  expect((await app.inject('/api/session')).json()).toEqual({ user: null, needsSetup: true })
  const create = (name: string) =>
    app.inject({ method: 'POST', url: '/api/users', payload: { name, password: 'x' } })
  expect((await create('Cat')).statusCode).toBe(204)
  expect((await create('Dan')).statusCode).toBe(401)
})

test('users can be renamed, given a new password and deleted', async () => {
  const bob = ledger.users().find((u) => u.name === 'Bob')!
  ledger.add({ ...food, paidBy: 'Bob' })

  expect(await send('PUT', `/api/users/${bob.id}`, 'ann')).toBe(409)
  expect(await send('PUT', `/api/users/${bob.id}`, 'Rob')).toBe(204)
  expect(ledger.list({})[0]!.paidBy).toBe('Rob')

  const payload = { password: 'new' }
  expect((await inject({ method: 'PUT', url: `/api/users/${bob.id}/password`, payload })).statusCode).toBe(204)
  expect(ledger.checkLogin('Rob', 'hunter2')).toBeNull()
  const robsCookie = await logIn('rob', 'new')

  expect(await send('DELETE', '/api/users/1')).toBe(400)
  expect(await send('DELETE', `/api/users/${bob.id}`)).toBe(204)
  expect(ledger.list({})[0]!.paidBy).toBe('Rob')
  expect((await app.inject({ url: '/api/expenses', headers: { cookie: robsCookie } })).statusCode).toBe(401)
})
