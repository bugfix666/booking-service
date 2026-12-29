<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

use App\Modules\Booking\Domain\Entities\Schedule;

final class InvalidGroupCapacityException extends InvalidScheduleException
{
    protected $message = 'Укажите количество участников группы от 2 до '.Schedule::MAX_PARTICIPANTS.'.';
}
