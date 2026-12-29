<?php

declare(strict_types=1);

namespace App\Modules\Booking\Application\DTO;

use App\Modules\Booking\Domain\Entities\Schedule;
use App\Modules\Booking\Domain\Enums\BookingStatus;
use DateTimeImmutable;

final readonly class ClientBookingDTO
{
    public BookingStatus $status;

    public ?int $refreshAfterSeconds;

    public function __construct(
        public string $id,
        public DateTimeImmutable $start,
        BookingStatus $status,
        public string $adminName,
        public ?string $businessName,
        DateTimeImmutable $now,
    ) {
        $untilStart = $start->getTimestamp() - $now->getTimestamp();
        $untilEnd = $untilStart + Schedule::SLOT_DURATION_MINUTES * 60;
        [$this->status, $this->refreshAfterSeconds] = match (true) {
            $status !== BookingStatus::Confirmed => [$status, null],
            $untilStart > 0 => [BookingStatus::Confirmed, $untilStart],
            $untilEnd > 0 => [BookingStatus::InProgress, $untilEnd],
            default => [BookingStatus::Past, null],
        };
    }
}
