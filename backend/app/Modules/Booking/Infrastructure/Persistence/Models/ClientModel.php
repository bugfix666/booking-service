<?php

declare(strict_types=1);

namespace App\Modules\Booking\Infrastructure\Persistence\Models;

use App\Shared\Contracts\Account;
use App\Shared\Domain\Entities\Client;
use Illuminate\Database\Eloquent\Concerns\HasVersion4Uuids;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Support\Carbon;

/**
 * @property string $id
 * @property string $first_name
 * @property string $last_name
 * @property string $phone
 * @property Carbon|null $created_at
 * @property Carbon|null $updated_at
 */
final class ClientModel extends Authenticatable implements Account
{
    use HasVersion4Uuids;

    protected $table = 'clients';

    protected $fillable = ['first_name', 'last_name', 'phone'];

    public function profile(): Client
    {
        return new Client($this->id, $this->first_name, $this->last_name, $this->phone);
    }
}
