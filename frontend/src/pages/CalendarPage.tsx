import { useEffect, useLayoutEffect, useMemo, useState, type SubmitEvent, type MouseEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError, isUncertainResult, BOOKING_CAPACITY, PRINCIPAL_ROLE, notifyLogout, sessionVersion, notifyLogin, type BookingSlot, type Client } from '../api/client';
import Icon from '../components/Icon';
import OtpVerificationModal from '../components/OtpVerificationModal';
import CalendarHeader from '../components/calendar/CalendarHeader';
import CalendarDateTimeBoard from '../components/calendar/CalendarDateTimeBoard';
import BookingFormPanel from '../components/calendar/BookingFormPanel';
import BookingSuccess from '../components/calendar/BookingSuccess';
import ClientProfileFields from '../components/client/ClientProfileFields';
import LoadingState, { type CalendarLoadingShape } from '../components/shared/LoadingState';
import { formatCalendarDate } from '../utils/calendar';
export type CalendarData = Awaited<ReturnType<typeof api.getCalendar>>;
type CalendarLoadState =
    | { status: 'loading'; slug: string | undefined }
    | { status: 'ready'; slug: string; data: CalendarData }
    | { status: 'error'; slug: string | undefined; message: string };
type ClientSession =
    | { status: 'loading' | 'guest' | 'error' }
    | { status: 'ready'; client: Client; version: string | null };

