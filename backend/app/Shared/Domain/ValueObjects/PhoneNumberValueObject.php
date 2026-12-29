<?php

declare(strict_types=1);

namespace App\Shared\Domain\ValueObjects;

use App\Shared\Domain\Exceptions\IncompletePhoneNumberException;
use App\Shared\Domain\Exceptions\MalformedPhoneNumberException;
use App\Shared\Domain\Exceptions\PhoneCountryCodeRequiredException;

final readonly class PhoneNumberValueObject
{
    private function __construct(public string $value) {}

    public static function from(string $input): self
    {
        $value = preg_replace('/[\s().-]+/u', '', trim($input));
        if (! is_string($value) || $value === '') {
            throw new MalformedPhoneNumberException;
        }

        if (str_starts_with($value, '00')) {
            $value = '+'.substr($value, 2);
        }

        if (preg_match('/\A\d{10}\z/', $value) === 1) {
            $value = '+7'.$value;
        } elseif (preg_match('/\A8\d{10}\z/', $value) === 1) {
            $value = '+7'.substr($value, 1);
        } elseif (preg_match('/\A7\d{10}\z/', $value) === 1) {
            $value = '+'.$value;
        } elseif (preg_match('/\A\d{10,15}\z/', $value) === 1) {
            $value = '+'.$value;
        }

        if (preg_match('/\A\+[1-9]\d{8,14}\z/', $value) !== 1) {
            throw new PhoneCountryCodeRequiredException;
        }

        if (str_starts_with($value, '+7') && preg_match('/\A\+7\d{10}\z/', $value) !== 1) {
            throw new IncompletePhoneNumberException;
        }

        return new self($value);
    }
}
