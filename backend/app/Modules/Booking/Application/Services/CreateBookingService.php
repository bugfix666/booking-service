<?php

declare(strict_types=1);

namespace App\Modules\Booking\Application\Services;

use App\Modules\Booking\Application\Ports\BookingRepositoryInterface;
use App\Modules\Booking\Application\Ports\ScheduleRepositoryInterface;
use App\Modules\Booking\Application\Ports\TransactionRunnerInterface;
use App\Modules\Booking\Application\Ports\WebhookOutboxWriterInterface;
use App\Modules\Booking\Domain\Entities\Booking;
use App\Modules\Booking\Domain\Exceptions\BookingRequestConflictException;
use App\Modules\Booking\Domain\Exceptions\CalendarNotFoundException;
use App\Modules\Booking\Domain\Exceptions\DuplicateBookingException;
use App\Modules\Booking\Domain\Exceptions\ScheduleNotConfiguredException;
use App\Modules\Booking\Domain\Exceptions\SlotFullException;
use App\Modules\Booking\Domain\Exceptions\SlotUnavailableException;
use App\Shared\Domain\Entities\Client;

final readonly class CreateBookingService
{
    public function __construct(
        private ScheduleRepositoryInterface $schedules,
        private BookingRepositoryInterface $bookings,
        private WebhookOutboxWriterInterface $webhookOutbox,
        private CalendarService $calendar,
        private TransactionRunnerInterface $transactions,
    ) {}

    public function handle(
        string $calendarSlug,
        Client $client,
        string $date,
        string $startTime,
        ?string $requestId = null,
    ): Booking {
        return $this->transactions->run(function () use ($calendarSlug, $client, $date, $startTime, $requestId): Booking {
            $admin = $this->schedules->lockSlotBySlug($calendarSlug, $date, $startTime)
                ?? throw new CalendarNotFoundException;

            $previous = $requestId === null ? null : $this->bookings->findByRequest($client->id, $requestId);
            if ($previous !== null) {
                if (! $previous->isConfirmedFor($admin->id, $date, $startTime)) {
                    throw new BookingRequestConflictException;
                }

                return $previous;
            }

            $schedule = $this->schedules->findByAdminId($admin->id) ?? throw new ScheduleNotConfiguredException;
            if (! $this->calendar->isScheduledSlot($schedule, $date, $startTime)) {
                throw new SlotUnavailableException;
            }

            $slot = $this->bookings->confirmedSlot($admin->id, $client->id, $date, $startTime);
            if ($slot['alreadyBooked']) {
                throw new DuplicateBookingException;
            }
            if ($slot['participants'] >= $schedule->maxParticipants) {
                throw new SlotFullException;
            }

            $booking = $this->bookings->create($admin->id, $client->id, $date, $startTime, $requestId);
            $this->webhookOutbox->enqueueBookingCreated($booking, $admin, $client);

            return $booking;
        });
    }
}
