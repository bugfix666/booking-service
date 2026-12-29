<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

use App\Modules\Booking\Domain\Entities\Schedule;

final class ScheduleIntervalTooShortException extends InvalidScheduleException
{
    protected $message = 'Рабочий интервал должен быть не короче '.Schedule::SLOT_DURATION_MINUTES.' минут.';
}
