<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

final class InvalidIndividualCapacityException extends InvalidScheduleException
{
    protected $message = 'Для индивидуальной записи доступно одно место.';
}
