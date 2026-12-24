import Fastify from 'fastify'
import { MAX_CENTS } from '../shared/money.ts'
import { GROUP_BY, PAYMENT_METHODS } from '../shared/types.ts'
import type { Config, DateRange, Expense, ExpenseInput, GroupBy } from '../shared/types.ts'
import type { Ledger } from './db.ts'

const date = { type: 'string', format: 'date' }
const range = { from: date, to: date }
const params = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'integer', minimum: 1 } },
}
const body = {
  type: 'object',
  required: ['date', 'amountCents', 'category', 'paidBy', 'paymentMethod', 'note'],
  additionalProperties: false,
  properties: {
    date,
    amountCents: { type: 'integer', minimum: 1, maximum: MAX_CENTS },
    category: { type: 'string' },
    paidBy: { type: 'string' },
    paymentMethod: { enum: PAYMENT_METHODS },
    note: { type: 'string', maxLength: 500 },
  },
}

export function buildApp(ledger: Ledger, config: Config) {
  const app = Fastify()

  // There is no login, so refuse other host names: this stops a malicious
  // website from reaching the app through DNS rebinding.
  app.addHook('onRequest', async (request, reply) => {
    if (!['localhost', '127.0.0.1'].includes(request.hostname)) {
      return reply.code(403).send({ message: 'Only available on localhost' })
    }
  })

  /** Names since removed from the config stay valid on the expenses that already use them. */
  function unknownName(input: ExpenseInput, current?: Expense): string | null {
    if (!config.categories.includes(input.category) && input.category !== current?.category) {
      return `Unknown category: ${input.category}`
    }
    if (!config.members.includes(input.paidBy) && input.paidBy !== current?.paidBy) {
      return `Unknown family member: ${input.paidBy}`
    }
    return null
  }

  app.get('/api/config', async () => config)

  app.get<{ Querystring: DateRange }>(
    '/api/expenses',
    { schema: { querystring: { type: 'object', properties: range } } },
    async (request) => ledger.list(request.query),
  )

  app.post<{ Body: ExpenseInput }>('/api/expenses', { schema: { body } }, async (request, reply) => {
    const problem = unknownName(request.body)
    if (problem) return reply.code(400).send({ message: problem })
    return reply.code(201).send(ledger.add(request.body))
  })

  app.put<{ Params: { id: number }; Body: ExpenseInput }>(
    '/api/expenses/:id',
    { schema: { params, body } },
    async (request, reply) => {
      const current = ledger.get(request.params.id)
      if (!current) return reply.code(404).send({ message: 'Expense not found' })
      const problem = unknownName(request.body, current)
      if (problem) return reply.code(400).send({ message: problem })
      return ledger.update(current.id, request.body)
    },
  )

  app.delete<{ Params: { id: number } }>(
    '/api/expenses/:id',
    { schema: { params } },
    async (request, reply) =>
      ledger.remove(request.params.id)
        ? reply.code(204).send()
        : reply.code(404).send({ message: 'Expense not found' }),
  )

  app.get<{ Querystring: DateRange & { groupBy: GroupBy } }>(
    '/api/summary',
    {
      schema: {
        querystring: {
          type: 'object',
          required: ['groupBy'],
          properties: { ...range, groupBy: { enum: GROUP_BY } },
        },
      },
    },
    async (request) => ledger.summary(request.query, request.query.groupBy),
  )

  return app
}
