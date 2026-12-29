<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Shared\Domain\Exceptions\IncompletePhoneNumberException;
use App\Shared\Domain\Exceptions\PhoneCountryCodeRequiredException;
use App\Shared\Domain\ValueObjects\PhoneNumberValueObject;
use PHPUnit\Framework\TestCase;

final class PhoneNumberValueObjectTest extends TestCase
{
    public function test_russian_national_formats_are_normalized_to_one_e164_value(): void
    {
        self::assertSame('+79001234567', PhoneNumberValueObject::from('8 (900) 123-45-67')->value);
        self::assertSame('+79001234567', PhoneNumberValueObject::from('900 123 45 67')->value);
        self::assertSame('+79001234567', PhoneNumberValueObject::from('+7 900 123-45-67')->value);
        self::assertSame('+78123456789', PhoneNumberValueObject::from('8123456789')->value);
        self::assertSame('+78123456789', PhoneNumberValueObject::from('+7 (812) 345-67-89')->value);
    }

    public function test_international_e164_number_is_preserved(): void
    {
        self::assertSame('+14155552671', PhoneNumberValueObject::from('+1 (415) 555-2671')->value);
        self::assertSame('+442079460958', PhoneNumberValueObject::from('00442079460958')->value);
    }

    public function test_invalid_phone_is_rejected(): void
    {
        $this->expectException(PhoneCountryCodeRequiredException::class);
        PhoneNumberValueObject::from('not-a-phone');
    }

    public function test_incomplete_russian_phone_is_rejected(): void
    {
        $this->expectException(IncompletePhoneNumberException::class);
        PhoneNumberValueObject::from('+7123456789');
    }
}
