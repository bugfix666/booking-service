import { Link } from 'react-router-dom'
import type { SubmitEvent } from 'react'
import Icon from '../Icon'
import OtpVerificationModal from '../OtpVerificationModal'
import Brand from '../shared/Brand'
import PhoneField from '../shared/PhoneField'
import AuthAside from '../shared/AuthAside'
import ClientProfileFields from './ClientProfileFields'

type Props = {
  form: { firstName: string; lastName: string; phone: string }
  setForm: (form: Props['form']) => void
  error: string
  sessionNotice: string
  saving: boolean
  otpOpen: boolean
  requiresName: boolean
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void
  onVerify: (code: string) => Promise<void>
  onCloseOtp: () => void
}

export default function ClientLoginView({ form, setForm, error, sessionNotice, saving, otpOpen, requiresName, onSubmit, onVerify, onCloseOtp }: Props) {
  return (
    <main className="auth-layout client-login-layout">
      <AuthAside variant="client" />

      <section className="auth-panel">
        <div className="auth-card client-login-card">
          <Brand className="brand auth-brand" />

          <div className="auth-card-heading">
            <p className="auth-card-eyebrow">ЛИЧНЫЙ КАБИНЕТ</p>
            <h2>Мои записи</h2>
            <p>Введите номер телефона, который использовали при записи, чтобы открыть свои встречи.</p>
          </div>

          <form onSubmit={onSubmit} className="form-stack">
            {sessionNotice && <p className="form-alert is-error" role="status">{sessionNotice}</p>}
            <PhoneField id="login-phone" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} />

            <button type="submit" className="button button-primary button-full button-large auth-submit" disabled={saving}>
              {saving ? 'Входим…' : 'Продолжить'}
              {!saving && <Icon name="arrow-right" size={17} />}
            </button>
          </form>

          <p className="auth-help-note"><Icon name="shield-check" size={16} />Вход выполняется по коду подтверждения.</p>
          <p className="auth-back"><Link to="/"><Icon name="chevron-left" size={15} />На главную</Link></p>
        </div>
      </section>

      <OtpVerificationModal open={otpOpen} phone={form.phone} error={error} saving={saving} onClose={onCloseOtp} onVerify={onVerify}>
        {requiresName && <ClientProfileFields form={form} setForm={setForm} saving={saving} idPrefix="login" />}
      </OtpVerificationModal>
    </main>
  )
}
