<?php

declare(strict_types=1);

namespace App\Modules\Auth\PublicApi;

use RuntimeException;

final class AuthenticationRejectedException extends RuntimeException
{
    public const string INVALID_OTP = 'INVALID_OTP';

    public const string ADMIN_NOT_FOUND = 'ADMIN_NOT_FOUND';

    public const string ADMIN_ALREADY_EXISTS = 'ADMIN_ALREADY_EXISTS';

    public const string CLIENT_NAME_REQUIRED = 'CLIENT_NAME_REQUIRED';

    public function __construct(public readonly string $reason)
    {
        parent::__construct($reason);
    }
}
