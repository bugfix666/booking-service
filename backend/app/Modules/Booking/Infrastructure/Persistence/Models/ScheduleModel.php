<?php

declare(strict_types=1);

namespace App\Modules\Booking\Infrastructure\Persistence\Models;

use App\Modules\Booking\Domain\Enums\BookingFormat;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/**
 * @property string $admin_id
 * @property list<int> $working_days
 * @property string $start_time
 * @property string $end_time
 * @property BookingFormat $format
 * @property int $max_participants
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
final class ScheduleModel extends Model
{
    public $incrementing = false;

    protected $table = 'schedules';

    protected $primaryKey = 'admin_id';

    protected $keyType = 'string';

    protected $fillable = [
        'admin_id', 'working_days', 'start_time', 'end_time', 'format', 'max_participants',
    ];

    protected function casts(): array
    {
        return [
            'working_days' => 'array',
            'format' => BookingFormat::class,
            'max_participants' => 'integer',
        ];
    }
}
