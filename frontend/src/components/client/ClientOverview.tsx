import { Link } from 'react-router-dom'
import type { Client } from '../../api/client'
import Icon from '../Icon'
import Brand from '../shared/Brand'

type Props = {
  client: Client
  onLogout: () => void
}

export default function ClientOverview({ client, onLogout }: Props) {
  return (
    <>
      <div className="client-cabinet-topbar">
        <Brand />
        <Link className="client-back-home" to="/">На главную</Link>
      </div>
      <div className="dashboard-heading client-heading">
        <div>
          <p className="eyebrow">ЛИЧНЫЙ КАБИНЕТ</p>
          <h1>Мои записи</h1>
          <p className="page-lead">{client.firstName} {client.lastName} · {client.phone}</p>
        </div>
        <button type="button" className="button button-outline" onClick={onLogout}>
          <Icon name="log-out" size={16} /> Выйти
        </button>
      </div>
    </>
  )
}
