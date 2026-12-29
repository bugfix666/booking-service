<?php

declare(strict_types=1);

namespace App\Shared\Domain\Exceptions;

final class PhoneCountryCodeRequiredException extends InvalidPhoneNumberException
{
    protected $message = 'Укажите номер телефона с кодом страны.';
}
