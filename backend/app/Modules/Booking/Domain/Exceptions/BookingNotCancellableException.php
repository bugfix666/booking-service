<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

use RuntimeException;

final class BookingNotCancellableException extends RuntimeException
{
    protected $message = 'Запись не найдена, уже началась или отменена.';
}
