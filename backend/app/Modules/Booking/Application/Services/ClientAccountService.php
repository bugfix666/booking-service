<?php

declare(strict_types=1);

namespace App\Modules\Booking\Application\Services;

use App\Modules\Booking\Application\DTO\ClientBookingDTO;
use App\Modules\Booking\Application\Ports\BookingRepositoryInterface;
use App\Modules\Booking\Domain\Exceptions\BookingNotCancellableException;
use Psr\Clock\ClockInterface;

final readonly class ClientAccountService
{
    public function __construct(
        private BookingRepositoryInterface $bookings,
        private ClockInterface $clock,
    ) {}

    /** @return list<ClientBookingDTO> */
    public function bookings(string $clientId): array
    {
        return $this->bookings->findByClientId($clientId, $this->clock->now());
    }

    public function cancel(string $bookingId, string $clientId): void
    {
        if (! $this->bookings->cancel($bookingId, $clientId, $this->clock->now())) {
            throw new BookingNotCancellableException;
        }
    }
}
