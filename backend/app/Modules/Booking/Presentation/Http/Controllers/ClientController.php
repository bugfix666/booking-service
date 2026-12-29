<?php

declare(strict_types=1);

namespace App\Modules\Booking\Presentation\Http\Controllers;

use App\Modules\Booking\Application\Services\ClientAccountService;
use App\Modules\Booking\Presentation\Http\BookingPresenter;
use App\Shared\Presentation\Http\ProfilePresenter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final readonly class ClientController
{
    public function __construct(private ClientAccountService $account) {}

    public function me(Request $request): JsonResponse
    {
        $client = $request->user()->profile();

        return response()->json(ProfilePresenter::account($client));
    }

    public function bookings(Request $request): JsonResponse
    {
        $clientId = (string) $request->user()->getAuthIdentifier();
        $bookings = $this->account->bookings($clientId);

        return response()->json(BookingPresenter::clientBookings($bookings));
    }

    public function cancel(Request $request, string $id): JsonResponse
    {
        $clientId = (string) $request->user()->getAuthIdentifier();
        $this->account->cancel($id, $clientId);

        return response()->json(['message' => 'Запись отменена. Место снова доступно для бронирования.']);
    }
}
