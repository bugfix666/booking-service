export function formatCalendarDate(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('ru-RU', options).format(new Date(`${date}T12:00:00`))
}

export function addMinutesToTime(time: string, minutes: number): string {
  const [hours, minute] = time.split(':').map(Number)
  const totalMinutes = (hours * 60 + minute + minutes) % (24 * 60)
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`
}
