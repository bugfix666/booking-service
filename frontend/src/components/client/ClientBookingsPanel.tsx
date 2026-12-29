import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BOOKING_STATUS, type BookingStatus, type ClientBooking } from '../../api/client'
import { formatCalendarDate } from '../../utils/calendar'
import Icon from '../Icon'

const PAGE_SIZE = 3
const statusText: Record<BookingStatus, string> = {
  [BOOKING_STATUS.confirmed]: 'Подтверждена',
  [BOOKING_STATUS.inProgress]: 'Идёт сейчас',
  [BOOKING_STATUS.past]: 'Прошла',
  [BOOKING_STATUS.cancelled]: 'Отменена',
}
function isActive(status: BookingStatus) {
  return status === BOOKING_STATUS.confirmed || status === BOOKING_STATUS.inProgress
}

const filters = [
  { title: 'Все', matches: () => true },
  { title: 'Активные', matches: isActive },
  { title: 'Прошедшие', matches: (status: BookingStatus) => status === BOOKING_STATUS.past },
  { title: 'Отменены', matches: (status: BookingStatus) => status === BOOKING_STATUS.cancelled },
]

type Props = {
  bookings: ClientBooking[]
  error: string
  bookingsUnavailable: boolean
  onRetryBookings?: () => void
  cancellingId: string | null
  confirmCancelId: string | null
  onRequestCancel: (id: string | null) => void
  onConfirmCancel: (id: string) => void
}

export default function ClientBookingsPanel({
  bookings, error, bookingsUnavailable, onRetryBookings, cancellingId, confirmCancelId, onRequestCancel, onConfirmCancel,
}: Props) {
  const [filter, setFilter] = useState(filters[0])
  const [requestedPage, setPage] = useState(0)
  const visible = bookings.filter(({ status }) => filter.matches(status))
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const page = Math.min(requestedPage, pageCount - 1)
  const offset = page * PAGE_SIZE

  function changePage(next: number) {
    onRequestCancel(null)
    setPage(next)
  }

  return (
    <section className="panel client-bookings-panel">
      <div className="bookings-panel-heading">
        <div><p className="eyebrow">ВАШ КАЛЕНДАРЬ</p><h2>Записи</h2></div>
        <div className="filter-tabs" role="tablist" aria-label="Фильтр записей">
          {filters.map((tab) => (
            <button type="button" role="tab" key={tab.title} aria-selected={filter === tab}
              onClick={() => { setFilter(tab); changePage(0) }}>
              {tab.title} <span>{bookings.filter(({ status }) => tab.matches(status)).length}</span>
            </button>
          ))}
        </div>
      </div>
      {error && (
        <div className="form-alert booking-list-alert" role="alert">
          <Icon name="info" size={17} />{error}
          {onRetryBookings && <button type="button" className="button button-quiet-small" onClick={onRetryBookings}>Обновить список</button>}
        </div>
      )}
      {!bookingsUnavailable && (visible.length === 0 ? (
        <div className="inline-empty bookings-empty">
          <span className="empty-icon"><Icon name="calendar" size={24} /></span>
          <h3>{bookings.length === 0 ? 'Пока нет записей' : 'В этом разделе пусто'}</h3>
          <p>{bookings.length === 0 ? 'Когда вы запишетесь к специалисту, встреча появится здесь.' : 'Попробуйте выбрать другой фильтр.'}</p>
          {bookings.length === 0 && <Link className="button button-primary" to="/">На главную <Icon name="arrow-right" size={16} /></Link>}
        </div>
      ) : (
        <div className="booking-list">
          {visible.slice(offset, offset + PAGE_SIZE).map((booking) => {
            const { id, status, date, startTime, adminName, businessName } = booking
            return (
              <article className={status === BOOKING_STATUS.cancelled ? 'client-booking-item cancelled' : 'client-booking-item'} key={id}>
                <time className="booking-date-tile" dateTime={date}>
                  <span>{formatCalendarDate(date, { weekday: 'short' })}</span>
                  <strong>{formatCalendarDate(date, { day: '2-digit' })}</strong>
                  <small>{formatCalendarDate(date, { month: 'short' })}</small>
                  <small>{date.slice(0, 4)}</small>
                </time>
                <div className="booking-info">
                  <div className="booking-info-title">
                    <h3>{businessName || adminName}</h3>
                    <span className={isActive(status) ? 'booking-status status-active' : 'booking-status status-cancelled'}><i />{statusText[status]}</span>
                  </div>
                  <p>{businessName ? 'Специалист: ' + adminName : 'Встреча со специалистом'}</p>
                  <div className="booking-time"><Icon name="clock" size={14} /> {startTime} · 60 минут</div>
                </div>
                <div className="booking-item-action">
                  {status === BOOKING_STATUS.confirmed && (confirmCancelId === id ? (
                    <div className="cancel-confirm">
                      <span>Отменить?</span>
                      <button type="button" className="button button-danger-small" disabled={cancellingId !== null}
                        onClick={() => onConfirmCancel(id)}>{cancellingId === id ? '…' : 'Да'}</button>
                      <button type="button" className="button button-quiet-small" onClick={() => onRequestCancel(null)}>Нет</button>
                    </div>
                  ) : (
                    <button type="button" className="button button-text-danger" disabled={cancellingId !== null}
                      onClick={() => onRequestCancel(id)}>Отменить запись</button>
                  ))}
                </div>
              </article>
            )
          })}
        </div>
      ))}
      {pageCount > 1 ? (
        <nav className="booking-pagination" aria-label="Страницы записей">
          <span>{offset + 1}–{Math.min(offset + PAGE_SIZE, visible.length)} из {visible.length}</span>
          <div>
            <button type="button" aria-label="Предыдущие записи" disabled={page === 0} onClick={() => changePage(page - 1)}><Icon name="chevron-left" size={18} /></button>
            <strong>{page + 1} / {pageCount}</strong>
            <button type="button" aria-label="Следующие записи" disabled={page >= pageCount - 1} onClick={() => changePage(page + 1)}><Icon name="chevron-right" size={18} /></button>
          </div>
        </nav>
      ) : <div className="booking-pagination-placeholder" aria-hidden="true" />}
    </section>
  )
}
