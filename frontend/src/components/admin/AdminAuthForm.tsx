import { Link } from 'react-router-dom';
import type { SubmitEvent } from 'react';
import Icon from '../Icon';
import Brand from '../shared/Brand';
import PhoneField from '../shared/PhoneField';
type Mode = 'register' | 'login';
type Props = {
    mode: Mode;
    setMode: (mode: Mode) => void;
    form: {
        firstName: string;
        lastName: string;
        phone: string;
        businessName: string;
    };
    setForm: (form: Props['form']) => void;
    loading: boolean;
    sessionNotice: string;
    onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
};
export default function AdminAuthForm({ mode, setMode, form, setForm, loading, sessionNotice, onSubmit }: Props) {
    const isRegister = mode === 'register';

    return (
        <section className="auth-panel">
            <div className="auth-card auth-admin-card" data-mode={mode}>
                <Brand className="brand auth-brand" />

                <div className="auth-card-heading">
                    <p className="auth-card-eyebrow">{isRegister ? 'НОВЫЙ АККАУНТ' : 'РАДЫ ВАС ВИДЕТЬ СНОВА'}</p>
                    <h2>{isRegister ? 'Создайте аккаунт' : 'С возвращением'}</h2>
                    <p>{isRegister
                        ? 'Настройте расписание за пару шагов.'
                        : 'Войдите по номеру телефона.'}</p>
                </div>

                <div className="auth-tabs" role="group" aria-label="Режим аккаунта">
                    <button type="button" aria-pressed={isRegister} className={isRegister ? 'active' : ''} onClick={() => setMode('register')}>Регистрация</button>
                    <button type="button" aria-pressed={!isRegister} className={!isRegister ? 'active' : ''} onClick={() => setMode('login')}>Вход</button>
                </div>

                <form onSubmit={onSubmit} className="form-stack">
                    {sessionNotice && <p className="form-alert is-error" role="status">{sessionNotice}</p>}
                    {isRegister && (
                        <>
                            <div className="form-grid-two">
                                <div className="field">
                                    <label htmlFor="admin-first-name">Имя</label>
                                    <input id="admin-first-name" autoComplete="given-name" required maxLength={100} placeholder="Анна" value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} />
                                </div>
                                <div className="field">
                                    <label htmlFor="admin-last-name">Фамилия</label>
                                    <input id="admin-last-name" autoComplete="family-name" required maxLength={100} placeholder="Смирнова" value={form.lastName} onChange={(event) => setForm({ ...form, lastName: event.target.value })} />
                                </div>
                            </div>
                            <div className="field">
                                <label htmlFor="business-name">Название бизнеса <span className="optional-label">необязательно</span></label>
                                <input id="business-name" maxLength={200} placeholder="Например, студия Анны" value={form.businessName} onChange={(event) => setForm({ ...form, businessName: event.target.value })} />
                            </div>
                        </>
                    )}

                    <PhoneField id="admin-phone" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} />

                    <button className="button button-primary button-full button-large auth-submit" type="submit" disabled={loading}>
                        {loading ? 'Проверяем данные…' : isRegister ? 'Создать аккаунт' : 'Продолжить'}
                        {!loading && <Icon name="arrow-right" size={17} />}
                    </button>
                </form>

                <p className="auth-help-note"><Icon name="shield-check" size={16} />Для входа потребуется код подтверждения.</p>

                <div className="auth-back"><Link to="/"><Icon name="chevron-left" size={15} />Вернуться на главную</Link></div>
            </div>
        </section>
    );
}
