<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Entities;

use App\Modules\Booking\Domain\Enums\BookingStatus;
use DateTimeImmutable;

final readonly class Booking
{
    public function __construct(
        public string $id,
        public string $adminId,
        public string $date,
        public string $startTime,
        public BookingStatus $status,
        public DateTimeImmutable $createdAt,
    ) {}

    public function isConfirmedFor(string $adminId, string $date, string $startTime): bool
    {
        return $this->status === BookingStatus::Confirmed
            && $this->adminId === $adminId
            && $this->date === $date
            && $this->startTime === $startTime;
    }
}
