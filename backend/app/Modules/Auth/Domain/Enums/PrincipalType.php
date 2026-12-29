<?php

declare(strict_types=1);

namespace App\Modules\Auth\Domain\Enums;

enum PrincipalType: int
{
    case Admin = 1;
    case Client = 2;
}
