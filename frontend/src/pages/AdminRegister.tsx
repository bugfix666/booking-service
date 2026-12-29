import { useState, type SubmitEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { api, PRINCIPAL_ROLE, sessionVersion, notifyLogin, ApiError } from '../api/client';
import OtpVerificationModal from '../components/OtpVerificationModal';
import AdminAuthForm from '../components/admin/AdminAuthForm';
import AuthAside from '../components/shared/AuthAside';
type Mode = 'register' | 'login';
export default function AdminRegister() {
    const navigate = useNavigate();
    const location = useLocation();
    const navigationState = location.state as { sessionNotice?: unknown } | null;
    const [searchParams] = useSearchParams();
    const requestedMode: Mode = searchParams.get('mode') === 'login' ? 'login' : 'register';
    const [mode, setMode] = useState<Mode>(requestedMode);
    const [form, setForm] = useState({ firstName: '', lastName: '', phone: '', businessName: '' });
    const [error, setError] = useState('');
    const [sessionNotice, setSessionNotice] = useState(() => typeof navigationState?.sessionNotice === 'string' ? navigationState.sessionNotice : '');
    const [loading, setLoading] = useState(false);
    const [otpOpen, setOtpOpen] = useState(false);
    function changeMode(nextMode: Mode) {
        setMode(nextMode);
        setSessionNotice('');
        setError('');
        setOtpOpen(false);
    }
    function submit(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!loading) {
            setError('');
            setSessionNotice('');
            setOtpOpen(true);
        }
    }
    async function verifyOtp(code: string): Promise<void> {
        if (loading)
            return;
        setError('');
        setLoading(true);
        const previousVersion = sessionVersion(PRINCIPAL_ROLE.admin);
        try {
            mode === 'register' ? await api.adminRegister({ ...form, otp: code }) : await api.adminLogin({ phone: form.phone, otp: code });
            if (sessionVersion(PRINCIPAL_ROLE.admin) !== previousVersion) {
                setOtpOpen(false);
                navigate('/admin/dashboard');
                return;
            }
            notifyLogin(PRINCIPAL_ROLE.admin);
            setOtpOpen(false);
            navigate('/admin/dashboard');
        }
        catch (exception) {
            if (exception instanceof ApiError && exception.code === 'ADMIN_NOT_FOUND') {
                setError('Аккаунт с этим номером не найден. Закройте окно и выберите «Регистрация».');
            } else if (exception instanceof ApiError && exception.status === 404 && exception.code === null) {
                setError('Сервер не нашёл API-маршрут. Перезапустите проект командой make up и повторите попытку.');
            } else {
                setError(exception instanceof Error ? exception.message : 'Не удалось выполнить запрос.');
            }
        }
        finally {
            setLoading(false);
        }
    }
    return (
        <main className="auth-layout">
            <AuthAside variant="admin" />
            <AdminAuthForm
                mode={mode}
                setMode={changeMode}
                form={form}
                setForm={setForm}
                loading={loading}
                sessionNotice={sessionNotice}
                onSubmit={submit}
            />
            <OtpVerificationModal
                open={otpOpen}
                phone={form.phone}
                error={error}
                saving={loading}
                onClose={() => {
                    setOtpOpen(false);
                    setError('');
                }}
                onVerify={verifyOtp}
            />
        </main>
    );
}

