import { BOOKING_CAPACITY, type Schedule } from '../../api/client'
import { WORKING_DAYS } from './schedule'

export default function ScheduleSummary({ form }: { form: Schedule }) {
  const selectedDays = WORKING_DAYS.filter((day) => form.workingDays.includes(day.value))
  const formatDescription = form.maxParticipants >= BOOKING_CAPACITY.groupMinimum
    ? `Группа · ${form.maxParticipants} мест`
    : 'Индивидуально'

  return (
    <section className="terminal-summary-card">
      <div className="terminal-summary-heading"><strong>Текущие параметры</strong></div>
      <div className="terminal-summary-row"><span>Дни</span><strong>{selectedDays.length ? selectedDays.map((day) => day.short).join(' · ') : 'Не выбраны'}</strong></div>
      <div className="terminal-summary-row"><span>Время</span><strong>{form.startTime} — {form.endTime}</strong></div>
      <div className="terminal-summary-row"><span>Запись</span><strong>{formatDescription}</strong></div>
      <div className="terminal-summary-foot">Длительность встречи — 60 минут</div>
    </section>
  )
}
