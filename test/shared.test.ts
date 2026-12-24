import { expect, test } from 'vitest'
import { monthRange } from '../src/client/dates.ts'
import { parseEuros } from '../src/shared/money.ts'

test.each([
  ['12', 1200],
  ['12.5', 1250],
  ['12,50', 1250],
  [' 0.07 ', 7],
  ['19.99', 1999],
])('parses %j', (text, cents) => expect(parseEuros(text)).toBe(cents))

test.each(['', '0', '-5', '1.234', '1,234.50', '1e3', 'abc', '9999999'])('rejects %j', (text) =>
  expect(parseEuros(text)).toBeNull(),
)

test('month ranges cross year ends and leap days', () => {
  expect(monthRange(new Date(2027, 0, 31), -1)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  expect(monthRange(new Date(2028, 1, 10))).toEqual({ from: '2028-02-01', to: '2028-02-29' })
})
