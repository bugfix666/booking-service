<?php

declare(strict_types=1);

namespace App\Modules\Booking\Presentation\Http\Controllers;

use App\Modules\Booking\Application\Services\AdminScheduleService;
use App\Modules\Booking\Domain\Enums\BookingFormat;
use App\Modules\Booking\Presentation\Http\BookingPresenter;
use App\Modules\Booking\Presentation\Http\Requests\UpdateScheduleRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final readonly class AdminController
{
    public function __construct(private AdminScheduleService $schedules) {}

    public function me(Request $request): JsonResponse
    {
        $admin = $request->user()->profile();

        return response()->json(BookingPresenter::adminWorkspace($admin, $this->schedules->forAdmin($admin->id)));
    }

    public function updateSchedule(UpdateScheduleRequest $request): JsonResponse
    {
        $data = $request->validated();
        $admin = $request->user()->profile();
        $schedule = $this->schedules->save(
            $admin->id,
            array_map('intval', $data['workingDays']),
            $data['startTime'],
            $data['endTime'],
            BookingFormat::fromName($data['format']),
            isset($data['maxParticipants']) ? (int) $data['maxParticipants'] : null,
        );

        return response()->json(BookingPresenter::scheduleSaved($admin, $schedule));
    }
}
