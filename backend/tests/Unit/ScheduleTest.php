<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Modules\Booking\Domain\Entities\Schedule;
use App\Modules\Booking\Domain\Enums\BookingFormat;
use App\Modules\Booking\Domain\Exceptions\ScheduleIntervalTooShortException;
use PHPUnit\Framework\TestCase;

final class ScheduleTest extends TestCase
{
    public function test_individual_schedule_always_has_one_place(): void
    {
        $schedule = new Schedule('admin-id', [1, 2, 3], '09:00', '17:00', BookingFormat::Individual, 1);

        self::assertSame(1, $schedule->maxParticipants);
    }

    public function test_group_schedule_uses_configured_capacity(): void
    {
        $schedule = new Schedule('admin-id', [1, 2, 3], '09:00', '17:00', BookingFormat::Group, 8);

        self::assertSame(8, $schedule->maxParticipants);
    }

    public function test_group_schedule_does_not_impose_a_limit_not_defined_by_the_requirements(): void
    {
        $schedule = new Schedule('admin-id', [1, 2, 3], '09:00', '17:00', BookingFormat::Group, 150);

        self::assertSame(150, $schedule->maxParticipants);
    }

    public function test_schedule_accepts_only_aligned_slots_inside_working_hours(): void
    {
        $schedule = new Schedule('admin-id', [1, 2, 3], '09:00', '12:00', BookingFormat::Individual, 1);

        self::assertTrue($schedule->supportsSlot('2026-12-21', '09:00'));
        self::assertTrue($schedule->supportsSlot('2026-12-21', '11:00'));
        self::assertFalse($schedule->supportsSlot('2026-12-21', '09:30'));
        self::assertFalse($schedule->supportsSlot('2026-12-21', '12:00'));
        self::assertFalse($schedule->supportsSlot('2026-12-20', '09:00'));
        self::assertFalse($schedule->supportsSlot('2026-02-30', '09:00'));
    }

    public function test_calendar_and_booking_share_full_slots_from_a_half_hour_start(): void
    {
        $schedule = new Schedule('admin-id', [1], '09:30', '12:15', BookingFormat::Individual, 1);

        self::assertSame(['09:30', '10:30'], $schedule->slotTimes);
        self::assertTrue($schedule->supportsSlot('2026-12-21', '10:30'));
        self::assertFalse($schedule->supportsSlot('2026-12-21', '11:30'));
    }

    public function test_time_range_validation_is_shared_with_http_input_validation(): void
    {
        self::assertNull(Schedule::timeRangeError('09:00', '10:00'));
        self::assertSame(
            'Время окончания должно быть позже времени начала.',
            Schedule::timeRangeError('9:00', '10:00')?->getMessage(),
        );
        self::assertSame(
            'Время окончания должно быть позже времени начала.',
            Schedule::timeRangeError('11:00', '10:00')?->getMessage(),
        );
        self::assertSame(
            'Рабочий интервал должен быть не короче 60 минут.',
            Schedule::timeRangeError('09:00', '09:59')?->getMessage(),
        );
    }

    public function test_schedule_shorter_than_one_hour_is_rejected(): void
    {
        $this->expectException(ScheduleIntervalTooShortException::class);
        new Schedule('admin-id', [1], '09:00', '09:30', BookingFormat::Individual, 1);
    }
}
