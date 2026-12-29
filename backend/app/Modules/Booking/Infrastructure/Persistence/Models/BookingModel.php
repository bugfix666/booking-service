<?php

declare(strict_types=1);

namespace App\Modules\Booking\Infrastructure\Persistence\Models;

use App\Modules\Booking\Domain\Enums\BookingStatus;
use Carbon\CarbonImmutable;
use DateTimeImmutable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Concerns\HasVersion4Uuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * @property string $id
 * @property string $admin_id
 * @property string $client_id
 * @property string|null $request_id
 * @property string $date
 * @property string $start_time
 * @property BookingStatus $status
 * @property CarbonImmutable|null $cancelled_at
 * @property CarbonImmutable|null $created_at
 * @property Carbon|null $updated_at
 */
final class BookingModel extends Model
{
    use HasVersion4Uuids;

    protected $table = 'bookings';

    protected $fillable = [
        'admin_id', 'client_id', 'request_id', 'date', 'start_time', 'status', 'cancelled_at',
    ];

    #[Scope]
    protected function upcoming(Builder $query, DateTimeImmutable $now): void
    {
        $query->where('status', BookingStatus::Confirmed)
            ->whereRowValues(['date', 'start_time'], '>', [$now->format('Y-m-d'), $now->format('H:i')]);
    }

    protected function casts(): array
    {
        return [
            'status' => BookingStatus::class,
            'cancelled_at' => 'immutable_datetime',
            'created_at' => 'immutable_datetime',
        ];
    }
}
