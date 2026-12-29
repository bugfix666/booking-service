<?php

declare(strict_types=1);

namespace App\Modules\Auth\Presentation\Http\Requests;

use App\Modules\Auth\PublicApi\AuthenticationRejectedException;
use App\Shared\Domain\Exceptions\InvalidPhoneNumberException;
use App\Shared\Domain\ValueObjects\PhoneNumberValueObject;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\ValidationException;

class LoginRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $phone = $this->input('phone');
        if (is_string($phone)) {
            try {
                $this->merge(['phone' => PhoneNumberValueObject::from($phone)->value]);
            } catch (InvalidPhoneNumberException $exception) {
                throw ValidationException::withMessages(['phone' => $exception->getMessage()]);
            }
        }
    }

    public function rules(): array
    {
        return [
            'phone' => ['required', 'string'],
            'otp' => ['required', 'string', 'size:4'],
        ];
    }

    protected function passedValidation(): void
    {
        $code = config('authentication.otp_code');
        if ($code === '' || ! hash_equals($code, $this->validated('otp'))) {
            throw new AuthenticationRejectedException(AuthenticationRejectedException::INVALID_OTP);
        }
    }
}
