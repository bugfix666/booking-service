<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Enums;

enum WebhookEventType: int
{
    case BookingCreated = 1;
}
