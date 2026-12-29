<?php

declare(strict_types=1);

namespace App\Modules\Booking\Application\Services;

use App\Modules\Booking\Application\Ports\BookingRepositoryInterface;
use App\Modules\Booking\Application\Ports\ScheduleRepositoryInterface;
use App\Modules\Booking\Application\Ports\TransactionRunnerInterface;
use App\Modules\Booking\Domain\Entities\Schedule;
use App\Modules\Booking\Domain\Enums\BookingFormat;
use App\Modules\Booking\Domain\Exceptions\AdminNotFoundException;
use App\Modules\Booking\Domain\Exceptions\ScheduleConflictException;
use Psr\Clock\ClockInterface;

final readonly class AdminScheduleService
{
    public function __construct(
        private ScheduleRepositoryInterface $schedules,
        private BookingRepositoryInterface $bookings,
        private TransactionRunnerInterface $transactions,
        private ClockInterface $clock,
    ) {}

    public function forAdmin(string $adminId): ?Schedule
    {
        return $this->schedules->findByAdminId($adminId);
    }

    /** @param list<int> $workingDays */
    public function save(
        string $adminId,
        array $workingDays,
        string $startTime,
        string $endTime,
        BookingFormat $format,
        ?int $maxParticipants,
    ): Schedule {
        $days = array_unique($workingDays);
        sort($days);
        $capacity = $format === BookingFormat::Individual ? 1 : ($maxParticipants ?? 0);
        $candidate = new Schedule($adminId, $days, $startTime, $endTime, $format, $capacity);

        return $this->transactions->run(function () use ($adminId, $candidate): Schedule {
            if (! $this->schedules->lockCalendar($adminId)) {
                throw new AdminNotFoundException;
            }

            $counts = $this->bookings->upcomingCounts($adminId, $this->clock->now());
            foreach ($counts as $date => $times) {
                foreach ($times as $time => $participants) {
                    if ($participants > $candidate->maxParticipants || ! $candidate->supportsSlot($date, $time)) {
                        throw new ScheduleConflictException;
                    }
                }
            }

            $this->schedules->upsert($candidate);

            return $candidate;
        });
    }
}
