import type { Dispatch, SetStateAction, SubmitEvent } from 'react';
import { BOOKING_CAPACITY, type Schedule } from '../../api/client';
import Icon from '../Icon';
import TimePicker from '../TimePicker';
import FeedbackMessage from '../shared/FeedbackMessage';
import { WORKING_DAYS, withParticipantCapacity } from './schedule';

type Props = {
    form: Schedule;
    setForm: Dispatch<SetStateAction<Schedule>>;
    hasSchedule: boolean;
    saving: boolean;
    error: string;
    message: string;
    onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
};

export default function ScheduleEditor({ form, setForm, hasSchedule, saving, error, message, onSubmit }: Props) {
    function toggleDay(day: number) {
        setForm((current) => ({
            ...current,
            workingDays: current.workingDays.includes(day)
                ? current.workingDays.filter((item) => item !== day)
                : [...current.workingDays, day],
        }));
    }

    function changeCapacity(nextCapacity: number) {
        setForm((current) => withParticipantCapacity(current, nextCapacity));
    }

    const isGroup = form.maxParticipants >= BOOKING_CAPACITY.groupMinimum;

    return (
        <section className="terminal-schedule-card">
            <div className="terminal-card-heading">
                <div><h2>График работы</h2></div>
                <span className={hasSchedule ? 'terminal-state is-ready' : 'terminal-state'}>
                    <i />{hasSchedule ? 'Активен' : 'Не сохранён'}
                </span>
            </div>

            <form onSubmit={onSubmit} className="terminal-schedule-form">
                <section className="terminal-section terminal-days-section">
                    <div className="terminal-section-title">
                        <strong>Рабочие дни</strong>
                        <em>{form.workingDays.length}<small> / 7</small></em>
                    </div>
                    <div className="terminal-days-grid" role="group" aria-label="Рабочие дни">
                        {WORKING_DAYS.map((day) => {
                            const active = form.workingDays.includes(day.value);
                            return (
                                <button
                                    key={day.value}
                                    type="button"
                                    className={active ? 'terminal-day is-active' : 'terminal-day'}
                                    aria-pressed={active}
                                    aria-label={day.full}
                                    onClick={() => toggleDay(day.value)}
                                >
                                    <span>{day.short}</span>
                                    {active && <Icon name="check" size={17} />}
                                </button>
                            );
                        })}
                    </div>
                </section>

                <section className="terminal-section terminal-time-section">
                    <div className="terminal-section-title">
                        <strong>Время приёма</strong>
                    </div>
                    <div className="terminal-time-fields">
                        <TimePicker
                            id="schedule-start"
                            label="Начало рабочего дня"
                            compactLabel="Начало"
                            value={form.startTime}
                            onChange={(startTime) => setForm((current) => ({ ...current, startTime }))}
                        />
                        <div className="terminal-time-connector"><span>ДО</span><i /></div>
                        <TimePicker
                            id="schedule-end"
                            label="Конец рабочего дня"
                            compactLabel="Конец"
                            value={form.endTime}
                            onChange={(endTime) => setForm((current) => ({ ...current, endTime }))}
                        />
                    </div>
                </section>

                <section className="terminal-section terminal-format-section">
                    <div className="terminal-section-title"><strong>Количество мест</strong></div>
                    <div className="terminal-capacity-control">
                        <div className="terminal-capacity-copy" aria-live="polite">
                            <strong>{isGroup ? 'Групповая запись' : 'Индивидуальная запись'}</strong>
                            <span>{isGroup ? 'Несколько клиентов на одно время' : 'Один клиент на одно время'}</span>
                        </div>
                        <div className="terminal-stepper" aria-label="Количество клиентов на одно время">
                            <button
                                type="button"
                                aria-label="Уменьшить количество мест"
                                disabled={form.maxParticipants <= BOOKING_CAPACITY.individual}
                                onClick={() => changeCapacity(form.maxParticipants - 1)}
                            >−</button>
                            <output aria-live="polite">{form.maxParticipants}</output>
                            <button
                                type="button"
                                aria-label="Увеличить количество мест"
                                disabled={form.maxParticipants >= BOOKING_CAPACITY.groupMaximum}
                                onClick={() => changeCapacity(form.maxParticipants + 1)}
                            >+</button>
                        </div>
                    </div>
                </section>

                <div className="terminal-feedback-slot" aria-live="polite" aria-atomic="true">
                    {error || message
                        ? <FeedbackMessage message={error || message} variant={error ? 'error' : 'success'} className="terminal-feedback" />
                        : <span className="terminal-feedback-placeholder" aria-hidden="true" />}
                </div>
                <footer className="terminal-form-actions">
                    <button type="submit" className="terminal-save-button" disabled={saving || form.workingDays.length === 0}>
                        {saving ? 'Сохраняем…' : hasSchedule ? 'Сохранить расписание' : 'Создать расписание'}
                        <Icon name="arrow-right" size={19} />
                    </button>
                </footer>
            </form>
        </section>
    );
}
