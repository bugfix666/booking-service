<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

final class WorkingDaysRequiredException extends InvalidScheduleException
{
    protected $message = 'Выберите хотя бы один рабочий день.';
}
