import { Link } from 'react-router-dom'
import Icon from '../Icon'

const DAYS = [
  ['ПН', '15'], ['ВТ', '16'], ['СР', '17'], ['ЧТ', '18'],
  ['ПТ', '19'], ['СБ', '20'], ['ВС', '21'],
]

export default function HomeHero() {
  return (
    <section className="hero-section" aria-labelledby="home-title">
      <div className="hero-copy">
        <p className="hero-kicker"><span /> ОНЛАЙН-ЗАПИСЬ ДЛЯ ВАШЕГО ДЕЛА</p>
        <h1 id="home-title">Больше встреч.<br /><span>Меньше переписки.</span></h1>
        <p className="hero-lead">
          Ваше расписание — по одной ссылке. Клиенты сами выберут удобное время, а вы сможете сосредоточиться на своём деле.
        </p>
        <div className="hero-actions">
          <Link className="hero-primary-action" to="/admin">
            Создать расписание <Icon name="arrow-up-right" size={19} />
          </Link>
          <Link className="hero-secondary-action" to="/client">Найти мои записи <Icon name="arrow-right" size={18} /></Link>
        </div>
        <div className="hero-proof"><Icon name="check-circle" size={17} /> Настройка за несколько шагов <span /> Подходит для личных и групповых встреч</div>
      </div>

      <div className="hero-visual" aria-label="Пример страницы записи">
        <div className="hero-orbit hero-orbit-one" aria-hidden="true" />
        <div className="hero-orbit hero-orbit-two" aria-hidden="true" />
        <div className="calendar-preview">
          <div className="preview-window-bar"><span /><span /><span /><small>ПРИМЕР КАЛЕНДАРЯ</small></div>
          <div className="preview-body">
            <div className="preview-topline">
              <div className="preview-person">
                <span className="avatar avatar-dark">А</span>
                <div><strong>Анна Смирнова</strong><small>Студия Balance</small></div>
              </div>
              <span className="preview-badge"><span /> Открыта запись</span>
            </div>
            <div className="preview-divider" />
            <div className="preview-date-row"><div><small>ВЫБЕРИТЕ ДАТУ</small><strong>Март 2027</strong></div><span className="preview-date-arrows">‹ &nbsp; ›</span></div>
            <div className="preview-days">
              {DAYS.map(([day, date], index) => <span key={day} className={index === 2 ? 'day-selected' : ''}><small>{day}</small><strong>{date}</strong></span>)}
            </div>
            <div className="preview-date-row preview-time-heading"><div><small>СРЕДА, 17 МАРТА</small><strong>Свободное время</strong></div><span className="preview-duration"><Icon name="clock" size={15} /> 60 минут</span></div>
            <div className="preview-slots"><span>10:00</span><span className="slot-selected">11:00</span><span>12:00</span></div>
          </div>
        </div>
        <div className="hero-note"><span className="hero-note-icon"><Icon name="check" size={19} /></span><span><strong>Всё готово</strong><small>Время выбрано</small></span></div>
      </div>
    </section>
  )
}
