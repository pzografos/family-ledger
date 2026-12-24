/** Local calendar date as YYYY-MM-DD (toISOString would give the UTC date). */
export function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** First and last day of the month `offset` months from the given date. */
export function monthRange(now: Date, offset = 0) {
  const year = now.getFullYear()
  const month = now.getMonth() + offset
  return { from: isoDate(new Date(year, month, 1)), to: isoDate(new Date(year, month + 1, 0)) }
}

export function yearRange(now: Date) {
  return { from: `${now.getFullYear()}-01-01`, to: `${now.getFullYear()}-12-31` }
}
