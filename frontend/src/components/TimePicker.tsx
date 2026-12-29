import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon'
import { normalizeTimePart, parseTimePart } from '../utils/time'

type Props = {
  id: string
  label: string
  compactLabel?: string
  value: string
  onChange: (value: string) => void
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export default function TimePicker({ id, label, compactLabel, value, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const [hourValue, setHourValue] = useState(value.slice(0, 2))
  const [minuteValue, setMinuteValue] = useState(value.slice(3, 5))
  const triggerRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLElement>(null)
  const hourInputRef = useRef<HTMLInputElement>(null)

  const hour = parseTimePart(hourValue, 23)
  const minute = parseTimePart(minuteValue, 59)
  const canConfirm = hour !== null && minute !== null
  const preview = `${hour === null ? '--' : pad(hour)}:${minute === null ? '--' : pad(minute)}`

  useEffect(() => {
    if (!open) return

    const alreadyLocked = document.body.classList.contains('time-picker-open')
    document.body.classList.add('time-picker-open')

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        return
      }

      if (event.key !== 'Tab') return

      const dialog = dialogRef.current
      const focusable = dialog?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [href], select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )

      if (!dialog || !focusable?.length) {
        event.preventDefault()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const activeElement = document.activeElement
      const focusIsOutside = !dialog.contains(activeElement)

      if (event.shiftKey && (activeElement === first || activeElement === dialog || focusIsOutside)) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (activeElement === last || focusIsOutside)) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    hourInputRef.current?.focus()
    hourInputRef.current?.select()

    return () => {
      if (!alreadyLocked) {
        document.body.classList.remove('time-picker-open')
      }
      window.removeEventListener('keydown', handleKeyDown)
      triggerRef.current?.focus()
    }
  }, [open])

  function showPicker() {
    setHourValue(value.slice(0, 2))
    setMinuteValue(value.slice(3, 5))
    setOpen(true)
  }

  function adjustHour(amount: number) {
    setHourValue(pad(((hour ?? 0) + amount + 24) % 24))
  }

  function adjustMinute(amount: number) {
    const totalMinutes = ((hour ?? 0) * 60 + (minute ?? 0) + amount + 1440) % 1440
    setHourValue(pad(Math.floor(totalMinutes / 60)))
    setMinuteValue(pad(totalMinutes % 60))
  }

  function confirm() {
    const confirmedHour = parseTimePart(hourValue, 23)
    const confirmedMinute = parseTimePart(minuteValue, 59)
    if (confirmedHour === null || confirmedMinute === null) return

    onChange(`${pad(confirmedHour)}:${pad(confirmedMinute)}`)
    setOpen(false)
  }

  function close() {
    setOpen(false)
  }

  const dialog = open ? createPortal(
    <div
      className="time-picker-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <section
        ref={dialogRef}
        id={`${id}-dialog`}
        className="time-picker-dialog time-picker-dialog--simple"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-dialog-title`}
        aria-describedby={`${id}-dialog-description`}
        tabIndex={-1}
      >
        <header className="time-picker-header">
          <div>
            <span className="time-picker-eyebrow">РАБОЧЕЕ ВРЕМЯ</span>
            <h2 id={`${id}-dialog-title`}>{label}</h2>
            <p id={`${id}-dialog-description`}>Укажите время в 24-часовом формате.</p>
          </div>
          <button type="button" className="time-picker-close" aria-label="Закрыть" onClick={close}>
            <Icon name="x" size={21} />
          </button>
        </header>

        <div className="time-picker-time-display" aria-live="polite" aria-atomic="true">
          <output>{preview}</output>
          <span>24 часа</span>
        </div>

        <div className="time-picker-steppers">
          <section className="time-picker-stepper" aria-label="Настройка часа">
            <label htmlFor={`${id}-hour`}>Часы</label>
            <div className="time-picker-stepper-controls">
              <button type="button" aria-label="Уменьшить час" onClick={() => adjustHour(-1)}>
                <Icon name="minus" size={18} />
              </button>
              <input
                ref={hourInputRef}
                id={`${id}-hour`}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                pattern="[0-9]{1,2}"
                value={hourValue}
                aria-label="Часы от 00 до 23"
                onChange={(event) => setHourValue(event.target.value)}
                onBlur={() => setHourValue(normalizeTimePart(hourValue, 23))}
                onKeyDown={(event) => { if (event.key === 'Enter' && canConfirm) confirm() }}
              />
              <button type="button" aria-label="Увеличить час" onClick={() => adjustHour(1)}>
                <Icon name="plus" size={18} />
              </button>
            </div>
            <small>00–23 · ввод вручную</small>
          </section>

          <section className="time-picker-stepper" aria-label="Настройка минут">
            <label htmlFor={`${id}-minute`}>Минуты</label>
            <div className="time-picker-stepper-controls">
              <button type="button" aria-label="Уменьшить на пять минут" onClick={() => adjustMinute(-5)}>
                <Icon name="minus" size={18} />
              </button>
              <input
                id={`${id}-minute`}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                pattern="[0-9]{1,2}"
                value={minuteValue}
                aria-label="Минуты от 00 до 59"
                onChange={(event) => setMinuteValue(event.target.value)}
                onBlur={() => setMinuteValue(normalizeTimePart(minuteValue, 59))}
                onKeyDown={(event) => { if (event.key === 'Enter' && canConfirm) confirm() }}
              />
              <button type="button" aria-label="Увеличить на пять минут" onClick={() => adjustMinute(5)}>
                <Icon name="plus" size={18} />
              </button>
            </div>
            <small>00–59 · шаг кнопок 5 минут</small>
          </section>
        </div>

        <footer className="time-picker-actions">
          <button type="button" className="terminal-button terminal-button-quiet" onClick={close}>Отмена</button>
          <button
            type="button"
            className="terminal-button terminal-button-primary"
            onClick={confirm}
            disabled={!canConfirm}
          >
            Подтвердить <Icon name="check" size={18} />
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  ) : null

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="terminal-time-trigger"
        aria-haspopup="dialog"
        aria-controls={`${id}-dialog`}
        aria-expanded={open}
        aria-label={`${label}: ${value}. Изменить время`}
        onClick={showPicker}
      >
        <span className="terminal-time-trigger-icon"><Icon name="clock" size={21} /></span>
        <span className="terminal-time-trigger-copy">
          <small>{compactLabel ?? label}</small>
          <strong>{value}</strong>
        </span>
        <span className="terminal-time-trigger-edit">Изменить</span>
      </button>
      {dialog}
    </>
  )
}
