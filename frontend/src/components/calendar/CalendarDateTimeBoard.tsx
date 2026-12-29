import type { BookingSlot } from '../../api/client'
import Icon from '../Icon'
import { formatCalendarDate } from '../../utils/calendar'

type DateGroup = [string, BookingSlot[]]
type PageMotion = 'idle' | 'next' | 'previous'

export type CalendarBoardSkeletonShape = {
  dates: string[]
  selectedDate: string | null
  datePage: number
  datePageCount: number
  availableSlotCount: number
  slotPage: number
  slotPageCount: number
  slotCount: number
  slotCapacityLabels: boolean[]
}

type InteractiveProps = {
  slotsByDate: DateGroup[]
  selectedDate: string | null
  datePage: number
  datePageCount: number
  dateStripDates: DateGroup[]
  selectedDaySlots: BookingSlot[]
  slotPage: number
  slotPageCount: number
  visibleSlots: BookingSlot[]
  datePageMotion: PageMotion
  selected: BookingSlot | null
  onDatePage: (page: number) => void
  onDateAnimationEnd: () => void
  onSelectDate: (date: string) => void
  onSlotPage: (page: number) => void
  onSelectSlot: (slot: BookingSlot) => void
}

type Props = InteractiveProps | { skeleton: CalendarBoardSkeletonShape }

