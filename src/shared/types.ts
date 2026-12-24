export const PAYMENT_METHODS = ['card', 'cash'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]
export const PAYMENT_LABELS: Record<PaymentMethod, string> = { card: 'Card', cash: 'Cash' }

export interface ExpenseInput {
  /** YYYY-MM-DD */
  date: string
  /** Euro cents, so sums are exact */
  amountCents: number
  category: string
  paidBy: string
  paymentMethod: PaymentMethod
  note: string
}

export interface Expense extends ExpenseInput {
  id: number
}

export const GROUP_BY = ['category', 'person', 'month'] as const
export type GroupBy = (typeof GROUP_BY)[number]

export interface SummaryRow {
  key: string
  totalCents: number
  count: number
}

export interface Config {
  categories: string[]
  members: string[]
}

/** Inclusive on both ends; a missing bound is open. */
export interface DateRange {
  from?: string
  to?: string
}
