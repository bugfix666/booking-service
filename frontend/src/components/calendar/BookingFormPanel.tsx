import type { SubmitEvent, MouseEvent } from 'react'
import type { BookingSlot, Client } from '../../api/client'
import Icon from '../Icon'
import PhoneField from '../shared/PhoneField'
import { addMinutesToTime, formatCalendarDate } from '../../utils/calendar'

type Props = {
  selected: BookingSlot | null
  mobileBookingOpen: boolean
  form: { firstName: string; lastName: string; phone: string }
  setForm: (form: Props['form']) => void
  error: string
  saving: boolean
  session: { status: 'loading' | 'guest' | 'error' } | { status: 'ready'; client: Client }
  onRetrySession: () => void
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void
  onCloseMobile: () => void
  onBackdropClick: (event: MouseEvent<HTMLElement>) => void
}

export default function BookingFormPanel({ selected, mobileBookingOpen, form, setForm, error, saving, session, onRetrySession, onSubmit, onCloseMobile, onBackdropClick }: Props) {
  return (
    <aside
      className={`booking-aside${mobileBookingOpen ? ' mobile-booking-open' : ''}`}
      role={mobileBookingOpen ? 'dialog' : undefined}
      aria-modal={mobileBookingOpen || undefined}
      aria-label={mobileBookingOpen ? 'Подтверждение записи' : undefined}
      onClick={onBackdropClick}
    >
      {selected ? (
        <section className="booking-form-panel">
          {mobileBookingOpen && <button type="button" className="booking-modal-close" aria-label="Закрыть форму" onClick={onCloseMobile} disabled={saving}>
            <Icon name="x" size={18} />
          </button>}
          <div className="booking-form-heading">
            <h2>Данные для записи</h2>
          </div>
          <div className="selected-slot-summary">
            <small>ВЫ ВЫБРАЛИ</small>
            <strong>{formatCalendarDate(selected.date, { day: 'numeric', month: 'long' })}</strong>
            <span>{formatCalendarDate(selected.date, { weekday: 'long' })} · {selected.startTime}–{addMinutesToTime(selected.startTime, 60)}</span>
          </div>
          {error && <div className="form-alert booking-form-alert" role="alert"><Icon name="info" size={17} />{error}</div>}
          {session.status === 'loading' ? <p role="status">Проверяем данные клиента…</p> : session.status === 'error' ? <div className="form-stack"><p>Не удалось загрузить данные клиента.</p><button type="button" className="button button-light button-full" onClick={onRetrySession}>Повторить</button></div> : <form onSubmit={onSubmit} className="form-stack">
            {session.status === 'ready' ? <div className="selected-slot-summary"><small>ВЫ ЗАПИСЫВАЕТЕСЬ КАК</small><strong>{session.client.firstName} {session.client.lastName}</strong><span>{session.client.phone}</span></div> : <>
            <PhoneField id="client-phone" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} />
            </>}
            <button type="submit" className="button button-primary button-full button-large" disabled={saving}>
              {saving ? 'Подтверждаем…' : 'Подтвердить запись'}
            </button>
          </form>}
          {session.status === 'guest' && <p className="secure-note">Номер телефона нужен для подтверждения записи.</p>}
        </section>
      ) : (
        <section className="booking-placeholder">
          <p className="calendar-section-kicker">ЗАПИСЬ</p>
          <h3>Выберите время</h3>
          <p>После выбора интервала здесь появится форма подтверждения.</p>
        </section>
      )}
    </aside>
  )
}
