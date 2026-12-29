<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

final class InvalidTimeRangeException extends InvalidScheduleException
{
    protected $message = 'Время окончания должно быть позже времени начала.';
}
