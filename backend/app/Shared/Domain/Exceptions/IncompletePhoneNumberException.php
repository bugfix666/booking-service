<?php

declare(strict_types=1);

namespace App\Shared\Domain\Exceptions;

final class IncompletePhoneNumberException extends InvalidPhoneNumberException
{
    protected $message = 'Укажите полный номер телефона.';
}
