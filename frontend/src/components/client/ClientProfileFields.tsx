import { useEffect, useRef } from 'react'

type ProfileForm = { firstName: string; lastName: string; phone: string }

export default function ClientProfileFields({ form, setForm, saving, idPrefix }: {
  form: ProfileForm
  setForm: (form: ProfileForm) => void
  saving: boolean
  idPrefix: string
}) {
  const firstNameRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!saving) firstNameRef.current?.focus()
  }, [saving])

  return <div className="otp-profile-fields">
    <p className="otp-profile-hint" role="status">Это первый вход с этим номером. Укажите имя и фамилию для создания профиля.</p>
    <div className="form-grid-two">
      <div className="field">
        <label htmlFor={`${idPrefix}-first-name`}>Имя</label>
        <input ref={firstNameRef} id={`${idPrefix}-first-name`} autoComplete="given-name" required maxLength={100} placeholder="Ваше имя" value={form.firstName} disabled={saving} onChange={(event) => setForm({ ...form, firstName: event.target.value })} />
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-last-name`}>Фамилия</label>
        <input id={`${idPrefix}-last-name`} autoComplete="family-name" required maxLength={100} placeholder="Ваша фамилия" value={form.lastName} disabled={saving} onChange={(event) => setForm({ ...form, lastName: event.target.value })} />
      </div>
    </div>
  </div>
}
