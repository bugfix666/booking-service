<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

use RuntimeException;

final class ScheduleConflictException extends RuntimeException
{
    protected $message = 'Нельзя изменить расписание так, чтобы оно нарушало уже созданные будущие записи.';
}
