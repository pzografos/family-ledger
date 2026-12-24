export const PAYMENT_METHODS = ['card', 'cash'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]
export const PAYMENT_LABELS: Record<PaymentMethod, string> = { card: 'Card', cash: 'Cash' }

export interface ExpenseInput {
  /** YYYY-MM-DD */
  date: string
  /** Euro cents, so sums are exact */
  amountCents: number
  category: string
  /** Empty when the category has no subcategories */
  subcategory: string
  paidBy: string
  paymentMethod: PaymentMethod
  note: string
}

export interface Expense extends ExpenseInput {
  id: number
}

export const GROUP_BY = ['category', 'subcategory', 'person', 'month'] as const
export type GroupBy = (typeof GROUP_BY)[number]

export interface SummaryRow {
  key: string
  totalCents: number
  count: number
}

export interface Subcategory {
  id: number
  name: string
}

export interface Category extends Subcategory {
  subcategories: Subcategory[]
}

export interface User {
  id: number
  name: string
}

export interface Session {
  /** Null when not logged in */
  user: User | null
  /** True until the first user is created */
  needsSetup: boolean
}

/** Inclusive on both ends; a missing bound is open. */
export interface DateRange {
  from?: string
  to?: string
}
