<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Shared\Domain\Entities\Admin;

final readonly class RegisteredAdminDTO
{
    public function __construct(
        public Admin $admin,
        public string $sessionId,
    ) {}
}
