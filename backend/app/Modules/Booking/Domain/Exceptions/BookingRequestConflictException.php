<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Exceptions;

use RuntimeException;

final class BookingRequestConflictException extends RuntimeException
{
    protected $message = 'Запрос уже обработан. Проверьте запись в разделе «Мои записи».';
}
