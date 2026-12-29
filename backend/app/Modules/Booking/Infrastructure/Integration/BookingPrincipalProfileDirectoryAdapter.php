<?php

declare(strict_types=1);

namespace App\Modules\Booking\Infrastructure\Integration;

use App\Modules\Auth\PublicApi\AuthenticationRejectedException;
use App\Modules\Auth\PublicApi\PrincipalProfileDirectoryInterface;
use App\Modules\Booking\Infrastructure\Persistence\Models\AdminModel;
use App\Modules\Booking\Infrastructure\Persistence\Models\ClientModel;
use Illuminate\Support\Str;

final class BookingPrincipalProfileDirectoryAdapter implements PrincipalProfileDirectoryInterface
{
    public function registerAdmin(string $firstName, string $lastName, string $phone, ?string $businessName): AdminModel
    {
        $admin = AdminModel::query()->createOrFirst(['phone' => $phone], [
            'first_name' => $firstName,
            'last_name' => $lastName,
            'business_name' => $businessName,
            'calendar_slug' => Str::lower(Str::random(12)),
        ]);

        if (! $admin->wasRecentlyCreated) {
            throw new AuthenticationRejectedException(AuthenticationRejectedException::ADMIN_ALREADY_EXISTS);
        }

        return $admin;
    }

    public function findAdminByPhone(string $phone): AdminModel
    {
        return AdminModel::query()->firstWhere('phone', $phone)
            ?? throw new AuthenticationRejectedException(AuthenticationRejectedException::ADMIN_NOT_FOUND);
    }

    public function findOrCreateClient(string $phone, ?string $firstName, ?string $lastName): ClientModel
    {
        if ($firstName === null || $lastName === null) {
            return ClientModel::query()->firstWhere('phone', $phone)
                ?? throw new AuthenticationRejectedException(AuthenticationRejectedException::CLIENT_NAME_REQUIRED);
        }

        return ClientModel::query()->firstOrCreate(['phone' => $phone], [
            'first_name' => $firstName,
            'last_name' => $lastName,
        ]);
    }
}
