<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

use RuntimeException;

final class CalendarNotFoundException extends RuntimeException
{
    protected $message = 'Календарь не найден.';
}
