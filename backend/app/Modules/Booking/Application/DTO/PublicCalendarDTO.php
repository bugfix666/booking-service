<?php

declare(strict_types=1);

namespace App\Modules\Booking\Application\DTO;

use App\Modules\Booking\Domain\Entities\Schedule;
use App\Shared\Domain\Entities\Admin;

final readonly class PublicCalendarDTO
{
    /** @param list<AvailableSlotDTO> $slots */
    public function __construct(public Admin $admin, public ?Schedule $schedule, public array $slots) {}
}