export default function CalendarDateTimeBoard(props: Props) {
  const isSkeleton = 'skeleton' in props
  const skeleton = isSkeleton ? props.skeleton : null
  const interactive = isSkeleton ? null : props

  const slotsByDate = interactive?.slotsByDate ?? []
  const selectedDate = skeleton?.selectedDate ?? interactive?.selectedDate ?? null
  const datePage = skeleton?.datePage ?? interactive?.datePage ?? 0
  const datePageCount = skeleton?.datePageCount ?? interactive?.datePageCount ?? 1
  const datePageMotion = interactive?.datePageMotion ?? 'idle'
  const slotPage = skeleton?.slotPage ?? interactive?.slotPage ?? 0
  const slotPageCount = skeleton?.slotPageCount ?? interactive?.slotPageCount ?? 1
  const selectedDaySlots = interactive?.selectedDaySlots ?? []
  const visibleSlots = interactive?.visibleSlots ?? []
  const dateItems: DateGroup[] = skeleton
    ? skeleton.dates.map((date) => [date, []])
    : interactive?.dateStripDates ?? []
  const isEmpty = skeleton ? skeleton.dates.length === 0 : slotsByDate.length === 0

  return (
    <section className="calendar-board">
      <div className="calendar-board-heading">
        <h2>Выберите дату и время</h2>
      </div>

      {isEmpty ? (
        <div className="calendar-empty-slots">
          <span><Icon name="calendar-heart" size={27} /></span>
          <h3>Свободных дат пока нет</h3>
          <p>Попробуйте заглянуть немного позже.</p>
        </div>
      ) : (
        <>
          <div className={`calendar-date-heading calendar-nav-${datePageMotion}`}>
            <span>ДАТА</span>
            {datePageCount > 1 && (
              <div className="calendar-pager calendar-date-pager">
                <button
                  type="button"
                  aria-label="Предыдущие даты"
                  disabled={isSkeleton || datePage === 0 || datePageMotion !== 'idle'}
                  tabIndex={isSkeleton ? -1 : undefined}
                  onClick={() => interactive?.onDatePage(datePage - 1)}
                >
                  <Icon name="chevron-left" size={19} />
                </button>
                <small aria-live={isSkeleton ? undefined : 'polite'}>
                  {datePage + 1}<span> из {datePageCount}</span>
                </small>
                <button
                  type="button"
                  aria-label="Следующие даты"
                  disabled={isSkeleton || datePage >= datePageCount - 1 || datePageMotion !== 'idle'}
                  tabIndex={isSkeleton ? -1 : undefined}
                  onClick={() => interactive?.onDatePage(datePage + 1)}
                >
                  <Icon name="chevron-right" size={19} />
                </button>
              </div>
            )}
          </div>

          <div className="calendar-date-viewport">
            <div
              className={`calendar-date-grid calendar-date-step-${datePageMotion}`}
              role="group"
              aria-label="Доступные даты"
              onAnimationEnd={isSkeleton ? undefined : (event) => {
                if (event.target === event.currentTarget) interactive?.onDateAnimationEnd()
              }}
            >
              {dateItems.map(([date, slots], index) => {
                const active = selectedDate === date
                const available = slots.filter((slot) => slot.available > 0).length
                const formattedDate = formatCalendarDate(date, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })
                const isIncomingEdge = !isSkeleton && (
                  (datePageMotion === 'next' && index === dateItems.length - 1)
                  || (datePageMotion === 'previous' && index === 0)
                )

                return (
                  <button
                    type="button"
                    key={date}
                    disabled={isSkeleton}
                    className={`calendar-date-option${active ? ' active' : ''}${isSkeleton ? ' is-skeleton' : ''}`}
                    aria-label={`${formattedDate}, ${available} свободных временных интервалов`}
                    aria-pressed={active}
                    aria-hidden={isSkeleton || isIncomingEdge || undefined}
                    tabIndex={isSkeleton || isIncomingEdge ? -1 : undefined}
                    onClick={() => interactive?.onSelectDate(date)}
                  >
                    <span>{formatCalendarDate(date, { weekday: 'short' })}</span>
                    <strong>{formatCalendarDate(date, { day: 'numeric' })}</strong>
                    <small>{formatCalendarDate(date, { month: 'short' })}</small>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="calendar-time-heading">
            <div>
              <span>ВРЕМЯ</span>
              <h3>
                {selectedDate
                  ? formatCalendarDate(selectedDate, {
                      weekday: 'long',
                      day: 'numeric',
                      month: 'long',
                    })
                  : 'Доступное время'}
              </h3>
            </div>
            <div className="calendar-slot-pager">
              <span>{skeleton?.availableSlotCount ?? selectedDaySlots.filter((slot) => slot.available > 0).length} свободно</span>
              {slotPageCount > 1 && (
                <div className="calendar-pager">
                  <button
                    type="button"
                    aria-label="Предыдущее время"
                    disabled={isSkeleton || slotPage === 0}
                    tabIndex={isSkeleton ? -1 : undefined}
                    onClick={() => interactive?.onSlotPage(Math.max(0, slotPage - 1))}
                  >
                    <Icon name="chevron-left" size={15} />
                  </button>
                  <small>{slotPage + 1} / {slotPageCount}</small>
                  <button
                    type="button"
                    aria-label="Следующее время"
                    disabled={isSkeleton || slotPage >= slotPageCount - 1}
                    tabIndex={isSkeleton ? -1 : undefined}
                    onClick={() => interactive?.onSlotPage(Math.min(slotPageCount - 1, slotPage + 1))}
                  >
                    <Icon name="chevron-right" size={15} />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div
            key={`${selectedDate ?? 'none'}-${slotPage}`}
            className="calendar-slot-grid"
            aria-hidden={isSkeleton || undefined}
          >
            {skeleton
              ? Array.from({ length: skeleton.slotCount }, (_, index) => (
                  <button type="button" key={index} disabled className="calendar-slot is-skeleton" tabIndex={-1}>
                    <span>{`${String(9 + (index % 9)).padStart(2, '0')}:00`}</span>
                    {skeleton.slotCapacityLabels[index] !== false && <small>2 места</small>}
                  </button>
                ))
              : visibleSlots.map((slot) => {
                  const selectedSlot = interactive?.selected
                  const isSelected = selectedSlot !== null
                    && selectedSlot !== undefined
                    && selectedSlot.date === slot.date
                    && selectedSlot.startTime === slot.startTime
                  const unavailable = slot.available <= 0
                  const remainingSeats = slot.available === 1
                    ? '1 место'
                    : slot.available < 5
                      ? `${slot.available} места`
                      : `${slot.available} мест`

                  return (
                    <button
                      type="button"
                      key={`${slot.date}-${slot.startTime}`}
                      disabled={unavailable}
                      className={`calendar-slot${isSelected ? ' selected' : ''}${unavailable ? ' unavailable' : ''}`}
                      aria-pressed={isSelected}
                      onClick={() => interactive?.onSelectSlot(slot)}
                    >
                      <span>{slot.startTime}</span>
                      {(unavailable || slot.capacity > 1) && <small>{slot.started ? 'Началось' : unavailable ? 'Нет мест' : remainingSeats}</small>}
                    </button>
                  )
                })}
          </div>

          <div className="calendar-legend">
            {(skeleton?.availableSlotCount ?? selectedDaySlots.filter((slot) => slot.available > 0).length) > 0 && (
              <span><i className="calendar-legend-free" /> Свободно</span>
            )}
            <span><i className="calendar-legend-selected" /> Выбрано</span>
            <span className="calendar-duration"><Icon name="clock" size={13} /> 60 минут</span>
          </div>
        </>
      )}
    </section>
  )
}
