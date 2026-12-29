<?php

declare(strict_types=1);

namespace App\Shared\Contracts;

use App\Shared\Domain\Entities\Admin;
use App\Shared\Domain\Entities\Client;
use Illuminate\Contracts\Auth\Authenticatable;

interface Account extends Authenticatable
{
    public function profile(): Admin|Client;
}
