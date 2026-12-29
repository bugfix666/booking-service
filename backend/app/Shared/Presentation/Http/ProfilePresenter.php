<?php

declare(strict_types=1);

namespace App\Shared\Presentation\Http;

use App\Shared\Domain\Entities\Admin;
use App\Shared\Domain\Entities\Client;

final class ProfilePresenter
{
    public static function account(Admin|Client $profile): array
    {
        $fields = [
            'id' => $profile->id,
            'firstName' => $profile->firstName,
            'lastName' => $profile->lastName,
            'phone' => $profile->phone,
        ];

        if ($profile instanceof Admin) {
            return ['admin' => $fields + [
                'businessName' => $profile->businessName,
                'calendarSlug' => $profile->calendarSlug,
            ]];
        }

        return ['client' => $fields];
    }
}
