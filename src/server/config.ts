import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'

/** Reads config.json, which is optional. */
export function loadConfig(root: string): { databasePath: string } {
  const path = join(root, 'config.json')
  let database: unknown
  if (existsSync(path)) {
    try {
      // Some Windows editors start the file with a byte order mark, which JSON.parse rejects.
      database = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')).database
    } catch (e) {
      throw new Error(`${path} is not valid JSON. Write Windows paths with forward slashes. ${(e as Error).message}`)
    }
  }
  return { databasePath: databasePath(root, process.env.LEDGER_DB ?? database) }
}

function databasePath(root: string, configured: unknown): string {
  if (configured === undefined) {
    mkdirSync(join(root, 'data'), { recursive: true })
    return join(root, 'data', 'ledger.db')
  }
  if (typeof configured !== 'string' || !isAbsolute(configured)) {
    throw new Error(`The database must be a full path, such as C:/Users/you/OneDrive/Ledger/ledger.db. Got: ${configured}`)
  }
  // Creating a missing folder would hide a typo or an unavailable drive behind a new, empty ledger.
  const folder = dirname(configured)
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`The database folder doesn't exist: ${folder}`)
  }
  if (statSync(configured, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`The database path is a folder. Add a file name, such as ledger.db: ${configured}`)
  }
  return configured
}
