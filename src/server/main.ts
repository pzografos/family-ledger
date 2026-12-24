import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import fastifyStatic from '@fastify/static'
import { buildApp } from './app.ts'
import { loadConfig } from './config.ts'
import { openLedger } from './db.ts'

const root = join(import.meta.dirname, '../..')
const port = Number(process.env.PORT ?? 3000)

mkdirSync(join(root, 'data'), { recursive: true })
const ledger = openLedger(process.env.LEDGER_DB ?? join(root, 'data/ledger.db'))
const app = buildApp(ledger, loadConfig(root))

const dist = join(root, 'dist')
if (existsSync(dist)) app.register(fastifyStatic, { root: dist })

// Loopback only: other devices on the network can't connect.
await app.listen({ host: '127.0.0.1', port })
console.log(`Family Ledger is running at http://localhost:${port}`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await app.close()
    ledger.close()
    process.exit(0)
  })
}
