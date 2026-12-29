<?php

declare(strict_types=1);

namespace App\Modules\Booking\Application\DTO;

final readonly class AvailableSlotDTO
{
    public function __construct(
        public string $date,
        public string $startTime,
        public int $available,
        public int $capacity,
        public bool $started,
    ) {}
}
