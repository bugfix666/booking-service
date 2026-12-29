<?php

declare(strict_types=1);

namespace App\Shared\Domain\Exceptions;

final class MalformedPhoneNumberException extends InvalidPhoneNumberException
{
    protected $message = 'Некорректный номер телефона.';
}
