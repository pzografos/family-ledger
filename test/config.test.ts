import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { loadConfig } from '../src/server/config.ts'

const names = { categories: ['Food'], members: ['Ann'] }
let root: string

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'ledger-'))
  vi.stubEnv('LEDGER_DB', undefined)
})
afterEach(() => {
  vi.unstubAllEnvs()
  rmSync(root, { recursive: true })
})

const write = (config: object, prefix = '') =>
  writeFileSync(join(root, 'config.json'), prefix + JSON.stringify(config))

test('defaults to the data folder, creating it', () => {
  write(names)
  expect(loadConfig(root)).toEqual({ ...names, databasePath: join(root, 'data', 'ledger.db') })
  expect(existsSync(join(root, 'data'))).toBe(true)
})

test('uses the configured path, which LEDGER_DB overrides', () => {
  write({ ...names, database: join(root, 'mine.db') })
  expect(loadConfig(root).databasePath).toBe(join(root, 'mine.db'))
  vi.stubEnv('LEDGER_DB', join(root, 'other.db'))
  expect(loadConfig(root).databasePath).toBe(join(root, 'other.db'))
})

test('rejects relative paths, missing folders and folders', () => {
  write({ ...names, database: 'mine.db' })
  expect(() => loadConfig(root)).toThrow('full path')
  write({ ...names, database: join(root, 'typo', 'mine.db') })
  expect(() => loadConfig(root)).toThrow("folder doesn't exist")
  expect(existsSync(join(root, 'typo'))).toBe(false)
  write({ ...names, database: root })
  expect(() => loadConfig(root)).toThrow('is a folder')
})

test('accepts a byte order mark and explains invalid JSON', () => {
  write(names, '\uFEFF')
  expect(loadConfig(root).members).toEqual(['Ann'])
  writeFileSync(join(root, 'config.json'), String.raw`{"database": "C:\Users\me\ledger.db"}`)
  expect(() => loadConfig(root)).toThrow('forward slashes')
})
