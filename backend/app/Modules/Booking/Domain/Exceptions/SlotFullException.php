<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

use DomainException;

final class SlotFullException extends DomainException
{
    protected $message = 'На это время больше нет свободных мест. Выберите другой слот.';
}
