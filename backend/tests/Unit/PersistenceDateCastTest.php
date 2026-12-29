<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Modules\Booking\Infrastructure\Persistence\Models\BookingModel;
use PHPUnit\Framework\TestCase;

final class PersistenceDateCastTest extends TestCase
{
    public function test_domain_date_attributes_are_cast_to_immutable_datetime(): void
    {
        $casts = (new BookingModel)->getCasts();
        self::assertSame('immutable_datetime', $casts['created_at']);
        self::assertSame('immutable_datetime', $casts['cancelled_at']);
    }
}
