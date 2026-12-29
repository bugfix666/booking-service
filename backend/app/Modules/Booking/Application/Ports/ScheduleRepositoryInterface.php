<?php

declare(strict_types=1);

namespace App\Modules\Booking\Application\Ports;

use App\Modules\Booking\Domain\Entities\Schedule;
use App\Shared\Domain\Entities\Admin;

interface ScheduleRepositoryInterface
{
    public function ownerBySlug(string $slug): ?Admin;

    public function findByAdminId(string $adminId): ?Schedule;

    /** Exclusive calendar lock, including the first schedule setup. */
    public function lockCalendar(string $adminId): bool;

    /** Stabilize the schedule and serialize reservations for this time only. */
    public function lockSlotBySlug(string $slug, string $date, string $startTime): ?Admin;

    public function upsert(Schedule $schedule): void;
}
