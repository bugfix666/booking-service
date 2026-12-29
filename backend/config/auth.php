<?php

declare(strict_types=1);

use App\Modules\Auth\Domain\Enums\PrincipalType;
use App\Modules\Booking\Infrastructure\Persistence\Models\AdminModel;
use App\Modules\Booking\Infrastructure\Persistence\Models\ClientModel;

return [
    'defaults' => ['guard' => PrincipalType::Admin->name],
    'guards' => [
        PrincipalType::Admin->name => ['driver' => 'session', 'provider' => 'admins'],
        PrincipalType::Client->name => ['driver' => 'session', 'provider' => 'clients'],
    ],
    'providers' => [
        'admins' => ['driver' => 'eloquent', 'model' => AdminModel::class],
        'clients' => ['driver' => 'eloquent', 'model' => ClientModel::class],
    ],
];
