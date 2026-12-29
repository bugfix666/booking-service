<?php

declare(strict_types=1);

namespace App\Modules\Booking\Infrastructure\Persistence\Repositories;

use App\Modules\Booking\Application\Ports\ScheduleRepositoryInterface;
use App\Modules\Booking\Domain\Entities\Schedule;
use App\Modules\Booking\Infrastructure\Persistence\Models\AdminModel;
use App\Modules\Booking\Infrastructure\Persistence\Models\ScheduleModel;
use App\Shared\Domain\Entities\Admin;
use Illuminate\Support\Facades\DB;

final readonly class EloquentScheduleRepository implements ScheduleRepositoryInterface
{
    public function ownerBySlug(string $slug): ?Admin
    {
        return AdminModel::query()->firstWhere('calendar_slug', $slug)?->profile();
    }

    public function findByAdminId(string $adminId): ?Schedule
    {
        $model = ScheduleModel::query()->find($adminId);

        return $model === null ? null : new Schedule(
            adminId: $model->admin_id,
            workingDays: $model->working_days,
            startTime: $model->start_time,
            endTime: $model->end_time,
            format: $model->format,
            maxParticipants: $model->max_participants,
        );
    }

    public function lockCalendar(string $adminId): bool
    {
        return AdminModel::query()->whereKey($adminId)->lockForUpdate()->value('id') !== null;
    }

    public function lockSlotBySlug(string $slug, string $date, string $startTime): ?Admin
    {
        // Schedule changes lock this same row exclusively. A slot may have no bookings yet.
        $admin = AdminModel::query()->sharedLock()->firstWhere('calendar_slug', $slug);
        if ($admin !== null && DB::getDriverName() === 'pgsql') {
            DB::select('SELECT pg_advisory_xact_lock(hashtext(?), hashtext(?))', [$admin->id, $date.' '.$startTime]);
        }

        return $admin?->profile();
    }

    public function upsert(Schedule $schedule): void
    {
        $model = new ScheduleModel([
            'admin_id' => $schedule->adminId,
            'working_days' => $schedule->workingDays,
            'start_time' => $schedule->startTime,
            'end_time' => $schedule->endTime,
            'format' => $schedule->format,
            'max_participants' => $schedule->maxParticipants,
        ]);
        ScheduleModel::query()->upsert($model->getAttributes(), ['admin_id']);
    }
}
