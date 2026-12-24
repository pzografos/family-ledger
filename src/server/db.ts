import Database from 'better-sqlite3'
import type { Category, DateRange, Expense, ExpenseInput, GroupBy, SummaryRow, User } from '../shared/types.ts'
import { hashPassword, passwordMatches } from './password.ts'

const COLUMNS = 'id, date, amount_cents AS amountCents, category, subcategory, paid_by AS paidBy, payment_method AS paymentMethod, note'
const IN_RANGE = '(@from IS NULL OR date >= @from) AND (@to IS NULL OR date <= @to)'

// Only these fixed expressions are ever interpolated into SQL.
const GROUP_EXPRESSIONS: Record<GroupBy, string> = {
  category: 'category',
  subcategory: "category || CASE subcategory WHEN '' THEN '' ELSE ' / ' || subcategory END",
  person: 'paid_by',
  month: 'substr(date, 1, 7)',
}

const STARTER_CATEGORIES = [
  'Groceries', 'Housing', 'Utilities', 'Transport', 'Health', 'Children', 'Eating out', 'Leisure', 'Clothing', 'Other',
]

export function openLedger(path: string) {
  const db = new Database(path)
  const columns = db.pragma('table_info(expenses)') as { name: string }[]
  if (columns.length > 0 && !columns.some((c) => c.name === 'subcategory')) {
    db.close()
    throw new Error(`${path} is from an older version without subcategories. Move or rename it to start a new ledger.`)
  }
  if (columns.length === 0) db.transaction(createTables)(db)
  // Separate, so that ledgers from before there were users get the table too.
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id       INTEGER PRIMARY KEY,
      name     TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password TEXT NOT NULL
    )
  `)
  return ledgerOn(db)
}

function createTables(db: Database.Database) {
  // Expenses store names as plain text, not references, so deleting a category or user never affects them.
  db.exec(`
    CREATE TABLE expenses (
      id           INTEGER PRIMARY KEY,
      date         TEXT    NOT NULL,
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      category     TEXT    NOT NULL,
      subcategory  TEXT    NOT NULL DEFAULT '',
      paid_by      TEXT    NOT NULL,
      payment_method TEXT  NOT NULL CHECK (payment_method IN ('card', 'cash')),
      note         TEXT    NOT NULL DEFAULT ''
    );
    CREATE INDEX expenses_date ON expenses (date);
    CREATE TABLE categories (
      id   INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE
    );
    CREATE TABLE subcategories (
      id          INTEGER PRIMARY KEY,
      category_id INTEGER NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
      name        TEXT    NOT NULL COLLATE NOCASE,
      UNIQUE (category_id, name)
    );
  `)
  const insert = db.prepare('INSERT INTO categories (name) VALUES (?)')
  for (const name of STARTER_CATEGORIES) insert.run(name)
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)

function ledgerOn(db: Database.Database) {
  const bounds = ({ from, to }: DateRange) => ({ from: from ?? null, to: to ?? null })

  return {
    get: (id: number) =>
      db.prepare(`SELECT ${COLUMNS} FROM expenses WHERE id = ?`).get(id) as Expense | undefined,

    list: (range: DateRange) =>
      db
        .prepare(`SELECT ${COLUMNS} FROM expenses WHERE ${IN_RANGE} ORDER BY date DESC, id DESC`)
        .all(bounds(range)) as Expense[],

    add(input: ExpenseInput): Expense {
      const { lastInsertRowid } = db
        .prepare(
          `INSERT INTO expenses (date, amount_cents, category, subcategory, paid_by, payment_method, note)
           VALUES (@date, @amountCents, @category, @subcategory, @paidBy, @paymentMethod, @note)`,
        )
        .run(input)
      return { id: Number(lastInsertRowid), ...input }
    },

    update(id: number, input: ExpenseInput): Expense {
      db.prepare(
        `UPDATE expenses SET date = @date, amount_cents = @amountCents, category = @category,
         subcategory = @subcategory, paid_by = @paidBy, payment_method = @paymentMethod, note = @note WHERE id = @id`,
      ).run({ ...input, id })
      return { id, ...input }
    },

    remove: (id: number) => db.prepare('DELETE FROM expenses WHERE id = ?').run(id).changes > 0,

    summary: (range: DateRange, groupBy: GroupBy) =>
      db
        .prepare(
          `SELECT ${GROUP_EXPRESSIONS[groupBy]} AS key, SUM(amount_cents) AS totalCents, COUNT(*) AS count
           FROM expenses WHERE ${IN_RANGE}
           GROUP BY 1 ORDER BY ${groupBy === 'month' ? 'key' : 'totalCents DESC, key'}`,
        )
        .all(bounds(range)) as SummaryRow[],

    categories(): Category[] {
      const subcategories = db.prepare('SELECT id, name FROM subcategories WHERE category_id = ?')
      const categories = db.prepare('SELECT id, name FROM categories').all() as { id: number; name: string }[]
      return categories.sort(byName).map((category) => ({
        ...category,
        subcategories: (subcategories.all(category.id) as Category['subcategories']).sort(byName),
      }))
    },

    addCategory: (name: string) => {
      db.prepare('INSERT INTO categories (name) VALUES (?)').run(name)
    },

    /** Also renames it on the expenses that use it. */
    renameCategory: db.transaction((id: number, name: string): boolean => {
      const old = db.prepare('SELECT name FROM categories WHERE id = ?').pluck().get(id)
      if (old === undefined) return false
      db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(name, id)
      db.prepare('UPDATE expenses SET category = ? WHERE category = ?').run(name, old)
      return true
    }),

    removeCategory: (id: number) => db.prepare('DELETE FROM categories WHERE id = ?').run(id).changes > 0,

    /** Returns false when the category doesn't exist. */
    addSubcategory: (categoryId: number, name: string) =>
      db
        .prepare('INSERT INTO subcategories (category_id, name) SELECT id, ? FROM categories WHERE id = ?')
        .run(name, categoryId).changes > 0,

    /** Also renames it on the expenses that use it. */
    renameSubcategory: db.transaction((id: number, name: string): boolean => {
      const old = db
        .prepare(
          `SELECT s.name, c.name AS category FROM subcategories s
           JOIN categories c ON c.id = s.category_id WHERE s.id = ?`,
        )
        .get(id) as { name: string; category: string } | undefined
      if (!old) return false
      db.prepare('UPDATE subcategories SET name = ? WHERE id = ?').run(name, id)
      db.prepare('UPDATE expenses SET subcategory = ? WHERE category = ? AND subcategory = ?').run(name, old.category, old.name)
      return true
    }),

    removeSubcategory: (id: number) => db.prepare('DELETE FROM subcategories WHERE id = ?').run(id).changes > 0,

    users: () => (db.prepare('SELECT id, name FROM users').all() as User[]).sort(byName),

    addUser: (name: string, password: string) => {
      db.prepare('INSERT INTO users (name, password) VALUES (?, ?)').run(name, hashPassword(password))
    },

    /** Returns the user when the name and password are right. */
    checkLogin(name: string, password: string): User | null {
      const row = db.prepare('SELECT id, name, password FROM users WHERE name = ?').get(name) as
        | (User & { password: string })
        | undefined
      return row && passwordMatches(password, row.password) ? { id: row.id, name: row.name } : null
    },

    /** Also renames the user on the expenses they paid. */
    renameUser: db.transaction((id: number, name: string): boolean => {
      const old = db.prepare('SELECT name FROM users WHERE id = ?').pluck().get(id)
      if (old === undefined) return false
      db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, id)
      db.prepare('UPDATE expenses SET paid_by = ? WHERE paid_by = ?').run(name, old)
      return true
    }),

    setPassword: (id: number, password: string) =>
      db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashPassword(password), id).changes > 0,

    removeUser: (id: number) => db.prepare('DELETE FROM users WHERE id = ?').run(id).changes > 0,

    close: () => db.close(),
  }
}

export type Ledger = ReturnType<typeof openLedger>
