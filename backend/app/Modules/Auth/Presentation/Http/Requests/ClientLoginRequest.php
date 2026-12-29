<?php

declare(strict_types=1);

namespace App\Modules\Auth\Presentation\Http\Requests;

final class ClientLoginRequest extends LoginRequest
{
    public function rules(): array
    {
        return parent::rules() + [
            'firstName' => ['nullable', 'string', 'max:100', 'not_regex:/^\s*$/u'],
            'lastName' => ['nullable', 'string', 'max:100', 'not_regex:/^\s*$/u'],
        ];
    }
}
