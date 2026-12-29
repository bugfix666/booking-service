import Icon from '../Icon'
import CalendarHeader from '../calendar/CalendarHeader'
import CalendarDateTimeBoard, { type CalendarBoardSkeletonShape } from '../calendar/CalendarDateTimeBoard'
import BookingFormPanel from '../calendar/BookingFormPanel'

export type CalendarLoadingShape = CalendarBoardSkeletonShape & {
  providerName: string | null
  providerSubtitle: string | null
  providerSchedule: string[]
  hasSchedule: boolean
}

type LoadingStateProps = {
  message: string
  className?: string
  calendarShape?: CalendarLoadingShape
}

function CalendarLoadingState({ message, shape }: { message: string; shape: CalendarLoadingShape }) {
  return (
    <main className="calendar-page calendar-page-skeleton" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{message}</span>

      <CalendarHeader
        data={null}
        skeletonShape={{
          providerName: shape.providerName,
          providerSubtitle: shape.providerSubtitle,
          providerSchedule: shape.providerSchedule,
          hasSchedule: shape.hasSchedule,
        }}
      />

      {shape.hasSchedule ? (
        <div className="calendar-booking-layout">
          <CalendarDateTimeBoard skeleton={shape} />
          <BookingFormPanel
            selected={null}
            mobileBookingOpen={false}
            form={{ firstName: '', lastName: '', phone: '' }}
            setForm={() => undefined}
            error=""
            saving={false}
            session={{ status: 'loading' }}
            onRetrySession={() => undefined}
            onSubmit={(event) => event.preventDefault()}
            onCloseMobile={() => undefined}
            onBackdropClick={() => undefined}
          />
        </div>
      ) : (
        <section className="calendar-no-schedule">
          <Icon name="calendar-heart" size={30} />
          <h2>Расписание скоро появится</h2>
          <p>Специалист ещё настраивает доступное время.</p>
        </section>
      )}
    </main>
  )
}

export default function LoadingState({ message, className = 'loading-state', calendarShape }: LoadingStateProps) {
  if (className === 'calendar-loading' && calendarShape) {
    return <CalendarLoadingState message={message} shape={calendarShape} />
  }

  return (
    <main className={className} role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <p>{message}</p>
    </main>
  )
}
