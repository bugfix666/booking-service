<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

use RuntimeException;

final class DuplicateBookingException extends RuntimeException
{
    protected $message = 'Вы уже записаны на это время.';
}
