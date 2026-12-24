import { afterEach, beforeEach, expect, test } from 'vitest'
import { buildApp } from '../src/server/app.ts'
import { openLedger } from '../src/server/db.ts'
import type { Ledger } from '../src/server/db.ts'

const config = { categories: ['Food', 'Home'], members: ['Ann', 'Bob'] }
const food = { date: '2026-11-30', amountCents: 1010, category: 'Food', paidBy: 'Ann', paymentMethod: 'card' as const, note: '' }

let ledger: Ledger
let app: ReturnType<typeof buildApp>

beforeEach(() => {
  ledger = openLedger(':memory:')
  app = buildApp(ledger, config)
})
afterEach(async () => {
  await app.close()
  ledger.close()
})

const post = (payload: object) => app.inject({ method: 'POST', url: '/api/expenses', payload })
const get = async (url: string) => (await app.inject(url)).json()

test('adds, edits and deletes an expense', async () => {
  const created = await post(food)
  expect(created.statusCode).toBe(201)
  const url = `/api/expenses/${created.json().id}`

  const edited = { ...food, amountCents: 2000, paymentMethod: 'cash', note: 'market' }
  expect((await app.inject({ method: 'PUT', url, payload: edited })).statusCode).toBe(200)
  expect(await get('/api/expenses')).toEqual([{ id: 1, ...edited }])

  expect((await app.inject({ method: 'DELETE', url })).statusCode).toBe(204)
  expect((await app.inject({ method: 'DELETE', url })).statusCode).toBe(404)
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
  { paidBy: 'Nope' },
  { paymentMethod: 'cheque' },
  { paymentMethod: undefined },
])('rejects %j', async (change) => {
  expect((await post({ ...food, ...change })).statusCode).toBe(400)
  expect(await get('/api/expenses')).toEqual([])
})

test('an expense can keep a category that is no longer configured', async () => {
  const { id } = ledger.add({ ...food, category: 'Old' })
  const put = (category: string) =>
    app.inject({ method: 'PUT', url: `/api/expenses/${id}`, payload: { ...food, category } })
  expect((await put('Old')).statusCode).toBe(200)
  expect((await put('Other')).statusCode).toBe(400)
})

test('rejects an unknown grouping and foreign host names', async () => {
  expect((await app.inject('/api/summary?groupBy=note')).statusCode).toBe(400)
  expect((await app.inject({ url: '/api/expenses', headers: { host: 'evil.example' } })).statusCode).toBe(403)
})
