import { useEffect, useState, type SubmitEvent } from 'react';
import { api, ApiError, isUncertainResult, BOOKING_STATUS, PRINCIPAL_ROLE, notifyLogout, sessionVersion, notifyLogin, type Client, type ClientBooking } from '../api/client';
import LoadingState from '../components/shared/LoadingState';
import RetryState from '../components/shared/RetryState';
import ClientLoginView from '../components/client/ClientLoginView';
import ClientOverview from '../components/client/ClientOverview';
import ClientBookingsPanel from '../components/client/ClientBookingsPanel';
export default function ClientCabinet() {
    const [client, setClient] = useState<Client | null>(null);
    const [bookings, setBookings] = useState<ClientBooking[]>([]);
    const [form, setForm] = useState({ firstName: '', lastName: '', phone: '' });
    const [error, setError] = useState('');
    const [sessionNotice, setSessionNotice] = useState('');
    const [bookingsUnavailable, setBookingsUnavailable] = useState(false);
    const [canRetryBookings, setCanRetryBookings] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [loadAttempt, setLoadAttempt] = useState(0);
    const [saving, setSaving] = useState(false);
    const [otpOpen, setOtpOpen] = useState(false);
    const [requiresName, setRequiresName] = useState(false);
    const [cancellingId, setCancellingId] = useState<string | null>(null);
    const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
    function handleExpiredSession(exception: unknown, notice = 'Сессия истекла. Войдите снова.'): boolean {
        if (!(exception instanceof ApiError) || exception.status !== 401) return false;
        if (sessionVersion(PRINCIPAL_ROLE.client) !== exception.requestVersion) {
            setClient(null);
            setBookings([]);
            setError('');
            setLoadError('');
            setSessionNotice('Сессия изменилась. Данные аккаунта обновлены.');
            setLoading(true);
            setLoadAttempt((attempt) => attempt + 1);
            return true;
        }
        notifyLogout(PRINCIPAL_ROLE.client);
        setClient(null);
        setBookings([]);
        setError('');
        setBookingsUnavailable(false);
        setCanRetryBookings(false);
        setConfirmCancelId(null);
        setRequiresName(false);
        setOtpOpen(false);
        setSessionNotice(notice);
        return true;
    }
    useEffect(() => {
        let active = true;
        const version = sessionVersion(PRINCIPAL_ROLE.client);
        api.clientMe().then(async (profile) => {
            if (!active || sessionVersion(PRINCIPAL_ROLE.client) !== version) return;
            const bookingList = await api.clientBookings();
            if (!active || sessionVersion(PRINCIPAL_ROLE.client) !== version) return;
            setClient(profile.client);
            setBookings(bookingList.bookings);
        }).catch((exception: unknown) => {
            if (!active) return;
            if (!handleExpiredSession(exception, version ? 'Сессия истекла. Войдите снова.' : '')) {
                setLoadError(exception instanceof Error ? exception.message : 'Не удалось загрузить личный кабинет.');
            }
        }).finally(() => {
            if (active)
                setLoading(false);
        });
        return () => { active = false; };
    }, [loadAttempt]);
    useEffect(() => {
        const updateSession = (event: StorageEvent) => {
            if (event.key !== null && event.key !== `booking_change_${PRINCIPAL_ROLE.client}`) return;
            setClient(null);
            setBookings([]);
            setLoadError('');
            setError('');
            setConfirmCancelId(null);
            setLoading(true);
            setLoadAttempt((attempt) => attempt + 1);
        };
        window.addEventListener('storage', updateSession);
        return () => window.removeEventListener('storage', updateSession);
    }, []);
    useEffect(() => {
        if (cancellingId || canRetryBookings) return;
        const nextChange = bookings.reduce((next, booking) => Math.min(next, booking.refreshAt ?? Infinity), Infinity);
        if (!Number.isFinite(nextChange)) return;
        // A browser timer cannot span the entire 30-day calendar in a single call.
        const delay = Math.min(Math.max(0, nextChange - Date.now()), 2_147_483_647);
        const timer = window.setTimeout(() => void retryBookings(), delay);
        return () => window.clearTimeout(timer);
    }, [bookings, cancellingId, canRetryBookings]);
    function login(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!saving) {
            setError('');
            setSessionNotice('');
            setOtpOpen(true);
        }
    }
    async function verifyLoginCode(code: string): Promise<void> {
        if (saving)
            return;
        if (requiresName && (!form.firstName.trim() || !form.lastName.trim())) {
            setError('Укажите имя и фамилию.');
            return;
        }
        setError('');
        setSaving(true);
        const previousVersion = sessionVersion(PRINCIPAL_ROLE.client);
        try {
            const result = await api.clientLogin({ phone: form.phone, otp: code, ...(requiresName ? { firstName: form.firstName.trim(), lastName: form.lastName.trim() } : {}) });
            if (sessionVersion(PRINCIPAL_ROLE.client) !== previousVersion) {
                setOtpOpen(false);
                setRequiresName(false);
                setLoading(true);
                setLoadAttempt((attempt) => attempt + 1);
                return;
            }
            const version = notifyLogin(PRINCIPAL_ROLE.client);
            try {
                const bookingList = await api.clientBookings();
                if (sessionVersion(PRINCIPAL_ROLE.client) !== version) return;
                setBookings(bookingList.bookings);
                setBookingsUnavailable(false);
                setCanRetryBookings(false);
            }
            catch (exception) {
                if (handleExpiredSession(exception) || sessionVersion(PRINCIPAL_ROLE.client) !== version) return;
                setError(exception instanceof Error ? exception.message : 'Не удалось загрузить записи.');
                setBookingsUnavailable(true);
                setCanRetryBookings(true);
            }
            setClient(result.client);
            setOtpOpen(false);
            setRequiresName(false);
            setForm((current) => ({ ...current, firstName: '', lastName: '' }));
        }
        catch (exception) {
            if (exception instanceof ApiError && exception.code === 'CLIENT_NAME_REQUIRED') {
                setRequiresName(true);
                if (requiresName) setError(exception.message);
            } else {
                setError(exception instanceof Error ? exception.message : 'Не удалось войти в личный кабинет.');
            }
        }
        finally {
            setSaving(false);
        }
    }
    async function cancel(id: string) {
        setError('');
        setCanRetryBookings(false);
        setCancellingId(id);
        const version = sessionVersion(PRINCIPAL_ROLE.client);
        let cancelled = false;
        try {
            await api.cancelBooking(id);
            if (sessionVersion(PRINCIPAL_ROLE.client) !== version) return;
            cancelled = true;
            setBookings((current) => current.map((booking) => booking.id === id ? { ...booking, status: BOOKING_STATUS.cancelled, refreshAt: null } : booking));
            setConfirmCancelId(null);
            const result = await api.clientBookings();
            if (sessionVersion(PRINCIPAL_ROLE.client) !== version) return;
            setBookings(result.bookings);
            setBookingsUnavailable(false);
        }
        catch (exception) {
            if (handleExpiredSession(exception, cancelled ? 'Запись отменена. Сессия истекла — войдите снова.' : undefined)) return;
            setConfirmCancelId(null);
            setCanRetryBookings(true);
            if (cancelled) {
                setError('Запись отменена, но список не удалось обновить.');
            } else if (isUncertainResult(exception)) {
                setError('Не удалось подтвердить отмену. Обновите список записей.');
            } else {
                setError(exception instanceof Error ? exception.message : 'Не удалось отменить запись.');
            }
        }
        finally {
            setCancellingId(null);
        }
    }
    async function retryBookings() {
        setError('');
        const version = sessionVersion(PRINCIPAL_ROLE.client);
        try {
            const result = await api.clientBookings();
            if (sessionVersion(PRINCIPAL_ROLE.client) !== version) return;
            setBookings((current) => current === bookings ? result.bookings : current);
            setBookingsUnavailable(false);
            setCanRetryBookings(false);
        } catch (exception) {
            if (handleExpiredSession(exception) || sessionVersion(PRINCIPAL_ROLE.client) !== version) return;
            setCanRetryBookings(true);
            setError(exception instanceof Error ? exception.message : 'Не удалось загрузить записи.');
        }
    }
    async function logout() {
        const version = sessionVersion(PRINCIPAL_ROLE.client);
        try {
            await api.clientLogout();
        }
        catch (exception) {
            if (!handleExpiredSession(exception)) setError('Не удалось выйти из аккаунта. Повторите попытку.');
            return;
        }
        if (sessionVersion(PRINCIPAL_ROLE.client) !== version) {
            setClient(null);
            setBookings([]);
            setLoading(true);
            setLoadAttempt((attempt) => attempt + 1);
            return;
        }
        notifyLogout(PRINCIPAL_ROLE.client);
        setClient(null);
        setBookings([]);
        setError('');
        setSessionNotice('');
        setBookingsUnavailable(false);
        setCanRetryBookings(false);
        setRequiresName(false);
        setForm({ firstName: '', lastName: '', phone: '' });
    }
    if (loading)
        return <LoadingState message="Открываем личный кабинет…"/>;
    if (loadError)
        return <RetryState message={loadError} onRetry={() => { setLoadError(''); setLoading(true); setLoadAttempt((attempt) => attempt + 1); }}/>;
    if (!client)
        return <ClientLoginView form={form} setForm={setForm} error={error} sessionNotice={sessionNotice} saving={saving} otpOpen={otpOpen} requiresName={requiresName} onSubmit={login} onVerify={verifyLoginCode} onCloseOtp={() => { setOtpOpen(false); setRequiresName(false); setForm((current) => ({ ...current, firstName: '', lastName: '' })); setError(''); }}/>;
    return (
        <main className="client-cabinet-page">
            <div className="client-cabinet-content">
                <ClientOverview client={client} onLogout={logout} />
                <ClientBookingsPanel
                    key={client.id}
                    bookings={bookings}
                    error={error}
                    bookingsUnavailable={bookingsUnavailable}
                    onRetryBookings={canRetryBookings ? retryBookings : undefined}
                    cancellingId={cancellingId}
                    confirmCancelId={confirmCancelId}
                    onRequestCancel={setConfirmCancelId}
                    onConfirmCancel={cancel}
                />
                <p className="client-footer-note">Отменить запись можно до начала встречи. Место сразу освободится.</p>
            </div>
        </main>
    );
}
