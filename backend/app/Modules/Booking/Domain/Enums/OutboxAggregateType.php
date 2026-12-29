<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Enums;

enum OutboxAggregateType: int
{
    case Booking = 1;
}
