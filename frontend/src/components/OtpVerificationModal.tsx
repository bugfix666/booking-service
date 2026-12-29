import { useEffect, useRef, useState, type SubmitEvent, type KeyboardEvent, type ClipboardEvent, type ReactNode } from 'react'
import Icon from './Icon'
import { formatPhoneInput } from '../utils/phone'

type Props = {
  open: boolean
  phone: string
  error: string
  saving: boolean
  onClose: () => void
  onVerify: (code: string) => Promise<void>
  children?: ReactNode
}

const OTP_LENGTH = 4

export default function OtpVerificationModal({ open, phone, error, saving, onClose, onVerify, children }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const inputRefs = useRef<Array<HTMLInputElement | null>>([])
  const [digits, setDigits] = useState<string[]>(Array.from({ length: OTP_LENGTH }, () => ''))
  const [hasEdited, setHasEdited] = useState(false)
  const displayPhone = formatPhoneInput(phone) || phone

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      setDigits(Array.from({ length: OTP_LENGTH }, () => ''))
      setHasEdited(false)
      dialog.showModal()
      window.requestAnimationFrame(() => inputRefs.current[0]?.focus())
    } else if (!open && dialog.open) {
      dialog.close()
    }

    return () => {
      if (dialog.open) dialog.close()
    }
  }, [open])

  function updateDigits(nextDigits: string[], focusIndex?: number) {
    setDigits(nextDigits)
    setHasEdited(true)
    if (focusIndex !== undefined) inputRefs.current[focusIndex]?.focus()
  }

  function handleChange(index: number, value: string) {
    const numeric = value.replace(/\D/g, '')
    if (!numeric) {
      const next = [...digits]
      next[index] = ''
      updateDigits(next)
      return
    }

    const next = [...digits]
    for (const [offset, digit] of [...numeric].slice(0, OTP_LENGTH - index).entries()) {
      next[index + offset] = digit
    }
    const nextFocus = Math.min(index + numeric.length, OTP_LENGTH - 1)
    updateDigits(next, nextFocus)
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault()
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH)
    if (!pasted) return
    const next = Array.from({ length: OTP_LENGTH }, (_, index) => pasted[index] ?? '')
    updateDigits(next, Math.min(pasted.length, OTP_LENGTH - 1))
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits]
      next[index - 1] = ''
      updateDigits(next, index - 1)
    } else if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault()
      inputRefs.current[index - 1]?.focus()
    } else if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      event.preventDefault()
      inputRefs.current[index + 1]?.focus()
    }
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    const code = digits.join('')
    if (code.length !== OTP_LENGTH || saving) return
    setHasEdited(false)
    await onVerify(code)
  }

  return (
    <dialog
      ref={dialogRef}
      className="otp-dialog"
      aria-labelledby="otp-dialog-title"
      aria-describedby="otp-dialog-description"
      onCancel={(event) => { event.preventDefault(); if (!saving) onClose() }}
      onClick={(event) => { if (event.target === dialogRef.current && !saving) onClose() }}
    >
      <button type="button" className="otp-dialog-close" aria-label="Закрыть" onClick={onClose} disabled={saving}>
        <Icon name="x" size={21} />
      </button>
      <div className="otp-dialog-mark"><Icon name="shield-check" size={25} /></div>
      <p className="eyebrow">ПОДТВЕРЖДЕНИЕ НОМЕРА</p>
      <h2 id="otp-dialog-title">Введите код</h2>
      <p id="otp-dialog-description" className="otp-dialog-description">Подтвердите номер телефона, чтобы продолжить.</p>
      <div className="otp-phone-line"><Icon name="phone" size={19} /><strong>{displayPhone}</strong></div>

      <form onSubmit={submit} className="otp-dialog-form">
        <div className="otp-digit-group" role="group" aria-label="Четырёхзначный код подтверждения">
          {digits.map((digit, index) => (
            <input
              // A fixed index is the stable identity for each OTP position.
              key={index}
              ref={(element) => { inputRefs.current[index] = element }}
              type="text"
              inputMode="numeric"
              autoComplete={index === 0 ? 'one-time-code' : 'off'}
              pattern="[0-9]*"
              maxLength={index === 0 ? OTP_LENGTH : 1}
              value={digit}
              aria-label={`Цифра ${index + 1}`}
              aria-invalid={Boolean(error && !hasEdited)}
              onChange={(event) => handleChange(index, event.target.value)}
              onKeyDown={(event) => handleKeyDown(index, event)}
              onPaste={handlePaste}
              disabled={saving}
            />
          ))}
        </div>

        {children}

        <div className={`form-alert otp-dialog-error${error && !hasEdited ? ' is-visible' : ''}`} role="alert" aria-live="polite" aria-hidden={!error || hasEdited}><Icon name="info" size={18} /><span>{error && !hasEdited ? error : ''}</span></div>

        <button type="submit" className="button button-primary button-full button-large otp-confirm-button" disabled={saving || digits.join('').length !== OTP_LENGTH}>
          {saving ? 'Проверяем код…' : 'Подтвердить и продолжить'}
          {!saving && <Icon name="arrow-right" size={18} />}
        </button>
      </form>

      <p className="otp-demo-note"><Icon name="info" size={15} /><span>SMS не отправляется. Введите код из инструкции к демо.</span></p>
      <button type="button" className="otp-change-phone" onClick={onClose} disabled={saving}>Изменить номер телефона</button>
    </dialog>
  )
}
