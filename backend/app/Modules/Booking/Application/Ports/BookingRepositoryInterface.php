<?php

declare(strict_types=1);

namespace App\Modules\Booking\Application\Ports;

use App\Modules\Booking\Application\DTO\ClientBookingDTO;
use App\Modules\Booking\Domain\Entities\Booking;
use DateTimeImmutable;

interface BookingRepositoryInterface
{
    public function create(string $adminId, string $clientId, string $date, string $startTime, ?string $requestId): Booking;

    public function findByRequest(string $clientId, string $requestId): ?Booking;

    /** @return array{participants: int, alreadyBooked: bool} */
    public function confirmedSlot(string $adminId, string $clientId, string $date, string $startTime): array;

    /** @return list<ClientBookingDTO> */
    public function findByClientId(string $clientId, DateTimeImmutable $now): array;

    /** @return array<string, array<string, int>> Confirmed participants by date and start time. */
    public function upcomingCounts(string $adminId, DateTimeImmutable $now, ?string $throughDate = null): array;

    public function cancel(string $id, string $clientId, DateTimeImmutable $now): bool;
}
