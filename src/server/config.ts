import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Config } from '../shared/types.ts'

const isNameList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every((v) => typeof v === 'string' && v.trim() !== '')

/** Reads config.json, or config.example.json when the former doesn't exist. */
export function loadConfig(root: string): Config {
  const own = join(root, 'config.json')
  const path = existsSync(own) ? own : join(root, 'config.example.json')
  const { categories, members } = JSON.parse(readFileSync(path, 'utf8'))
  if (!isNameList(categories) || !isNameList(members)) {
    throw new Error(`${path}: "categories" and "members" must be non-empty lists of names`)
  }
  return { categories, members }
}
