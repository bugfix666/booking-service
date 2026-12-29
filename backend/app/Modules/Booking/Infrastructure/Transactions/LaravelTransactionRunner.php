<?php

declare(strict_types=1);

namespace App\Modules\Booking\Infrastructure\Transactions;

use App\Modules\Booking\Application\Ports\TransactionRunnerInterface;
use Illuminate\Support\Facades\DB;

final readonly class LaravelTransactionRunner implements TransactionRunnerInterface
{
    public function run(callable $operation): mixed
    {
        return DB::transaction($operation, 3);
    }
}
