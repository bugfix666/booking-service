import { BOOKING_CAPACITY, BOOKING_FORMAT, type Schedule } from '../../api/client';

export const WORKING_DAYS = [
    { value: 1, short: 'ПН', full: 'Понедельник' },
    { value: 2, short: 'ВТ', full: 'Вторник' },
    { value: 3, short: 'СР', full: 'Среда' },
    { value: 4, short: 'ЧТ', full: 'Четверг' },
    { value: 5, short: 'ПТ', full: 'Пятница' },
    { value: 6, short: 'СБ', full: 'Суббота' },
    { value: 0, short: 'ВС', full: 'Воскресенье' },
];

export function withParticipantCapacity(schedule: Schedule, capacity: number): Schedule {
    const safeCapacity = Number.isFinite(capacity) ? Math.floor(capacity) : BOOKING_CAPACITY.individual;
    const maxParticipants = Math.min(BOOKING_CAPACITY.groupMaximum, Math.max(BOOKING_CAPACITY.individual, safeCapacity));

    return {
        ...schedule,
        maxParticipants,
        format: maxParticipants === BOOKING_CAPACITY.individual ? BOOKING_FORMAT.individual : BOOKING_FORMAT.group,
    };
}

export function normalizeSchedule(schedule: Schedule): Schedule {
    return withParticipantCapacity(schedule, schedule.maxParticipants);
}

export const DEFAULT_SCHEDULE: Schedule = {
    workingDays: [1, 2, 3, 4, 5],
    startTime: '10:00',
    endTime: '18:00',
    format: BOOKING_FORMAT.individual,
    maxParticipants: BOOKING_CAPACITY.individual,
};
