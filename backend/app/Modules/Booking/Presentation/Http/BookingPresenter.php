<?php

declare(strict_types=1);

namespace App\Modules\Booking\Presentation\Http;

use App\Modules\Booking\Application\DTO\ClientBookingDTO;
use App\Modules\Booking\Application\DTO\PublicCalendarDTO;
use App\Modules\Booking\Domain\Entities\Booking;
use App\Modules\Booking\Domain\Entities\Schedule;
use App\Shared\Domain\Entities\Admin;
use App\Shared\Presentation\Http\ProfilePresenter;

/** Maps application results to the public HTTP contract without serializing domain objects directly. */
final class BookingPresenter
{
    public static function adminWorkspace(Admin $admin, ?Schedule $schedule): array
    {
        return ProfilePresenter::account($admin) + [
            'schedule' => self::schedule($schedule),
        ];
    }

    private static function schedule(?Schedule $schedule): ?array
    {
        return $schedule === null ? null : [
            'workingDays' => $schedule->workingDays,
            'startTime' => $schedule->startTime,
            'endTime' => $schedule->endTime,
            'format' => $schedule->format->name,
            'maxParticipants' => $schedule->maxParticipants,
            'slotDurationMinutes' => Schedule::SLOT_DURATION_MINUTES,
        ];
    }

    public static function scheduleSaved(Admin $admin, Schedule $schedule): array
    {
        return [
            'schedule' => self::schedule($schedule),
            'calendarLink' => '/c/'.$admin->calendarSlug,
            'message' => 'Расписание сохранено. Поделитесь ссылкой с клиентами.',
        ];
    }

    /** @param list<ClientBookingDTO> $bookings */
    public static function clientBookings(array $bookings): array
    {
        return ['bookings' => array_map(static fn (ClientBookingDTO $booking): array => [
            'id' => $booking->id,
            'date' => $booking->start->format('Y-m-d'),
            'startTime' => $booking->start->format('H:i'),
            'status' => $booking->status->name,
            'refreshAfterSeconds' => $booking->refreshAfterSeconds,
            'adminName' => $booking->adminName,
            'businessName' => $booking->businessName,
        ], $bookings)];
    }

    public static function publicCalendar(PublicCalendarDTO $calendar): array
    {
        return [
            'admin' => ['name' => $calendar->admin->fullName(), 'businessName' => $calendar->admin->businessName],
            'schedule' => self::schedule($calendar->schedule),
            'timeZone' => config('app.timezone'),
            'slots' => $calendar->slots,
            'message' => $calendar->schedule === null ? 'Расписание ещё не настроено.' : null,
        ];
    }

    public static function bookingCreated(Booking $booking): array
    {
        return [
            'booking' => [
                'id' => $booking->id,
                'date' => $booking->date,
                'startTime' => $booking->startTime,
                'status' => $booking->status->name,
            ],
            'message' => 'Запись подтверждена.',
        ];
    }
}
