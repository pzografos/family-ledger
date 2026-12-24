import Fastify from 'fastify'
import type { FastifyReply } from 'fastify'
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
  required: ['date', 'amountCents', 'category', 'subcategory', 'paidBy', 'paymentMethod', 'note'],
  additionalProperties: false,
  properties: {
    date,
    amountCents: { type: 'integer', minimum: 1, maximum: MAX_CENTS },
    category: { type: 'string' },
    subcategory: { type: 'string' },
    paidBy: { type: 'string' },
    paymentMethod: { enum: PAYMENT_METHODS },
    note: { type: 'string', maxLength: 500 },
  },
}

const nameBody = {
  type: 'object',
  required: ['name'],
  additionalProperties: false,
  // No spaces around the name.
  properties: { name: { type: 'string', maxLength: 100, pattern: '^\\S(.*\\S)?$' } },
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

  /** Names since removed stay valid on the expenses that already use them. */
  function invalidName(input: ExpenseInput, current?: Expense): string | null {
    if (!config.members.includes(input.paidBy) && input.paidBy !== current?.paidBy) {
      return `Unknown family member: ${input.paidBy}`
    }
    if (input.category === current?.category && input.subcategory === current.subcategory) return null

    const category = ledger.categories().find((c) => c.name === input.category)
    if (!category) return `Unknown category: ${input.category}`
    if (input.subcategory === '') {
      return category.subcategories.length > 0 ? `Choose a subcategory of ${category.name}` : null
    }
    return category.subcategories.some((s) => s.name === input.subcategory)
      ? null
      : `Unknown subcategory of ${category.name}: ${input.subcategory}`
  }

  app.setErrorHandler((error: Error & { code?: string }, _request, reply) => {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return reply.code(409).send({ message: 'That name already exists' })
    }
    return reply.send(error)
  })

  app.get('/api/config', async () => config)

  app.get<{ Querystring: DateRange }>(
    '/api/expenses',
    { schema: { querystring: { type: 'object', properties: range } } },
    async (request) => ledger.list(request.query),
  )

  app.post<{ Body: ExpenseInput }>('/api/expenses', { schema: { body } }, async (request, reply) => {
    const problem = invalidName(request.body)
    if (problem) return reply.code(400).send({ message: problem })
    return reply.code(201).send(ledger.add(request.body))
  })

  app.put<{ Params: { id: number }; Body: ExpenseInput }>(
    '/api/expenses/:id',
    { schema: { params, body } },
    async (request, reply) => {
      const current = ledger.get(request.params.id)
      if (!current) return reply.code(404).send({ message: 'Expense not found' })
      const problem = invalidName(request.body, current)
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

  type ById = { Params: { id: number } }
  type NameById = ById & { Body: { name: string } }
  const done = (reply: FastifyReply, found: boolean) =>
    found ? reply.code(204).send() : reply.code(404).send({ message: 'Category not found' })

  app.get('/api/categories', async () => ledger.categories())

  app.post<{ Body: { name: string } }>('/api/categories', { schema: { body: nameBody } }, async (request, reply) => {
    ledger.addCategory(request.body.name)
    return done(reply, true)
  })
  app.put<NameById>('/api/categories/:id', { schema: { params, body: nameBody } }, async (request, reply) =>
    done(reply, ledger.renameCategory(request.params.id, request.body.name)),
  )
  app.delete<ById>('/api/categories/:id', { schema: { params } }, async (request, reply) =>
    done(reply, ledger.removeCategory(request.params.id)),
  )

  app.post<NameById>(
    '/api/categories/:id/subcategories',
    { schema: { params, body: nameBody } },
    async (request, reply) => done(reply, ledger.addSubcategory(request.params.id, request.body.name)),
  )
  app.put<NameById>('/api/subcategories/:id', { schema: { params, body: nameBody } }, async (request, reply) =>
    done(reply, ledger.renameSubcategory(request.params.id, request.body.name)),
  )
  app.delete<ById>('/api/subcategories/:id', { schema: { params } }, async (request, reply) =>
    done(reply, ledger.removeSubcategory(request.params.id)),
  )

  return app
}
