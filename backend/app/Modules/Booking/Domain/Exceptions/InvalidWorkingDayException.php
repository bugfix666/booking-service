<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

final class InvalidWorkingDayException extends InvalidScheduleException
{
    protected $message = 'Некорректный рабочий день.';
}
