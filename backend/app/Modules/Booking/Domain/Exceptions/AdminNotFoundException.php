<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

use RuntimeException;

final class AdminNotFoundException extends RuntimeException
{
    protected $message = 'Аккаунт не найден.';
}
