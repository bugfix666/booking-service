<?php

declare(strict_types=1);

namespace App\Modules\Auth\PublicApi;

use App\Shared\Contracts\Account;

/** Account lookup failures are reported as AuthenticationRejectedException. */
interface PrincipalProfileDirectoryInterface
{
    public function registerAdmin(string $firstName, string $lastName, string $phone, ?string $businessName): Account;

    public function findAdminByPhone(string $phone): Account;

    public function findOrCreateClient(string $phone, ?string $firstName, ?string $lastName): Account;
}
