<?php

declare(strict_types=1);

namespace App\Modules\Auth\Presentation\Http\Requests;

final class AdminRegistrationRequest extends LoginRequest
{
    public function rules(): array
    {
        return parent::rules() + [
            'firstName' => ['required', 'string', 'max:100', 'not_regex:/^\s*$/u'],
            'lastName' => ['required', 'string', 'max:100', 'not_regex:/^\s*$/u'],
            'businessName' => ['nullable', 'string', 'max:200', 'not_regex:/^\s*$/u'],
        ];
    }
}
