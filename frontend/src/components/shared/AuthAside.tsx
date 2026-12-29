import Brand from './Brand'
import Icon from '../Icon'

type AuthAsideProps = {
  variant: 'admin' | 'client'
}

type Feature = {
  icon: 'calendar-check' | 'clock' | 'link' | 'shield-check'
  title: string
  description: string
}

const content: Record<AuthAsideProps['variant'], {
  eyebrow: string
  title: string
  accent: string
  description: string
  features: Feature[]
  note: string
}> = {
  admin: {
    eyebrow: 'ДЛЯ СПЕЦИАЛИСТОВ',
    title: 'Время работать',
    accent: 'в своём ритме.',
    description: 'Управляйте расписанием и принимайте записи онлайн — без переписки и ручных согласований.',
    features: [
      { icon: 'calendar-check', title: 'Расписание под контролем', description: 'Рабочие дни, часы и доступность в одном месте.' },
      { icon: 'link', title: 'Удобная запись для клиентов', description: 'Поделитесь персональной ссылкой на календарь.' },
      { icon: 'clock', title: 'Меньше организационных задач', description: 'Клиенты сами выбирают свободное время.' },
    ],
    note: 'Простое управление встречами каждый день.',
  },
  client: {
    eyebrow: 'ЛИЧНЫЙ КАБИНЕТ',
    title: 'Все ваши встречи',
    accent: 'в одном месте.',
    description: 'Проверяйте предстоящие записи и управляйте своими встречами в удобное время.',
    features: [
      { icon: 'calendar-check', title: 'Предстоящие встречи', description: 'Все актуальные записи собраны в одном списке.' },
      { icon: 'clock', title: 'Важные детали под рукой', description: 'Проверяйте дату, время и информацию о встрече.' },
      { icon: 'shield-check', title: 'Вход по номеру телефона', description: 'Без паролей — только подтверждение номера.' },
    ],
    note: 'Ваши записи всегда под рукой.',
  },
}

export default function AuthAside({ variant }: AuthAsideProps) {
  const copy = content[variant]

  return (
    <aside className={`auth-aside auth-aside-${variant}`} aria-label={copy.eyebrow}>
      <div className="auth-aside-topline">
        <Brand
          className="brand auth-aside-brand"
          markClassName="brand-mark auth-aside-mark"
          copyClassName="brand-text auth-aside-wordmark"
          label="ОНЛАЙН-ЗАПИСЬ"
        />
        <span className="auth-aside-status">ПРОСТО И ПОНЯТНО</span>
      </div>

      <div className="auth-aside-content">
        <p className="auth-aside-eyebrow">{copy.eyebrow}</p>
        <h1>{copy.title}<br /><span>{copy.accent}</span></h1>
        <p className="auth-aside-description">{copy.description}</p>

        <div className="auth-aside-features">
          {copy.features.map((feature) => (
            <div className="auth-aside-feature" key={feature.title}>
              <span className="auth-aside-feature-icon"><Icon name={feature.icon} size={19} /></span>
              <span className="auth-aside-feature-copy">
                <strong>{feature.title}</strong>
                <small>{feature.description}</small>
              </span>
            </div>
          ))}
        </div>

        <p className="auth-aside-note"><Icon name="check-circle" size={17} />{copy.note}</p>
      </div>

      <div className="auth-aside-footer">
        <span>© {new Date().getFullYear()} Ритм</span>
        <span>ОНЛАЙН-ЗАПИСЬ БЕЗ ЛИШНИХ СЛОЖНОСТЕЙ</span>
      </div>
    </aside>
  )
}
