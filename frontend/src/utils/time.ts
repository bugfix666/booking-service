export function parseTimePart(value: string, maximum: number): number | null {
  if (!/^\d{1,2}$/.test(value)) return null

  const parsed = Number(value)
  return parsed >= 0 && parsed <= maximum ? parsed : null
}

export function normalizeTimePart(value: string, maximum: number): string {
  const parsed = parseTimePart(value, maximum)
  return parsed === null ? value : String(parsed).padStart(2, '0')
}
