import { Link } from 'react-router-dom';
type ConfirmedBooking = {
    date: string;
    startTime: string;
};
import Icon from '../Icon';
import { formatCalendarDate } from '../../utils/calendar';
export default function BookingSuccess({ booking }: {
    booking: ConfirmedBooking;
}) {
    return <section className="calendar-success-card"><span className="calendar-success-mark"><Icon name="check" size={27}/></span><p className="calendar-overline">ЗАПИСЬ ПОДТВЕРЖДЕНА</p><h2>Вы записаны.</h2><p>Ждём вас {formatCalendarDate(booking.date, { day: 'numeric', month: 'long' })} в {booking.startTime}.</p><div className="calendar-success-details"><span><Icon name="calendar" size={16}/> {formatCalendarDate(booking.date, { weekday: 'long', day: 'numeric', month: 'long' })}</span><span><Icon name="clock" size={16}/> {booking.startTime} · 60 минут</span></div><Link className="button button-light" to="/client">Мои записи <Icon name="arrow-right" size={16}/></Link></section>;
}

