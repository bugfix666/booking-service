import { useEffect, useState, type SubmitEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError, PRINCIPAL_ROLE, notifyLogout, sessionVersion, type Admin, type Schedule } from '../api/client';
import Icon from '../components/Icon';
import ScheduleEditor from '../components/admin/ScheduleEditor';
import CalendarSharePanel from '../components/admin/CalendarSharePanel';
import ScheduleSummary from '../components/admin/ScheduleSummary';
import { DEFAULT_SCHEDULE, normalizeSchedule } from '../components/admin/schedule';
import LoadingState from '../components/shared/LoadingState';
import RetryState from '../components/shared/RetryState';
export default function AdminDashboard() {
    const navigate = useNavigate();
    const [admin, setAdmin] = useState<Admin | null>(null);
    const [form, setForm] = useState<Schedule>(DEFAULT_SCHEDULE);
    const [hasSchedule, setHasSchedule] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [saving, setSaving] = useState(false);
    const [copied, setCopied] = useState(false);
    function handleExpiredSession(exception: unknown): boolean {
        if (!(exception instanceof ApiError) || exception.status !== 401) return false;
        if (sessionVersion(PRINCIPAL_ROLE.admin) !== exception.requestVersion) {
            setAdmin(null);
            setLoadError('');
            setLoading(true);
            setLoadAttempt((attempt) => attempt + 1);
            return true;
        }
        notifyLogout(PRINCIPAL_ROLE.admin);
        navigate('/admin?mode=login', { state: { sessionNotice: 'Сессия истекла. Войдите снова.' } });
        return true;
    }
    useEffect(() => {
        let active = true;
        const version = sessionVersion(PRINCIPAL_ROLE.admin);
        api.adminMe().then((data) => {
            if (!active || sessionVersion(PRINCIPAL_ROLE.admin) !== version)
                return;
            setAdmin(data.admin);
            setHasSchedule(data.schedule !== null);
            if (data.schedule)
                setForm(normalizeSchedule(data.schedule));
        }).catch((exception: unknown) => {
            if (!active) return;
            if (!handleExpiredSession(exception)) {
                setLoadError(exception instanceof Error ? exception.message : 'Не удалось загрузить кабинет администратора.');
            }
        }).finally(() => { if (active)
            setLoading(false); });
        return () => { active = false; };
    }, [navigate, loadAttempt]);
    useEffect(() => {
        const updateSession = (event: StorageEvent) => {
            if (event.key !== null && event.key !== `booking_change_${PRINCIPAL_ROLE.admin}`) return;
            setAdmin(null);
            setLoadError('');
            setLoading(true);
            setLoadAttempt((attempt) => attempt + 1);
        };
        window.addEventListener('storage', updateSession);
        return () => window.removeEventListener('storage', updateSession);
    }, []);
    async function saveSchedule(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (saving)
            return;
        setError('');
        setMessage('');
        setSaving(true);
        const version = sessionVersion(PRINCIPAL_ROLE.admin);
        try {
            const schedule = {
                ...normalizeSchedule(form),
                workingDays: [...form.workingDays].sort((a, b) => a - b),
            };
            const result = await api.adminSchedule(schedule);
            if (sessionVersion(PRINCIPAL_ROLE.admin) !== version) return;
            setForm(normalizeSchedule(result.schedule));
            setHasSchedule(true);
            setMessage(result.message);
        }
        catch (exception) {
            if (!handleExpiredSession(exception)) {
                setError(exception instanceof Error ? exception.message : 'Не удалось сохранить расписание.');
            }
        }
        finally {
            setSaving(false);
        }
    }
    async function logout() {
        const version = sessionVersion(PRINCIPAL_ROLE.admin);
        try {
            await api.adminLogout();
        }
        catch (exception) {
            if (!handleExpiredSession(exception)) setError('Не удалось выйти из аккаунта. Повторите попытку.');
            return;
        }
        if (sessionVersion(PRINCIPAL_ROLE.admin) !== version) {
            setAdmin(null);
            setLoading(true);
            setLoadAttempt((attempt) => attempt + 1);
            return;
        }
        notifyLogout(PRINCIPAL_ROLE.admin);
        navigate('/admin');
    }
    async function copyCalendarLink() {
        if (!admin)
            return;
        const url = `${window.location.origin}/c/${admin.calendarSlug}`;
        try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2200);
        }
        catch {
            setError('Не удалось скопировать ссылку. Скопируйте её вручную.');
        }
    }
    if (loading)
        return <LoadingState message="Открываем рабочее пространство…" className="terminal-loading"/>;
    if (loadError)
        return <RetryState message={loadError} onRetry={() => { setLoadError(''); setLoading(true); setLoadAttempt((attempt) => attempt + 1); }}/>;
    if (!admin)
        return null;
    const calendarPath = `/c/${admin.calendarSlug}`;
    return (<main className="terminal-dashboard terminal-dashboard--schedule">
      <header className="terminal-topbar">
        <Link className="terminal-brand" to="/" aria-label="Ритм — главная"><span className="terminal-brand-mark"><Icon name="calendar-heart" size={21}/></span><span><strong>ритм</strong><small>РАБОЧАЯ КОНСОЛЬ</small></span></Link>
        <div className="terminal-account"><span className="terminal-account-avatar">{admin.firstName.charAt(0).toUpperCase()}</span><span className="terminal-account-name"><strong>{admin.firstName} {admin.lastName}</strong><small>{admin.businessName || admin.phone}</small></span><button type="button" className="terminal-logout" onClick={logout}><Icon name="log-out" size={18}/><span>Выйти</span></button></div>
      </header>
      <section className="terminal-intro terminal-intro--schedule"><div><span className="terminal-intro-label">ВАШЕ РАБОЧЕЕ ПРОСТРАНСТВО</span><h1>Настройте расписание<span>.</span></h1><p>{hasSchedule ? 'Меняйте дни и часы приёма — ссылка для клиентов уже готова.' : 'Выберите дни и часы приёма. Ссылка для клиентов появится после сохранения.'}</p></div></section>
      <div className="terminal-workspace terminal-workspace--schedule">
        <ScheduleEditor form={form} setForm={setForm} hasSchedule={hasSchedule} saving={saving} error={error} message={message} onSubmit={saveSchedule}/>
        <aside className="terminal-aside"><CalendarSharePanel hasSchedule={hasSchedule} calendarPath={calendarPath} copied={copied} onCopy={copyCalendarLink}/><ScheduleSummary form={form}/></aside>
      </div>
    </main>);
}

