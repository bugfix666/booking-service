<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Entities;

use App\Modules\Booking\Domain\Enums\BookingFormat;
use App\Modules\Booking\Domain\Exceptions\InvalidGroupCapacityException;
use App\Modules\Booking\Domain\Exceptions\InvalidIndividualCapacityException;
use App\Modules\Booking\Domain\Exceptions\InvalidScheduleException;
use App\Modules\Booking\Domain\Exceptions\InvalidTimeRangeException;
use App\Modules\Booking\Domain\Exceptions\InvalidWorkingDayException;
use App\Modules\Booking\Domain\Exceptions\ScheduleIntervalTooShortException;
use App\Modules\Booking\Domain\Exceptions\WorkingDaysRequiredException;
use DateTimeImmutable;

final readonly class Schedule
{
    public const int SLOT_DURATION_MINUTES = 60;

    // max_participants is a signed integer in PostgreSQL.
    public const int MAX_PARTICIPANTS = 2_147_483_647;

    /** @var non-empty-list<string> */
    public array $slotTimes;

    /**
     * @param  list<int>  $workingDays  0=Sun .. 6=Sat
     */
    public function __construct(
        public string $adminId,
        public array $workingDays,
        public string $startTime,
        public string $endTime,
        public BookingFormat $format,
        public int $maxParticipants,
    ) {
        if ($this->workingDays === [] || count(array_unique($this->workingDays)) !== count($this->workingDays)) {
            throw new WorkingDaysRequiredException;
        }
        foreach ($this->workingDays as $day) {
            if (! is_int($day) || $day < 0 || $day > 6) {
                throw new InvalidWorkingDayException;
            }
        }
        $error = self::timeRangeError($this->startTime, $this->endTime);
        if ($error !== null) {
            throw $error;
        }
        if ($this->format === BookingFormat::Individual && $this->maxParticipants !== 1) {
            throw new InvalidIndividualCapacityException;
        }
        if ($this->format === BookingFormat::Group && ($this->maxParticipants < 2 || $this->maxParticipants > self::MAX_PARTICIPANTS)) {
            throw new InvalidGroupCapacityException;
        }

        $times = [];
        $lastStart = self::minutes($endTime) - self::SLOT_DURATION_MINUTES;
        for ($minute = self::minutes($startTime); $minute <= $lastStart; $minute += self::SLOT_DURATION_MINUTES) {
            $times[] = sprintf('%02d:%02d', intdiv($minute, 60), $minute % 60);
        }

        $this->slotTimes = $times;
    }

    public static function timeRangeError(string $startTime, string $endTime): ?InvalidScheduleException
    {
        if (! self::isTime($startTime) || ! self::isTime($endTime) || $startTime >= $endTime) {
            return new InvalidTimeRangeException;
        }
        if (self::minutes($endTime) - self::minutes($startTime) < self::SLOT_DURATION_MINUTES) {
            return new ScheduleIntervalTooShortException;
        }

        return null;
    }

    private static function isTime(string $time): bool
    {
        return preg_match('/\A(?:[01]\d|2[0-3]):[0-5]\d\z/', $time) === 1;
    }

    private static function minutes(string $time): int
    {
        [$hours, $minutes] = array_map('intval', explode(':', $time));

        return $hours * 60 + $minutes;
    }

    public function supportsSlot(string $dateValue, string $startTime): bool
    {
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $dateValue);
        if ($date === false || $date->format('Y-m-d') !== $dateValue
            || ! in_array((int) $date->format('w'), $this->workingDays, true)) {
            return false;
        }

        return in_array($startTime, $this->slotTimes, true);
    }
}
