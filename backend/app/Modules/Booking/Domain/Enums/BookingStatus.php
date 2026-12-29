<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Enums;

enum BookingStatus: int
{
    case Confirmed = 1;
    case Cancelled = 2;

    // Computed at read time. No scheduled database updates are needed.
    case InProgress = 3;
    case Past = 4;
}
