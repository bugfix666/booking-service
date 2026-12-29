<?php

declare(strict_types=1);

namespace App\Modules\Booking\Application\Services;

use App\Modules\Booking\Application\DTO\AvailableSlotDTO;
use App\Modules\Booking\Application\DTO\PublicCalendarDTO;
use App\Modules\Booking\Application\Ports\BookingRepositoryInterface;
use App\Modules\Booking\Application\Ports\ScheduleRepositoryInterface;
use App\Modules\Booking\Domain\Entities\Schedule;
use App\Modules\Booking\Domain\Exceptions\CalendarNotFoundException;
use DateInterval;
use DatePeriod;
use DateTimeImmutable;
use Psr\Clock\ClockInterface;

final readonly class CalendarService
{
    public function __construct(
        private ScheduleRepositoryInterface $schedules,
        private BookingRepositoryInterface $bookings,
        private ClockInterface $clock,
        private int $daysAhead,
    ) {}

    public function publicCalendar(string $slug): PublicCalendarDTO
    {
        $admin = $this->schedules->ownerBySlug($slug) ?? throw new CalendarNotFoundException;
        $schedule = $this->schedules->findByAdminId($admin->id);

        return new PublicCalendarDTO($admin, $schedule, $schedule === null ? [] : $this->slots($schedule));
    }

    public function isScheduledSlot(Schedule $schedule, string $date, string $startTime): bool
    {
        $now = $this->clock->now();

        return $date.' '.$startTime > $now->format('Y-m-d H:i')
            && $date <= $this->lastDay($now)->format('Y-m-d')
            && $schedule->supportsSlot($date, $startTime);
    }

    private function lastDay(DateTimeImmutable $now): DateTimeImmutable
    {
        return $now->setTime(0, 0)->modify('+'.max(0, $this->daysAhead - 1).' days');
    }

    /** @return list<AvailableSlotDTO> */
    private function slots(Schedule $schedule): array
    {
        $now = $this->clock->now();
        $today = $now->setTime(0, 0);
        $lastDay = $this->lastDay($now);
        $counts = $this->bookings->upcomingCounts($schedule->adminId, $now, $lastDay->format('Y-m-d'));
        $capacity = $schedule->maxParticipants;
        $lastStart = $schedule->slotTimes[array_key_last($schedule->slotTimes)];
        $currentTime = $now->format('H:i');
        $slots = [];

        foreach (new DatePeriod($today, new DateInterval('P1D'), $lastDay, DatePeriod::INCLUDE_END_DATE) as $day) {
            if (! in_array((int) $day->format('w'), $schedule->workingDays, true)) {
                continue;
            }

            $isToday = $day == $today;
            if ($isToday && $lastStart <= $currentTime) {
                continue;
            }

            $date = $day->format('Y-m-d');
            foreach ($schedule->slotTimes as $time) {
                $started = $isToday && $time <= $currentTime;
                $available = $started ? 0 : max(0, $capacity - ($counts[$date][$time] ?? 0));
                $slots[] = new AvailableSlotDTO($date, $time, $available, $capacity, $started);
            }
        }

        return $slots;
    }
}
