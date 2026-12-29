<?php

declare(strict_types=1);

namespace App\Modules\Booking\Presentation\Http\Controllers;

use App\Modules\Booking\Application\Services\CalendarService;
use App\Modules\Booking\Application\Services\CreateBookingService;
use App\Modules\Booking\Presentation\Http\BookingPresenter;
use App\Modules\Booking\Presentation\Http\Requests\CreateBookingRequest;
use Illuminate\Http\JsonResponse;

final readonly class PublicController
{
    public function __construct(
        private CalendarService $calendar,
        private CreateBookingService $createBooking,
    ) {}

    public function calendar(string $slug): JsonResponse
    {
        $calendar = $this->calendar->publicCalendar($slug);

        return response()->json(BookingPresenter::publicCalendar($calendar));
    }

    public function book(CreateBookingRequest $request, string $slug): JsonResponse
    {
        $data = $request->validated();
        $booking = $this->createBooking->handle(
            $slug,
            $request->user()->profile(),
            $data['date'],
            $data['startTime'],
            $data['requestId'],
        );

        return response()->json(BookingPresenter::bookingCreated($booking), 201);
    }
}
