<?php

declare(strict_types=1);

namespace App\Modules\Booking\Infrastructure\Persistence\Models;

use App\Shared\Contracts\Account;
use App\Shared\Domain\Entities\Admin;
use Illuminate\Database\Eloquent\Concerns\HasVersion4Uuids;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Support\Carbon;

/**
 * @property string $id
 * @property string $first_name
 * @property string $last_name
 * @property string $phone
 * @property string|null $business_name
 * @property string $calendar_slug
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
final class AdminModel extends Authenticatable implements Account
{
    use HasVersion4Uuids;

    protected $table = 'admins';

    protected $fillable = [
        'first_name', 'last_name', 'phone', 'business_name', 'calendar_slug',
    ];

    public function profile(): Admin
    {
        return new Admin($this->id, $this->first_name, $this->last_name, $this->phone, $this->business_name, $this->calendar_slug);
    }
}
