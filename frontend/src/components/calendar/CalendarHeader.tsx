import { Link } from 'react-router-dom'
import { BOOKING_CAPACITY } from '../../api/client'
import type { CalendarData } from '../../pages/CalendarPage'
import Icon from '../Icon'

type CalendarHeaderSkeletonShape = {
  providerName: string | null
  providerSubtitle: string | null
  providerSchedule: string[] | null
  hasSchedule: boolean
}

type Props = {
  data: CalendarData | null
  skeletonShape?: CalendarHeaderSkeletonShape
}

export default function CalendarHeader({ data, skeletonShape }: Props) {
  const isSkeleton = skeletonShape !== undefined
  const providerName = data
    ? data.admin.businessName || data.admin.name
    : skeletonShape?.providerName ?? null
  const providerSubtitle = data
    ? (data.admin.businessName ? data.admin.name : 'Личный календарь')
    : skeletonShape?.providerSubtitle ?? null
  const hasSchedule = data
    ? Boolean(data.schedule)
    : skeletonShape?.hasSchedule !== false
  const providerSchedule = data?.schedule
    ? [
        '60 минут',
        data.schedule.maxParticipants === BOOKING_CAPACITY.individual
          ? 'Индивидуально'
          : `Группа до ${data.schedule.maxParticipants} человек`,
        `${data.schedule.startTime}–${data.schedule.endTime}`,
      ]
    : skeletonShape?.providerSchedule ?? ['60 минут', 'Индивидуально', '09:00–18:00']

  return (
    <>
      <header className="calendar-topbar">
        <Link
          className="calendar-brand"
          to="/"
          aria-label="Ритм — главная"
          tabIndex={isSkeleton ? -1 : undefined}
        >
          <span className="calendar-brand-mark"><Icon name="calendar-check" size={18} /></span>
          <span className="calendar-brand-copy"><strong>ритм</strong><small>ОНЛАЙН-ЗАПИСЬ</small></span>
        </Link>
        <Link className="calendar-topbar-note" to="/client" tabIndex={isSkeleton ? -1 : undefined}>Мои записи</Link>
      </header>

      <section className="calendar-hero">
        <div className="calendar-hero-copy">
          <p className="calendar-overline">ЗАПИСЬ К СПЕЦИАЛИСТУ</p>
          <h1>Выберите время</h1>
          <p>{data?.timeZone ? (data.timeZone === 'Europe/Moscow' ? 'Время московское (МСК)' : `Часовой пояс — ${data.timeZone}`) : 'Свободные даты и интервалы для встречи.'}</p>
        </div>

        <div className="calendar-provider-block">
          <div className="calendar-provider-card">
            <span className={`calendar-provider-avatar${isSkeleton && !providerName ? ' is-skeleton' : ''}`}>
              {providerName?.charAt(0).toUpperCase() ?? 'А'}
            </span>
            <span className="calendar-provider-copy">
              <small>СПЕЦИАЛИСТ</small>
              <strong className={isSkeleton && !providerName ? 'calendar-skeleton-provider-name' : undefined}>
                {providerName ?? 'Имя специалиста'}
              </strong>
              <span className={isSkeleton && !providerSubtitle ? 'calendar-skeleton-provider-subtitle' : undefined}>
                {providerSubtitle ?? 'Личный календарь'}
              </span>
            </span>
          </div>
          {hasSchedule && (
            <div className="calendar-provider-meta">
              {providerSchedule.map((item, index) => (
                <span
                  key={`${item}-${index}`}
                  className={isSkeleton && !skeletonShape?.providerSchedule
                    ? `calendar-skeleton-provider-meta calendar-skeleton-provider-meta-${index + 1}`
                    : undefined}
                >
                  {item}
                </span>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  )
}
