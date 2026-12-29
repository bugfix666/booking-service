<?php

declare(strict_types=1);

namespace App\Modules\Booking\Domain\Enums;

enum BookingFormat: int
{
    case Individual = 1;
    case Group = 2;

    public static function fromName(string $name): self
    {
        foreach (self::cases() as $case) {
            if ($case->name === $name) {
                return $case;
            }
        }

        throw new \ValueError('Unknown booking format.');
    }
}
