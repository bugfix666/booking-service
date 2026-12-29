<?php

declare(strict_types=1);

namespace App\Modules\Booking\Infrastructure\Persistence\Repositories;

use App\Modules\Booking\Application\DTO\ClientBookingDTO;
use App\Modules\Booking\Application\Ports\BookingRepositoryInterface;
use App\Modules\Booking\Domain\Entities\Booking;
use App\Modules\Booking\Domain\Enums\BookingStatus;
use App\Modules\Booking\Domain\Exceptions\BookingRequestConflictException;
use App\Modules\Booking\Infrastructure\Persistence\Models\BookingModel;
use DateTimeImmutable;
use Illuminate\Support\Facades\DB;
use LogicException;

final readonly class EloquentBookingRepository implements BookingRepositoryInterface
{
    public function create(string $adminId, string $clientId, string $date, string $startTime, ?string $requestId): Booking
    {
        $attributes = [
            'admin_id' => $adminId,
            'date' => $date,
            'start_time' => $startTime,
            'status' => BookingStatus::Confirmed,
        ];

        $model = $requestId === null
            ? BookingModel::query()->create(['client_id' => $clientId] + $attributes)
            : BookingModel::query()->createOrFirst(['client_id' => $clientId, 'request_id' => $requestId], $attributes);

        // A concurrent request used the same key on a different slot.
        if (! $model->wasRecentlyCreated) {
            throw new BookingRequestConflictException;
        }

        return $this->map($model);
    }

    public function findByRequest(string $clientId, string $requestId): ?Booking
    {
        $model = BookingModel::query()->where('client_id', $clientId)->where('request_id', $requestId)->first();

        return $model === null ? null : $this->map($model);
    }

    private function map(BookingModel $model): Booking
    {
        return new Booking(
            id: $model->id,
            adminId: $model->admin_id,
            date: $model->date,
            startTime: $model->start_time,
            status: $model->status,
            createdAt: $model->created_at ?? throw new LogicException('A persisted booking must have a creation timestamp.'),
        );
    }

    /** @return array{participants: int, alreadyBooked: bool} */
    public function confirmedSlot(string $adminId, string $clientId, string $date, string $startTime): array
    {
        $row = DB::table('bookings')
            ->where('admin_id', $adminId)
            ->where('date', $date)
            ->where('start_time', $startTime)
            ->where('status', BookingStatus::Confirmed)
            ->selectRaw('COUNT(*) AS participants, COUNT(*) FILTER (WHERE client_id = ?) AS own', [$clientId])
            ->first();

        return ['participants' => (int) $row->participants, 'alreadyBooked' => $row->own > 0];
    }

    /** @return list<ClientBookingDTO> */
    public function findByClientId(string $clientId, DateTimeImmutable $now): array
    {
        $rows = BookingModel::query()
            ->join('admins as a', 'a.id', '=', 'bookings.admin_id')
            ->where('bookings.client_id', $clientId)
            ->orderBy('bookings.date')
            ->orderBy('bookings.start_time')
            ->orderBy('bookings.id')
            ->select([
                'bookings.id',
                'bookings.date',
                'bookings.start_time',
                'bookings.status',
                DB::raw("a.first_name || ' ' || a.last_name as admin_name"),
                'a.business_name',
            ])
            ->get();

        $active = [];
        $history = [];
        foreach ($rows as $row) {
            $booking = new ClientBookingDTO(
                $row->id,
                new DateTimeImmutable($row->date.' '.$row->start_time, $now->getTimezone()),
                $row->status,
                $row->admin_name,
                $row->business_name,
                $now,
            );
            if ($booking->status === BookingStatus::Confirmed || $booking->status === BookingStatus::InProgress) {
                $active[] = $booking;
            } else {
                $history[] = $booking;
            }
        }

        return [...$active, ...array_reverse($history)];
    }

    /** @return array<string, array<string, int>> Confirmed participants by date and start time. */
    public function upcomingCounts(string $adminId, DateTimeImmutable $now, ?string $throughDate = null): array
    {
        $rows = BookingModel::query()->upcoming($now)
            ->toBase()
            ->select(['date', 'start_time'])
            ->selectRaw('COUNT(*) AS participants')
            ->where('admin_id', $adminId)
            ->when($throughDate, fn ($query) => $query->where('date', '<=', $throughDate))
            ->groupBy('date', 'start_time')
            ->get();

        $counts = [];
        foreach ($rows as $row) {
            $counts[$row->date][$row->start_time] = (int) $row->participants;
        }

        return $counts;
    }

    public function cancel(string $id, string $clientId, DateTimeImmutable $now): bool
    {
        return BookingModel::query()->upcoming($now)
            ->whereKey($id)
            ->where('client_id', $clientId)
            ->update([
                'status' => BookingStatus::Cancelled,
                'cancelled_at' => $now,
            ]) === 1;
    }
}
