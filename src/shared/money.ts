export const MAX_CENTS = 100_000_000

/** Parses "12", "12.5" or "12,50" to cents. Returns null for anything else, including zero. */
export function parseEuros(text: string): number | null {
  const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text.trim())
  if (!match) return null
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return cents > 0 && cents <= MAX_CENTS ? cents : null
}

const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' })

export const formatEuros = (cents: number) => euros.format(cents / 100)
