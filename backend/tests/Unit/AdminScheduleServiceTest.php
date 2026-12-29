<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Modules\Booking\Application\Ports\BookingRepositoryInterface;
use App\Modules\Booking\Application\Ports\ScheduleRepositoryInterface;
use App\Modules\Booking\Application\Ports\TransactionRunnerInterface;
use App\Modules\Booking\Application\Services\AdminScheduleService;
use App\Modules\Booking\Domain\Entities\Schedule;
use App\Modules\Booking\Domain\Enums\BookingFormat;
use App\Modules\Booking\Domain\Exceptions\AdminNotFoundException;
use App\Modules\Booking\Domain\Exceptions\ScheduleConflictException;
use DateTimeImmutable;
use PHPUnit\Framework\TestCase;
use Psr\Clock\ClockInterface;

final class AdminScheduleServiceTest extends TestCase
{
    public function test_individual_capacity_and_calendar_owner_are_set_by_the_use_case(): void
    {
        $bookings = $this->createMock(BookingRepositoryInterface::class);
        $bookings->expects(self::once())->method('upcomingCounts')
            ->with('admin', new DateTimeImmutable('2026-12-21 08:15:00+03:00'))->willReturn([]);
        $schedules = $this->createMock(ScheduleRepositoryInterface::class);
        $schedules->expects(self::once())->method('lockCalendar')->with('admin')->willReturn(true);
        $saved = new Schedule('admin', [1, 3], '09:00', '12:00', BookingFormat::Individual, 1);
        $schedules->expects(self::once())->method('upsert')
            ->with($saved);

        $result = $this->service($bookings, $schedules)
            ->save('admin', [3, 1, 1], '09:00', '12:00', BookingFormat::Individual, 99);

        self::assertEquals($saved, $result);
    }

    public function test_group_capacity_cannot_be_lower_than_existing_bookings(): void
    {
        $bookings = $this->createStub(BookingRepositoryInterface::class);
        $bookings->method('upcomingCounts')
            ->willReturn(['2026-12-21' => ['10:00' => 3]]);
        $schedules = $this->createMock(ScheduleRepositoryInterface::class);
        $schedules->method('lockCalendar')->willReturn(true);
        $schedules->expects(self::never())->method('upsert');

        $this->expectException(ScheduleConflictException::class);
        $this->service($bookings, $schedules)
            ->save('admin', [1], '09:00', '12:00', BookingFormat::Group, 2);
    }

    public function test_conflicts_are_checked_at_the_time_the_calendar_lock_is_acquired(): void
    {
        $bookings = $this->createMock(BookingRepositoryInterface::class);
        $bookings->expects(self::once())->method('upcomingCounts')
            ->with('admin', new DateTimeImmutable('2026-12-21 10:01:00+03:00'))->willReturn([]);
        $schedules = $this->createMock(ScheduleRepositoryInterface::class);
        $lockAcquired = false;
        $schedules->expects(self::once())->method('lockCalendar')
            ->willReturnCallback(static function () use (&$lockAcquired): bool {
                $lockAcquired = true;

                return true;
            });
        $transactions = $this->createStub(TransactionRunnerInterface::class);
        $transactions->method('run')->willReturnCallback(static fn (callable $operation): mixed => $operation());
        $clock = $this->createMock(ClockInterface::class);
        $clock->expects(self::once())->method('now')->willReturnCallback(static function () use (&$lockAcquired): DateTimeImmutable {
            self::assertTrue($lockAcquired);

            return new DateTimeImmutable('2026-12-21 10:01:00+03:00');
        });

        (new AdminScheduleService($schedules, $bookings, $transactions, $clock))
            ->save('admin', [1], '09:00', '12:00', BookingFormat::Individual, null);
    }

    public function test_missing_owner_is_rejected_before_schedule_is_written(): void
    {
        $bookings = $this->createStub(BookingRepositoryInterface::class);
        $schedules = $this->createMock(ScheduleRepositoryInterface::class);
        $schedules->expects(self::never())->method('upsert');

        $schedules->method('lockCalendar')->willReturn(false);
        $this->expectException(AdminNotFoundException::class);
        $this->service($bookings, $schedules)
            ->save('missing', [1], '09:00', '12:00', BookingFormat::Individual, null);
    }

    private function service(
        BookingRepositoryInterface $bookings,
        ScheduleRepositoryInterface $schedules,
    ): AdminScheduleService {
        $transactions = $this->createStub(TransactionRunnerInterface::class);
        $transactions->method('run')->willReturnCallback(static fn (callable $operation): mixed => $operation());
        $clock = $this->createStub(ClockInterface::class);
        $clock->method('now')->willReturn(new DateTimeImmutable('2026-12-21 08:15:00+03:00'));

        return new AdminScheduleService($schedules, $bookings, $transactions, $clock);
    }
}
