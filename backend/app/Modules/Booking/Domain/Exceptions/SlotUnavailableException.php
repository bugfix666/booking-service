<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

use DomainException;

final class SlotUnavailableException extends DomainException
{
    protected $message = 'Выбранное время недоступно. Обновите календарь и выберите другое время.';
}
