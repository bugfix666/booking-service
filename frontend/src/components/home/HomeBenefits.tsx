import { Link } from 'react-router-dom'
import Icon, { type IconName } from '../Icon'

const BENEFITS: { icon: IconName; number: string; title: string; text: string }[] = [
  { icon: 'calendar-check', number: '01', title: 'Ваш ритм — ваши правила', text: 'Выберите рабочие дни и часы. Мы покажем клиентам доступное время.' },
  { icon: 'link', number: '02', title: 'Одна ссылка для всех', text: 'Поделитесь календарём, чтобы клиенты могли записываться самостоятельно.' },
  { icon: 'users', number: '03', title: 'Встречи в удобном формате', text: 'Индивидуально или в группе — вы сами задаёте количество мест.' },
]

export default function HomeBenefits() {
  return (
    <>
      <section id="features" className="benefits-section" aria-labelledby="benefits-title">
        <div className="section-heading">
          <div><p className="home-section-kicker">ПРОЩЕ С КАЖДОЙ ВСТРЕЧЕЙ</p><h2 id="benefits-title">Меньше организационных задач.<br />Больше времени на главное.</h2></div>
          <p>Понятный календарь для вас и ваших клиентов — без лишних действий.</p>
        </div>
        <div className="benefit-grid">
          {BENEFITS.map((benefit) => (
            <article className="benefit-card" key={benefit.number}>
              <div className="benefit-card-top"><span className="benefit-icon"><Icon name={benefit.icon} size={22} /></span><span className="benefit-index">{benefit.number} / 03</span></div>
              <h3>{benefit.title}</h3><p>{benefit.text}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="cta-strip" aria-label="Начать пользоваться сервисом">
        <div><p className="home-section-kicker">ВАШЕ ВРЕМЯ ВАЖНО</p><h2>Пусть запись работает за вас.</h2><p>Создайте расписание и отправьте клиентам ссылку.</p></div>
        <Link className="cta-action" to="/admin">Начать настройку <Icon name="arrow-up-right" size={20} /></Link>
      </section>
    </>
  )
}
