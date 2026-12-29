import { Link } from 'react-router-dom'
import Icon from '../Icon'

type Props = {
  hasSchedule: boolean
  calendarPath: string
  copied: boolean
  onCopy: () => void
}

export default function CalendarSharePanel({ hasSchedule, calendarPath, copied, onCopy }: Props) {
  return (
    <>
      <section className="terminal-share-card">
        <div className="terminal-share-heading">
          <small>{hasSchedule ? 'ССЫЛКА ГОТОВА' : 'ССЫЛКА ПОЯВИТСЯ ПОСЛЕ СОХРАНЕНИЯ'}</small>
        </div>
        <h2>Ссылка для клиентов</h2>
        {hasSchedule ? (
          <>
            <div className="terminal-share-url">
              <span>{window.location.host}{calendarPath}</span>
            </div>
            <div className="terminal-share-actions">
              <button type="button" onClick={onCopy} aria-label={copied ? 'Скопировано' : 'Скопировать ссылку'} title={copied ? 'Скопировано' : 'Скопировать ссылку'}>
                <Icon name={copied ? 'check' : 'copy'} size={18} />
              </button>
              <Link className="terminal-open-calendar" to={calendarPath} target="_blank" rel="noreferrer">Открыть календарь <Icon name="arrow-up-right" size={16} /></Link>
            </div>
          </>
        ) : (
          <p className="terminal-share-pending">Сохраните расписание, чтобы получить ссылку.</p>
        )}
      </section>
      <div className="terminal-mobile-share">
        {hasSchedule ? (
          <>
            <span>Ссылка готова</span>
            <button type="button" onClick={onCopy} aria-label={copied ? 'Скопировано' : 'Скопировать ссылку'} title={copied ? 'Скопировано' : 'Скопировать ссылку'}><Icon name={copied ? 'check' : 'copy'} size={18} /></button>
            <Link to={calendarPath} target="_blank" rel="noreferrer">
              Открыть календарь <Icon name="arrow-up-right" size={17} />
            </Link>
          </>
        ) : <span>Сохраните расписание — появится ссылка</span>}
      </div>
    </>
  )
}
