import Database from 'better-sqlite3'
import type { DateRange, Expense, ExpenseInput, GroupBy, SummaryRow } from '../shared/types.ts'

const COLUMNS = 'id, date, amount_cents AS amountCents, category, paid_by AS paidBy, payment_method AS paymentMethod, note'
const IN_RANGE = '(@from IS NULL OR date >= @from) AND (@to IS NULL OR date <= @to)'

// Only these fixed expressions are ever interpolated into SQL.
const GROUP_EXPRESSIONS: Record<GroupBy, string> = {
  category: 'category',
  person: 'paid_by',
  month: 'substr(date, 1, 7)',
}

export function openLedger(path: string) {
  const db = new Database(path)
  db.exec(`
    CREATE TABLE IF NOT EXISTS expenses (
      id           INTEGER PRIMARY KEY,
      date         TEXT    NOT NULL,
      amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
      category     TEXT    NOT NULL,
      paid_by      TEXT    NOT NULL,
      payment_method TEXT  NOT NULL CHECK (payment_method IN ('card', 'cash')),
      note         TEXT    NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS expenses_date ON expenses (date);
  `)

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
          `INSERT INTO expenses (date, amount_cents, category, paid_by, payment_method, note)
           VALUES (@date, @amountCents, @category, @paidBy, @paymentMethod, @note)`,
        )
        .run(input)
      return { id: Number(lastInsertRowid), ...input }
    },

    update(id: number, input: ExpenseInput): Expense {
      db.prepare(
        `UPDATE expenses SET date = @date, amount_cents = @amountCents, category = @category,
         paid_by = @paidBy, payment_method = @paymentMethod, note = @note WHERE id = @id`,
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

    close: () => db.close(),
  }
}

export type Ledger = ReturnType<typeof openLedger>