const DATE_PAGE_SIZE = 7;
const SLOT_PAGE_SIZE = 12;
const COMPACT_SLOT_PAGE_SIZE = 6;
const NARROW_COMPACT_SLOT_PAGE_SIZE = 3;
export default function CalendarPage() {
    const { slug } = useParams<{
        slug: string;
    }>();
    const [calendarLoad, setCalendarLoad] = useState<CalendarLoadState>({
        status: 'loading',
        slug: undefined,
    });
    const [preparedSlug, setPreparedSlug] = useState<string | null>(null);
    const data = calendarLoad.status === 'ready' && calendarLoad.slug === slug
        ? calendarLoad.data
        : null;
    const loadError = calendarLoad.status === 'error' && calendarLoad.slug === slug
        ? calendarLoad.message
        : null;
    const [selected, setSelected] = useState<BookingSlot | null>(null);
    const [selectedDate, setSelectedDate] = useState<string | null>(null);
    const [datePage, setDatePage] = useState(0);
    const [datePageMotion, setDatePageMotion] = useState<'idle' | 'next' | 'previous'>('idle');
    const [slotPage, setSlotPage] = useState(0);
    const [compactSlots, setCompactSlots] = useState(() =>
        typeof window !== 'undefined' && window.matchMedia('(max-height: 680px)').matches,
    );
    const [narrowCompactSlots, setNarrowCompactSlots] = useState(() =>
        typeof window !== 'undefined' && window.matchMedia('(max-width: 760px) and (max-height: 680px)').matches,
    );
    const [form, setForm] = useState({ firstName: '', lastName: '', phone: '' });
    const [result, setResult] = useState<Awaited<ReturnType<typeof api.book>> | null>(null);
    const [error, setError] = useState('');
    const [sessionNotice, setSessionNotice] = useState('');
    const [saving, setSaving] = useState(false);
    const [otpOpen, setOtpOpen] = useState(false);
    const [requiresName, setRequiresName] = useState(false);
    const [bookingOutcome, setBookingOutcome] = useState<'unknown' | 'other-session' | null>(null);
    const [mobileBookingOpen, setMobileBookingOpen] = useState(false);
    const [clientSession, setClientSession] = useState<ClientSession>({ status: 'loading' });
    const [sessionAttempt, setSessionAttempt] = useState(0);
    useEffect(() => {
        const version = sessionVersion(PRINCIPAL_ROLE.client);
        let active = true;
        setClientSession({ status: 'loading' });
        api.clientMe().then(({ client }) => {
            if (active && sessionVersion(PRINCIPAL_ROLE.client) === version) {
                setClientSession({ status: 'ready', client, version });
                setSessionNotice('');
            }
        }).catch((exception: unknown) => {
            if (!active || sessionVersion(PRINCIPAL_ROLE.client) !== version) return;
            if (exception instanceof ApiError && exception.status === 401) {
                notifyLogout(PRINCIPAL_ROLE.client);
                setClientSession({ status: 'guest' });
                setSessionNotice(version ? 'Сессия истекла. Подтвердите номер ещё раз.' : '');
            } else {
                setClientSession({ status: 'error' });
            }
        });
        return () => { active = false; };
    }, [sessionAttempt]);
    useEffect(() => {
        const updateSession = (event: StorageEvent) => {
            if (event.key === null || event.key === `booking_change_${PRINCIPAL_ROLE.client}`) {
                setClientSession({ status: 'loading' });
                setSessionAttempt((attempt) => attempt + 1);
            }
        };
        window.addEventListener('storage', updateSession);
        return () => window.removeEventListener('storage', updateSession);
    }, []);
    useEffect(() => {
        const media = window.matchMedia('(max-height: 680px)');
        const narrowMedia = window.matchMedia('(max-width: 760px) and (max-height: 680px)');
        const mobileMedia = window.matchMedia('(max-width: 900px)');
        const update = () => {
            setCompactSlots(media.matches);
            setNarrowCompactSlots(narrowMedia.matches);
        };
        const closeOnDesktop = () => {
            if (!mobileMedia.matches) setMobileBookingOpen(false);
        };
        media.addEventListener('change', update);
        narrowMedia.addEventListener('change', update);
        mobileMedia.addEventListener('change', closeOnDesktop);
        return () => {
            media.removeEventListener('change', update);
            narrowMedia.removeEventListener('change', update);
            mobileMedia.removeEventListener('change', closeOnDesktop);
        };
    }, []);
    useEffect(() => {
        let active = true;
        setCalendarLoad({ status: 'loading', slug });
        setPreparedSlug(null);
        setSelected(null);
        setSelectedDate(null);
        setDatePage(0);
        setDatePageMotion('idle');
        setSlotPage(0);
        setResult(null);
        setBookingOutcome(null);
        setError('');
        setOtpOpen(false);
        setMobileBookingOpen(false);

        const calendarSlug = slug;
        if (!calendarSlug) {
            setCalendarLoad({
                status: 'error',
                slug: calendarSlug,
                message: 'Не удалось определить ссылку на календарь.',
            });
            return () => { active = false; };
        }

        const validSlug: string = calendarSlug;

        async function loadCalendar(): Promise<void> {
            try {
                const calendar = await api.getCalendar(validSlug);

                if (!active) return;

                // Start on the first date with availability. If every slot is
                // full, still show the first date and its disabled slots instead
                // of leaving an empty time grid with no explanation.
                const firstSlotForView = calendar.slots.find((slot) => slot.available > 0)
                    ?? calendar.slots[0];
                if (firstSlotForView) {
                    const sortedDates = [...new Set(calendar.slots.map((slot) => slot.date))].sort();
                    setSelectedDate(firstSlotForView.date);
                    setDatePage(Math.min(
                        sortedDates.indexOf(firstSlotForView.date),
                        Math.max(0, sortedDates.length - DATE_PAGE_SIZE),
                    ));
                }

                // Publish data and readiness atomically: the calendar can never
                // render with an empty, partially initialized data state.
                setCalendarLoad({ status: 'ready', slug: validSlug, data: calendar });
            } catch (exception) {
                if (!active) return;
                setCalendarLoad({
                    status: 'error',
                    slug: validSlug,
                    message: exception instanceof Error
                        ? exception.message
                        : 'Не удалось открыть календарь.',
                });
            }
        }

        void loadCalendar();
        return () => { active = false; };
    }, [slug]);

    // Keep the data-shaped skeleton visible until web fonts have settled.
    // The skeleton and live view share the same page root and feature components,
    // so the reveal replaces one layout instead of overlaying two independent
    // copies that can drift apart geometrically.
    useLayoutEffect(() => {
        if (!data || !slug || preparedSlug === slug) return;

        let cancelled = false;
        let firstFrame = 0;
        let secondFrame = 0;

        void (async () => {
            if ('fonts' in document) await document.fonts.ready;
            if (cancelled) return;
            firstFrame = requestAnimationFrame(() => {
                secondFrame = requestAnimationFrame(() => {
                    if (!cancelled) setPreparedSlug(slug);
                });
            });
        })();

        return () => {
            cancelled = true;
            cancelAnimationFrame(firstFrame);
            cancelAnimationFrame(secondFrame);
        };
    }, [data, preparedSlug, slug]);

    const slotsByDate = useMemo(() => {
        const grouped = new Map<string, BookingSlot[]>();
        for (const slot of data?.slots ?? []) {
            const dateSlots = grouped.get(slot.date);
            if (dateSlots) {
                dateSlots.push(slot);
            } else {
                grouped.set(slot.date, [slot]);
            }
        }
        return [...grouped.entries()].sort(([left], [right]) => left.localeCompare(right));
    }, [data]);
    const selectedDaySlots = slotsByDate.find(([date]) => date === selectedDate)?.[1] ?? [];
    // The date strip advances by one calendar day per arrow press.
    const datePageCount = Math.max(1, slotsByDate.length - DATE_PAGE_SIZE + 1);
    const visibleDates = slotsByDate.slice(datePage, datePage + DATE_PAGE_SIZE);
    // Keep both outgoing and incoming edge dates in the strip while it slides.
    const dateStripDates = datePageMotion === 'next'
        ? slotsByDate.slice(datePage - 1, datePage + DATE_PAGE_SIZE)
        : datePageMotion === 'previous'
            ? slotsByDate.slice(datePage, datePage + DATE_PAGE_SIZE + 1)
            : visibleDates;
    const slotPageSize = narrowCompactSlots ? NARROW_COMPACT_SLOT_PAGE_SIZE : compactSlots ? COMPACT_SLOT_PAGE_SIZE : SLOT_PAGE_SIZE;
    const slotPageCount = Math.max(1, Math.ceil(selectedDaySlots.length / slotPageSize));
    const currentSlotPage = Math.min(slotPage, slotPageCount - 1);
    const visibleSlots = selectedDaySlots.slice(currentSlotPage * slotPageSize, (currentSlotPage + 1) * slotPageSize);
    const calendarLoadingShape: CalendarLoadingShape | null = data ? {
        providerName: data.admin.businessName || data.admin.name,
        providerSubtitle: data.admin.businessName ? data.admin.name : 'Личный календарь',
        providerSchedule: data.schedule
            ? [
                '60 минут',
                data.schedule.maxParticipants === BOOKING_CAPACITY.individual
                    ? 'Индивидуально'
                    : `Группа до ${data.schedule.maxParticipants} человек`,
                `${data.schedule.startTime}–${data.schedule.endTime}`,
            ]
            : [],
        dates: visibleDates.map(([date]) => date),
        datePage,
        datePageCount,
        selectedDate,
        availableSlotCount: selectedDaySlots.filter((slot) => slot.available > 0).length,
        slotPage: currentSlotPage,
        slotPageCount,
        slotCount: visibleSlots.length,
        slotCapacityLabels: visibleSlots.map((slot) => slot.capacity > 1 || slot.available === 0),
        hasSchedule: Boolean(data.schedule),
    } : null;
    async function refreshCalendar(slug: string) {
        const calendar = await api.getCalendar(slug);
        const dates = [...new Set(calendar.slots.map((slot) => slot.date))].sort();
        const date = selectedDate && dates.includes(selectedDate) ? selectedDate
            : calendar.slots.find((slot) => slot.available > 0)?.date ?? dates[0] ?? null;
        if (date !== selectedDate) {
            setSelectedDate(date);
            setSlotPage(0);
        }
        setDatePage(Math.min(date ? dates.indexOf(date) : 0, Math.max(0, dates.length - DATE_PAGE_SIZE)));
        const currentSlot = calendar.slots.find((slot) => slot.date === selected?.date && slot.startTime === selected.startTime);
        if (!currentSlot || currentSlot.available === 0) {
            setSelected(null);
            setMobileBookingOpen(false);
        } else {
            setSelected(currentSlot);
        }
        setCalendarLoad((current) => current.status === 'ready' && current.slug === slug
            ? { status: 'ready', slug, data: calendar }
            : current);
    }
    function changeDatePage(nextPage: number) {
        const page = Math.min(Math.max(nextPage, 0), datePageCount - 1);
        setDatePageMotion(page > datePage ? 'next' : 'previous');
        setDatePage(page);
        const datesOnPage = slotsByDate.slice(page, page + DATE_PAGE_SIZE);
        if (!datesOnPage.some(([date]) => date === selectedDate)) {
            const nextAvailableDate = datesOnPage.find(([, slots]) =>
                slots.some((slot) => slot.available > 0),
            )?.[0] ?? datesOnPage[0]?.[0] ?? null;
            setSlotPage(0);
            setSelectedDate(nextAvailableDate);
            setSelected(null);
            setMobileBookingOpen(false);
            setError('');
        }
    }
    function selectDate(date: string) {
        setSlotPage(0);
        setSelectedDate(date);
        setSelected(null);
        setMobileBookingOpen(false);
        setError('');
    }
    function changeSlotPage(page: number) {
        setSlotPage(page);
    }
    function selectSlot(slot: BookingSlot) {
        setSelected(slot);
        setError('');
        setMobileBookingOpen(false);
    }
    function book(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!selected || !slug || saving)
            return;
        setError('');
        setSessionNotice('');
        if (clientSession.status === 'ready') {
            void submitBooking();
        } else if (clientSession.status === 'guest') {
            setOtpOpen(true);
        }
    }
    async function submitBooking(code?: string): Promise<void> {
        if (!selected || !slug || saving)
            return;
        setError('');
        setSaving(true);
        let requestVersion = clientSession.status === 'ready' ? clientSession.version : null;
        let bookingStarted = false;
        try {
            if (code !== undefined) {
                const previousVersion = sessionVersion(PRINCIPAL_ROLE.client);
                const authentication = await api.clientLogin({
                    phone: form.phone, otp: code,
                    ...(requiresName ? { firstName: form.firstName.trim(), lastName: form.lastName.trim() } : {}),
                });
                if (sessionVersion(PRINCIPAL_ROLE.client) !== previousVersion) {
                    setOtpOpen(false);
                    setRequiresName(false);
                    setSessionNotice('Сессия изменилась. Проверьте данные клиента и подтвердите запись.');
                    setSessionAttempt((attempt) => attempt + 1);
                    return;
                }
                requestVersion = notifyLogin(PRINCIPAL_ROLE.client);
                setClientSession({ status: 'ready', client: authentication.client, version: requestVersion });
                setOtpOpen(false);
                setRequiresName(false);
            }
            if ((code === undefined && clientSession.status !== 'ready') || requestVersion !== sessionVersion(PRINCIPAL_ROLE.client)) {
                setSessionNotice('Сессия изменилась. Проверьте данные клиента и подтвердите запись.');
                setSessionAttempt((attempt) => attempt + 1);
                return;
            }
            bookingStarted = true;
            const booked = await api.book(slug, { date: selected.date, startTime: selected.startTime }, requestVersion);
            if (sessionVersion(PRINCIPAL_ROLE.client) !== requestVersion) {
                setBookingOutcome('other-session');
                setMobileBookingOpen(false);
                return;
            }
            setResult(booked);
            setMobileBookingOpen(false);
        }
        catch (exception) {
            if (!bookingStarted && exception instanceof ApiError && exception.code === 'CLIENT_NAME_REQUIRED') {
                setRequiresName(true);
                if (requiresName) setError(exception.message);
            } else if (bookingStarted && isUncertainResult(exception)) {
                setBookingOutcome('unknown');
                setOtpOpen(false);
                setMobileBookingOpen(false);
                return;
            } else if (bookingStarted && exception instanceof ApiError && exception.status === 401) {
                if (sessionVersion(PRINCIPAL_ROLE.client) === requestVersion) {
                    notifyLogout(PRINCIPAL_ROLE.client);
                    setClientSession({ status: 'guest' });
                    setError('Сессия истекла. Подтвердите номер ещё раз.');
                } else {
                    setError('Сессия изменилась. Проверьте данные клиента и подтвердите запись.');
                    setSessionAttempt((attempt) => attempt + 1);
                }
            } else {
                setError(exception instanceof Error ? exception.message : 'Не удалось создать запись.');
            }
            if (bookingStarted && exception instanceof ApiError && exception.status === 409) {
                try {
                    await refreshCalendar(slug);
                }
                catch { /* Keep the booking error visible. */ }
            }
        }
        finally {
            setSaving(false);
        }
    }
    function closeMobileBooking(event: MouseEvent<HTMLElement>) {
        if (!saving && event.target === event.currentTarget)
            setMobileBookingOpen(false);
    }
    if (loadError)
        return <main className="calendar-loading calendar-loading-error"><span className="calendar-error-mark"><Icon name="calendar-x" size={25}/></span><p className="calendar-overline">КАЛЕНДАРЬ НЕДОСТУПЕН</p><h1>Не удалось открыть расписание</h1><p>{loadError}</p><Link className="button button-light" to="/">На главную</Link></main>;
    if (!data || !calendarLoadingShape)
        return <LoadingState message="Загружаем доступное время…" className="calendar-initial-loading"/>;
    const pageReady = preparedSlug === slug;
    if (!pageReady)
        return <LoadingState message="Подготавливаем календарь…" className="calendar-loading" calendarShape={calendarLoadingShape}/>;
    return <main className="calendar-page">
    <CalendarHeader data={data}/>
    {!selected && error && <div className="form-alert" role="alert">{error}</div>}
    {!result && !bookingOutcome && data.schedule ? <div className="calendar-booking-layout">
      <CalendarDateTimeBoard slotsByDate={slotsByDate} selectedDate={selectedDate} datePage={datePage} datePageCount={datePageCount} dateStripDates={dateStripDates} selectedDaySlots={selectedDaySlots} slotPage={currentSlotPage} slotPageCount={slotPageCount} visibleSlots={visibleSlots} datePageMotion={datePageMotion} selected={selected} onDatePage={changeDatePage} onDateAnimationEnd={() => setDatePageMotion('idle')} onSelectDate={selectDate} onSlotPage={changeSlotPage} onSelectSlot={selectSlot}/>
      <BookingFormPanel selected={selected} mobileBookingOpen={mobileBookingOpen} form={form} setForm={setForm} error={error || sessionNotice} saving={saving} session={clientSession} onRetrySession={() => { setClientSession({ status: 'loading' }); setSessionAttempt((attempt) => attempt + 1); }} onSubmit={book} onCloseMobile={() => setMobileBookingOpen(false)} onBackdropClick={closeMobileBooking}/>
    </div> : !result && !bookingOutcome ? <section className="calendar-no-schedule"><Icon name="calendar-heart" size={30}/><h2>Расписание скоро появится</h2><p>Специалист ещё настраивает доступное время.</p></section> : null}
    {result && <BookingSuccess booking={result.booking}/>}
    {bookingOutcome && <section className="calendar-success-card" role="status"><span className="calendar-success-mark"><Icon name="info" size={27}/></span><h2>{bookingOutcome === 'unknown' ? 'Не удалось подтвердить результат' : 'Запись создана в другой сессии'}</h2><p>{bookingOutcome === 'unknown' ? 'Возможно, запись уже создана. Проверьте её в аккаунте, из которого отправили запрос, прежде чем записываться снова.' : 'Сессия изменилась во время записи. Проверьте запись в аккаунте, из которого отправили запрос.'}</p><Link className="button button-light" to="/client">Мои записи <Icon name="arrow-right" size={16}/></Link></section>}
    {selected && !result && !bookingOutcome && <div className="calendar-mobile-dock"><div><small>ВЫ ВЫБРАЛИ</small><strong>{selected.startTime} · {formatCalendarDate(selected.date, { day: 'numeric', month: 'short' })}</strong></div><button type="button" onClick={() => setMobileBookingOpen(true)}>Продолжить <Icon name="arrow-right" size={17}/></button></div>}
    <OtpVerificationModal open={otpOpen} phone={form.phone} error={error} saving={saving} onClose={() => { setOtpOpen(false); setRequiresName(false); setForm((current) => ({ ...current, firstName: '', lastName: '' })); setError(''); }} onVerify={submitBooking}>{requiresName && <ClientProfileFields form={form} setForm={setForm} saving={saving} idPrefix="client" />}</OtpVerificationModal>
  </main>;
}

